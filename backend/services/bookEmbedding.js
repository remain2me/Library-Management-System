const { GoogleGenAI } = require("@google/genai");

let ai;

const EMBEDDING_MODEL =
  process.env.GEMINI_EMBEDDING_MODEL || "gemini-embedding-001";
const EMBEDDING_DIMENSIONS = 768;
const MAX_TEXT_LENGTH = 2000;
const REQUEST_TIMEOUT_MS = 10000;
const MAX_ATTEMPTS = 2;

function getAIClient() {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY is missing.");
  }

  if (!ai) {
    ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
    });
  }

  return ai;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout(promise, timeoutMs, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });

  return Promise.race([promise, timeout]).finally(() => {
    clearTimeout(timer);
  });
}

function isTransientError(error) {
  const status = error?.status || error?.code;
  const message = String(error?.message || "");
  return (
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    /429|500|502|503|504|high demand|overloaded|temporarily|timed out|ECONNRESET|ETIMEDOUT|fetch failed/i.test(
      message
    )
  );
}

function isValidVector(values) {
  if (!Array.isArray(values) || values.length !== EMBEDDING_DIMENSIONS) {
    return false;
  }

  let normSq = 0;
  for (let i = 0; i < values.length; i++) {
    const n = values[i];
    if (typeof n !== "number" || !Number.isFinite(n)) {
      return false;
    }
    normSq += n * n;
  }

  return normSq > 0;
}

function buildBookEmbeddingText(book = {}) {
  const parts = [];

  if (typeof book.title === "string" && book.title.trim()) {
    parts.push(`Title: ${book.title.trim()}`);
  }
  if (typeof book.author === "string" && book.author.trim()) {
    parts.push(`Author: ${book.author.trim()}`);
  }
  if (typeof book.category === "string" && book.category.trim()) {
    parts.push(`Category: ${book.category.trim()}`);
  }
  if (
    book.publishedYear !== null &&
    book.publishedYear !== undefined &&
    String(book.publishedYear).trim() !== ""
  ) {
    parts.push(`Published Year: ${book.publishedYear}`);
  }
  if (typeof book.overview === "string" && book.overview.trim()) {
    parts.push(`Overview: ${book.overview.trim()}`);
  }

  return parts.join("\n").slice(0, MAX_TEXT_LENGTH);
}

async function generateEmbedding(text, taskType) {
  if (typeof text !== "string" || !text.trim()) {
    return null;
  }

  const cleanedText = text.trim().slice(0, MAX_TEXT_LENGTH);

  let client;
  try {
    client = getAIClient();
  } catch (error) {
    console.error("Embedding client error:", error.message);
    return null;
  }

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const response = await withTimeout(
        client.models.embedContent({
          model: EMBEDDING_MODEL,
          contents: cleanedText,
          config: {
            taskType,
            outputDimensionality: EMBEDDING_DIMENSIONS,
          },
        }),
        REQUEST_TIMEOUT_MS,
        "Embedding API"
      );

      const values =
        response?.embeddings?.[0]?.values || response?.embedding?.values;

      if (!isValidVector(values)) {
        console.warn("Embedding generation returned an unexpected vector shape.");
        return null;
      }

      return values;
    } catch (error) {
      const canRetry = attempt < MAX_ATTEMPTS && isTransientError(error);
      console.error(
        `Embedding API error (attempt ${attempt}/${MAX_ATTEMPTS}):`,
        error.message
      );

      if (!canRetry) {
        return null;
      }

      await sleep(800 * attempt);
    }
  }

  return null;
}

async function generateBookEmbedding(book) {
  const text = buildBookEmbeddingText(book);
  if (!text) return null;
  return generateEmbedding(text, "RETRIEVAL_DOCUMENT");
}

async function generateQueryEmbedding(query) {
  if (typeof query !== "string") return null;
  const normalized = query.replace(/\s+/g, " ").trim();
  if (!normalized) return null;
  return generateEmbedding(normalized, "RETRIEVAL_QUERY");
}

function toVectorLiteral(embedding) {
  if (!isValidVector(embedding)) {
    throw new Error("Invalid embedding vector.");
  }
  return `[${embedding.join(",")}]`;
}

module.exports = {
  EMBEDDING_DIMENSIONS,
  buildBookEmbeddingText,
  generateBookEmbedding,
  generateQueryEmbedding,
  toVectorLiteral,
};
