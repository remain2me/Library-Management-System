require("dotenv").config();

const prisma = require("./db");
const {
  generateBookEmbedding,
  toVectorLiteral,
} = require("./services/bookEmbedding");

const DELAY_MS = 400;
const force = process.argv.includes("--force");

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const books = force
    ? await prisma.$queryRaw`
        SELECT "id", "title", "author", "category", "publishedYear", "overview"
        FROM "Book"
        ORDER BY "id" ASC
      `
    : await prisma.$queryRaw`
        SELECT "id", "title", "author", "category", "publishedYear", "overview"
        FROM "Book"
        WHERE "embedding" IS NULL
        ORDER BY "id" ASC
      `;

  console.log(
    force
      ? `Force mode enabled: re-embedding all ${books.length} books.`
      : `Found ${books.length} books without embeddings.`
  );

  let updated = 0;
  let failed = 0;

  for (let i = 0; i < books.length; i++) {
    const book = books[i];

    try {
      const embedding = await generateBookEmbedding(book);

      if (!embedding) {
        console.warn(`Skipped book #${book.id} (${book.title})`);
        failed++;
      } else {
        const vectorLiteral = toVectorLiteral(embedding);
        await prisma.$executeRaw`
          UPDATE "Book"
          SET "embedding" = ${vectorLiteral}::vector
          WHERE "id" = ${book.id}
        `;

        updated++;
        console.log(`[${updated}/${books.length}] Embedded: ${book.title}`);
      }
    } catch (err) {
      console.warn(`Error embedding book #${book.id} (${book.title}): ${err.message}`);
      failed++;
    }

    if (i < books.length - 1) {
      await sleep(DELAY_MS);
    }
  }

  console.log(`Done. Updated: ${updated}, Failed: ${failed}`);
}

main()
  .catch((err) => {
    console.error("Backfill error:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
