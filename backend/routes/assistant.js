const express = require("express");
const { authenticate } = require("../middleware/authMiddleware");
const {
  chatWithAssistant,
  getAssistantSuggestions,
} = require("../services/libraryAssistant");

const router = express.Router();

const MIN_MESSAGE_LENGTH = 2;
const MAX_MESSAGE_LENGTH = 500;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 12;

const userRequestTimestamps = new Map();

function assistantRateLimit(req, res, next) {
  const userId = req.user && req.user.id;
  if (!userId) return next();

  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;

  const recent = (userRequestTimestamps.get(userId) || []).filter(
    (ts) => ts > windowStart
  );

  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
    const retryAfterSec = Math.max(
      1,
      Math.ceil((recent[0] + RATE_LIMIT_WINDOW_MS - now) / 1000)
    );
    res.set("Retry-After", String(retryAfterSec));
    return res.status(429).json({
      error: `Too many assistant requests. Please wait ${retryAfterSec} seconds and try again.`,
    });
  }

  recent.push(now);
  userRequestTimestamps.set(userId, recent);

  // Lazy cleanup to keep memory bounded
  if (userRequestTimestamps.size > 500) {
    for (const [id, timestamps] of userRequestTimestamps.entries()) {
      const valid = timestamps.filter((ts) => ts > windowStart);
      if (valid.length === 0) userRequestTimestamps.delete(id);
      else userRequestTimestamps.set(id, valid);
    }
  }

  return next();
}

router.get("/suggestions", authenticate, async (req, res) => {
  const userId = Number(req.user && req.user.id);
  if (!Number.isInteger(userId) || userId <= 0) {
    return res.status(401).json({ error: "Please log in first" });
  }

  try {
    const result = await getAssistantSuggestions(userId);
    return res.json(result);
  } catch (error) {
    console.error("Assistant suggestions route error:", error);
    return res.status(500).json({ error: "Could not load assistant suggestions" });
  }
});

router.post("/chat", authenticate, assistantRateLimit, async (req, res) => {
  const userId = Number(req.user && req.user.id);
  if (!Number.isInteger(userId) || userId <= 0) {
    return res.status(401).json({ error: "Please log in first" });
  }

  const body = req.body ?? {};
  const message =
    typeof body.message === "string"
      ? body.message.replace(/\s+/g, " ").trim()
      : "";

  if (!message) {
    return res.status(400).json({ error: "Message is required" });
  }
  if (message.length < MIN_MESSAGE_LENGTH) {
    return res.status(400).json({
      error: `Message must be at least ${MIN_MESSAGE_LENGTH} characters`,
    });
  }
  if (message.length > MAX_MESSAGE_LENGTH) {
    return res.status(400).json({
      error: `Message must be ${MAX_MESSAGE_LENGTH} characters or fewer`,
    });
  }

  if (body.history !== undefined && !Array.isArray(body.history)) {
    return res.status(400).json({ error: "history must be an array" });
  }

  try {
    const result = await chatWithAssistant(userId, message, body.history);
    return res.json(result);
  } catch (error) {
    console.error("Assistant chat route error:", error);
    return res.status(500).json({ error: "Could not process your request right now" });
  }
});

module.exports = router;
