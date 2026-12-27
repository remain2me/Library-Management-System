require("dotenv").config();

const prisma = require("./db");
const { generateBookOverview } = require("./services/bookOverview");

const DELAY_MS = 4500;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const books = await prisma.book.findMany({
    where: { overview: null },
    orderBy: { id: "asc" },
  });

  console.log(`Found ${books.length} books without overview.`);

  let updated = 0;
  let failed = 0;

  for (const book of books) {
    const rawOverview = await generateBookOverview({
      title: book.title,
      author: book.author,
      category: book.category,
      publishedYear: book.publishedYear,
    });

    const overview = rawOverview ? rawOverview.replace(/\*/g, "").trim() : null;

    if (!overview) {
      console.warn(`Skipped book #${book.id} (${book.title})`);
      failed++;
      await sleep(DELAY_MS);
      continue;
    }

    await prisma.book.update({
      where: { id: book.id },
      data: { overview },
    });

    updated++;
    console.log(`[${updated}/${books.length}] Overview saved: ${book.title}`);
    await sleep(DELAY_MS);
  }

  console.log(`Done. Updated: ${updated}, Failed: ${failed}`);
}

main()
  .catch((err) => {
    console.error("Overview backfill error:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
