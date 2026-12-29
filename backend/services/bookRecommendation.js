const prisma = require("../db");

const RECENT_SEED_LIMIT = 5;
const MAX_REC_COSINE_DISTANCE = 0.24;     // min similarity 0.76 (diff_category p90 = 0.7598 ke upar)
const MAX_SIMILAR_COSINE_DISTANCE = 0.22; // min similarity 0.78 (same_category avg = 0.7855 ke paas)


function parseLimit(raw, defaultLimit, maxLimit = 20) {
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return defaultLimit;
  return Math.min(maxLimit, parsed);
}

function cleanCategory(raw) {
  return typeof raw === "string" ? raw.trim() : "";
}

async function getFallbackRecommendations(userId, limit, category) {
  const rows = await prisma.$queryRaw`
    WITH excluded_books AS (
      SELECT DISTINCT "bookId" FROM "Loan" WHERE "borrowerId" = ${userId}
      UNION
      SELECT DISTINCT "bookId" FROM "Hold"
      WHERE "userId" = ${userId} AND "status" = 'ACTIVE'::"HoldStatus"
      UNION
      SELECT DISTINCT "bookId" FROM "Reservation"
      WHERE "userId" = ${userId}
        AND "status" IN ('WAITING'::"ReservationStatus", 'READY'::"ReservationStatus")
    ),
    loan_counts AS (
      SELECT "bookId", COUNT(*)::int AS borrow_count
      FROM "Loan"
      GROUP BY "bookId"
    )
    SELECT
      b."id",
      b."title",
      b."author",
      b."isbn",
      b."itemType",
      b."isIssuable",
      b."category",
      b."overview",
      b."publishedYear",
      b."price",
      b."totalCopies",
      b."createdAt",
      COALESCE(lc.borrow_count, 0)::int AS "borrowCount"
    FROM "Book" b
    LEFT JOIN loan_counts lc ON lc."bookId" = b."id"
    WHERE NOT EXISTS (
        SELECT 1 FROM excluded_books eb WHERE eb."bookId" = b."id"
      )
      AND (${category} = '' OR LOWER(COALESCE(b."category", '')) = LOWER(${category}))
    ORDER BY COALESCE(lc.borrow_count, 0) DESC, b."createdAt" DESC, b."id" DESC
    LIMIT ${limit}
  `;

  const hasPopular = rows.some((row) => row.borrowCount > 0);
  const books = rows.map(({ borrowCount, ...book }) => book);

  return {
    books,
    mode: hasPopular ? "popular_fallback" : "latest_fallback",
    count: books.length,
    basedOnCount: 0,
  };
}

