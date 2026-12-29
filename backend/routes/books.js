const express = require("express");
const prisma = require("../db");
const { authenticate, authorize } = require("../middleware/authMiddleware");
const { generateBookOverview } = require("../services/bookOverview");
const {
  generateBookEmbedding,
  generateQueryEmbedding,
  toVectorLiteral,
} = require("../services/bookEmbedding");
const {
  getPersonalizedRecommendations,
  getSimilarBooks,
} = require("../services/bookRecommendation");

const router = express.Router();
const staffOnly = [authenticate, authorize("LIBRARIAN")];

const ITEM_TYPES = ["BOOK", "JOURNAL", "MAGAZINE", "NEWSPAPER", "RARE"];
const OVERVIEW_TIMEOUT_MS = 25000;
const EMBEDDING_TIMEOUT_MS = 12000;
const MAX_COSINE_DISTANCE = 0.45;
const MIN_SEARCH_LENGTH = 2;
const MAX_SEARCH_LENGTH = 300;

async function withTimeout(promise, timeoutMs) {
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve(null), timeoutMs);
  });
  try {
    return await Promise.race([promise, timeout]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function overviewWithTimeout(book) {
  const text = await withTimeout(
    generateBookOverview({
      title: book.title,
      author: book.author,
      category: book.category,
      publishedYear: book.publishedYear,
    }),
    OVERVIEW_TIMEOUT_MS
  );
  return text ? text.replace(/[*#`]+/g, "").replace(/\s+/g, " ").trim() : null;
}

async function saveBookEmbedding(book) {
  const embedding = await withTimeout(
    generateBookEmbedding(book),
    EMBEDDING_TIMEOUT_MS
  );
  if (!embedding) return false;

  try {
    const vectorLiteral = toVectorLiteral(embedding);
    await prisma.$executeRaw`
      UPDATE "Book"
      SET "embedding" = ${vectorLiteral}::vector
      WHERE "id" = ${book.id}
    `;
    return true;
  } catch (error) {
    console.error("Failed to save book embedding:", error.message);
    return false;
  }
}

function isLikelyIsbn(query) {
  if (!/^[0-9Xx-\s]+$/.test(query)) return false;
  const compact = query.replace(/[-\s]/g, "");
  return compact.length >= 10 && compact.length <= 13;
}

async function runKeywordSearch(q, category, limit) {
  const where = {
    OR: [
      { title: { contains: q, mode: "insensitive" } },
      { author: { contains: q, mode: "insensitive" } },
      { category: { contains: q, mode: "insensitive" } },
      { overview: { contains: q, mode: "insensitive" } },
      { isbn: { contains: q, mode: "insensitive" } },
    ],
  };

  if (category) {
    where.category = { equals: category, mode: "insensitive" };
  }

  return prisma.book.findMany({
    where,
    orderBy: { title: "asc" },
    take: limit,
  });
}

function cleanBook(body) {
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const author = typeof body.author === "string" ? body.author.trim() : "";
  if (!title || !author) return { error: "Title and author are required" };

  const data = { title, author };

  if (body.isbn != null && body.isbn !== "") data.isbn = String(body.isbn).trim();
  if (body.category != null && body.category !== "") data.category = String(body.category).trim();

  if (body.itemType != null) {
    if (!ITEM_TYPES.includes(body.itemType))
      return { error: `itemType must be one of: ${ITEM_TYPES.join(", ")}` };
    data.itemType = body.itemType;
  }
  if (body.isIssuable != null) {
    if (typeof body.isIssuable !== "boolean") return { error: "isIssuable must be true or false" };
    data.isIssuable = body.isIssuable;
  }
  if (body.publishedYear != null && body.publishedYear !== "") {
    const y = Number(body.publishedYear);
    if (!Number.isInteger(y) || y < 1 || y > new Date().getFullYear() + 1)
      return { error: "publishedYear is not a valid year" };
    data.publishedYear = y;
  }
  if (body.price != null && body.price !== "") {
    const p = Number(body.price);
    if (!Number.isFinite(p) || p < 0) return { error: "price must be a positive number" };
    data.price = p;
  }
  if (body.totalCopies != null) {
    const c = Number(body.totalCopies);
    if (!Number.isInteger(c) || c < 1) return { error: "totalCopies must be a whole number, at least 1" };
    data.totalCopies = c;
  }
  return { data };
}

router.post("/", staffOnly, async (req, res) => {
  const { data, error } = cleanBook(req.body ?? {});
  if (error) return res.status(400).json({ error });

  let book;
  try {
    book = await prisma.book.create({ data });
  } catch (e) {
    if (e.code === "P2002") return res.status(409).json({ error: "A book with this ISBN already exists" });
    console.error(e);
    return res.status(500).json({ error: "Could not add the book" });
  }

  let overviewGenerated = false;
  const overview = await overviewWithTimeout(book);
  if (overview) {
    try {
      book = await prisma.book.update({ where: { id: book.id }, data: { overview } });
      overviewGenerated = true;
    } catch (e) {
      console.error("Failed to save generated overview:", e.message);
    }
  }

  const embeddingGenerated = await saveBookEmbedding(book);

  return res.status(201).json({
    book,
    overviewGenerated,
    embeddingGenerated,
  });
});

router.post("/:id/overview", staffOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "Invalid book id" });
  }

  try {
    let book = await prisma.book.findUnique({ where: { id } });
    if (!book) return res.status(404).json({ error: "Book not found" });

    const overview = await overviewWithTimeout(book);
    if (!overview) {
      return res.status(502).json({
        error: "The AI could not write an overview right now, please try again",
      });
    }

    book = await prisma.book.update({ where: { id }, data: { overview } });
    const embeddingGenerated = await saveBookEmbedding(book);

    return res.json({ book, embeddingGenerated });
  } catch (error) {
    console.error("Overview route error:", error);
    return res.status(500).json({ error: "Could not update book overview" });
  }
});