async function getPersonalizedRecommendations(userId, options = {}) {
  const limit = parseLimit(options.limit, 8, 20);
  const category = cleanCategory(options.category);

  try {
    const rows = await prisma.$queryRaw`
      WITH recent_seeds AS (
        SELECT
          l."bookId",
          MAX(l."issuedAt") AS last_issued
        FROM "Loan" l
        INNER JOIN "Book" b ON b."id" = l."bookId"
        WHERE l."borrowerId" = ${userId}
          AND b."embedding" IS NOT NULL
        GROUP BY l."bookId"
        ORDER BY last_issued DESC
        LIMIT ${RECENT_SEED_LIMIT}
      ),
      user_profile AS (
        SELECT
          AVG(b."embedding") AS taste_vector,
          COUNT(*)::int AS seed_count
        FROM recent_seeds rs
        INNER JOIN "Book" b ON b."id" = rs."bookId"
      ),
      excluded_books AS (
        SELECT DISTINCT "bookId" FROM "Loan" WHERE "borrowerId" = ${userId}
        UNION
        SELECT DISTINCT "bookId" FROM "Hold"
        WHERE "userId" = ${userId} AND "status" = 'ACTIVE'::"HoldStatus"
        UNION
        SELECT DISTINCT "bookId" FROM "Reservation"
        WHERE "userId" = ${userId}
          AND "status" IN ('WAITING'::"ReservationStatus", 'READY'::"ReservationStatus")
      )
      SELECT
        b."id",
        b."title",
        b."author",
        b."isbn",
        b."itemType",
        b."isIssuable",
        b."category",
        b."overview",
        b."publishedYear",
        b."price",
        b."totalCopies",
        b."createdAt",
        ROUND((1 - (b."embedding" <=> up.taste_vector))::numeric, 4)::float AS "similarity",
        up.seed_count AS "basedOnCount"
      FROM "Book" b
      CROSS JOIN user_profile up
      WHERE up.taste_vector IS NOT NULL
        AND b."embedding" IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM excluded_books eb WHERE eb."bookId" = b."id"
        )
        AND (${category} = '' OR LOWER(COALESCE(b."category", '')) = LOWER(${category}))
        AND (b."embedding" <=> up.taste_vector) < ${MAX_REC_COSINE_DISTANCE}
        AND (b."embedding" <=> up.taste_vector) >= 0
      ORDER BY (b."embedding" <=> up.taste_vector) ASC, b."id" ASC
      LIMIT ${limit}
    `;

    if (rows.length > 0) {
      const basedOnCount = rows[0].basedOnCount;
      const books = rows.map(({ basedOnCount: _ignored, ...book }) => book);
      return {
        books,
        mode: "personalized",
        count: books.length,
        basedOnCount,
      };
    }
  } catch (error) {
    console.error(
      "Personalized recommendation query failed, falling back:",
      error.message
    );
  }

  return getFallbackRecommendations(userId, limit, category);
}

async function getSimilarBooks(bookId, options = {}) {
  const limit = parseLimit(options.limit, 5, 20);

  const targetBook = await prisma.book.findUnique({
    where: { id: bookId },
    select: { id: true, category: true },
  });

  if (!targetBook) {
    return null;
  }

  try {
    const books = await prisma.$queryRaw`
      WITH target AS (
        SELECT "embedding"
        FROM "Book"
        WHERE "id" = ${bookId}
          AND "embedding" IS NOT NULL
      )
      SELECT
        b."id",
        b."title",
        b."author",
        b."isbn",
        b."itemType",
        b."isIssuable",
        b."category",
        b."overview",
        b."publishedYear",
        b."price",
        b."totalCopies",
        b."createdAt",
        ROUND((1 - (b."embedding" <=> t."embedding"))::numeric, 4)::float AS "similarity"
      FROM "Book" b
      CROSS JOIN target t
      WHERE b."id" != ${bookId}
        AND b."embedding" IS NOT NULL
        AND (b."embedding" <=> t."embedding") < ${MAX_SIMILAR_COSINE_DISTANCE}
        AND (b."embedding" <=> t."embedding") >= 0
      ORDER BY (b."embedding" <=> t."embedding") ASC, b."id" ASC
      LIMIT ${limit}
    `;

    if (books.length > 0) {
      return {
        books,
        mode: "similar",
        count: books.length,
      };
    }
  } catch (error) {
    console.error(
      `Similar books vector query failed for book #${bookId}, falling back:`,
      error.message
    );
  }

  if (targetBook.category && targetBook.category.trim()) {
    const categoryBooks = await prisma.book.findMany({
      where: {
        id: { not: bookId },
        category: { equals: targetBook.category.trim(), mode: "insensitive" },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit,
    });

    if (categoryBooks.length > 0) {
      return {
        books: categoryBooks,
        mode: "category_fallback",
        count: categoryBooks.length,
      };
    }
  }

  return {
    books: [],
    mode: "similar",
    count: 0,
  };
}

module.exports = {
  getPersonalizedRecommendations,
  getSimilarBooks,
  RECENT_SEED_LIMIT,
  MAX_REC_COSINE_DISTANCE,
  MAX_SIMILAR_COSINE_DISTANCE,
};