router.get("/search", authenticate, async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.replace(/\s+/g, " ").trim() : "";
  const category = typeof req.query.category === "string" ? req.query.category.trim() : "";
  const limit = Math.min(20, Math.max(1, parseInt(req.query.limit, 10) || 5));

  if (!q) {
    return res.status(400).json({ error: "Search query (q) is required" });
  }
  if (q.length < MIN_SEARCH_LENGTH) {
    return res.status(400).json({
      error: `Search query must be at least ${MIN_SEARCH_LENGTH} characters`,
    });
  }
  if (q.length > MAX_SEARCH_LENGTH) {
    return res.status(400).json({
      error: `Search query must be ${MAX_SEARCH_LENGTH} characters or fewer`,
    });
  }

  try {
    if (isLikelyIsbn(q)) {
      const books = await runKeywordSearch(q, category, limit);
      return res.json({ books, mode: "keyword", count: books.length });
    }

    const queryEmbedding = await withTimeout(
      generateQueryEmbedding(q),
      EMBEDDING_TIMEOUT_MS
    );

    if (queryEmbedding) {
      try {
        const vectorLiteral = toVectorLiteral(queryEmbedding);
        const books = await prisma.$queryRaw`
          SELECT
            "id",
            "title",
            "author",
            "isbn",
            "itemType",
            "isIssuable",
            "category",
            "overview",
            "publishedYear",
            "price",
            "totalCopies",
            "createdAt",
            ROUND((1 - ("embedding" <=> ${vectorLiteral}::vector))::numeric, 4)::float AS "similarity"
          FROM "Book"
          WHERE "embedding" IS NOT NULL
            AND (${category} = '' OR LOWER("category") = LOWER(${category}))
            AND ("embedding" <=> ${vectorLiteral}::vector) < ${MAX_COSINE_DISTANCE}
          ORDER BY "embedding" <=> ${vectorLiteral}::vector ASC
          LIMIT ${limit}
        `;

        if (books.length > 0) {
          return res.json({ books, mode: "semantic", count: books.length });
        }

        const keywordBooks = await runKeywordSearch(q, category, limit);
        return res.json({
          books: keywordBooks,
          mode: keywordBooks.length > 0 ? "keyword_fallback" : "semantic",
          count: keywordBooks.length,
        });
      } catch (error) {
        console.error(
          "Semantic search query failed, falling back to keyword search:",
          error.message
        );
      }
    }

    const books = await runKeywordSearch(q, category, limit);
    return res.json({ books, mode: "keyword_fallback", count: books.length });
  } catch (error) {
    console.error("Search route error:", error);
    return res.status(500).json({ error: "Could not search books" });
  }
});

router.get("/recommendations", authenticate, async (req, res) => {
  const userId = Number(req.user && req.user.id);
  if (!Number.isInteger(userId) || userId <= 0) {
    return res.status(401).json({ error: "Please log in first" });
  }

  try {
    const result = await getPersonalizedRecommendations(userId, {
      limit: req.query.limit,
      category: req.query.category,
    });
    return res.json(result);
  } catch (error) {
    console.error("Recommendations route error:", error);
    return res.status(500).json({ error: "Could not fetch recommendations" });
  }
});

router.get("/:id/similar", authenticate, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "Invalid book id" });
  }

  try {
    const result = await getSimilarBooks(id, { limit: req.query.limit });
    if (!result) return res.status(404).json({ error: "Book not found" });
    return res.json(result);
  } catch (error) {
    console.error("Similar books route error:", error);
    return res.status(500).json({ error: "Could not fetch similar books" });
  }
});

router.get("/", authenticate, async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 20));
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  const category = typeof req.query.category === "string" ? req.query.category.trim() : "";

  const where = {};
  if (q) {
    where.OR = [
      { title: { contains: q, mode: "insensitive" } },
      { author: { contains: q, mode: "insensitive" } },
      { isbn: { contains: q, mode: "insensitive" } },
    ];
  }
  if (category) where.category = { equals: category, mode: "insensitive" };

  try {
    const [total, books] = await Promise.all([
      prisma.book.count({ where }),
      prisma.book.findMany({
        where,
        orderBy: { title: "asc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);
    return res.json({ books, total, page, pages: Math.ceil(total / limit) });
  } catch (error) {
    console.error("List books error:", error);
    return res.status(500).json({ error: "Could not fetch books" });
  }
});

router.get("/:id", authenticate, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "Invalid book id" });
  }

  try {
    const book = await prisma.book.findUnique({ where: { id } });
    if (!book) return res.status(404).json({ error: "Book not found" });
    return res.json({ book });
  } catch (error) {
    console.error("Get book error:", error);
    return res.status(500).json({ error: "Could not fetch the book" });
  }
});

module.exports = router;
