const crypto = require("crypto");
require("dotenv").config();

// Generate an ephemeral secret if JWT_SECRET is omitted in local dev so
// no hardcoded weak secret is ever checked into source control.
const fallbackJwtSecret = crypto.randomBytes(32).toString("hex");

if (!process.env.JWT_SECRET && process.env.NODE_ENV === "production") {
  throw new Error("JWT_SECRET environment variable is required in production.");
}

const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT) || 5000,
  mongodbUri: process.env.MONGODB_URI || "",
  clientOrigin: process.env.CLIENT_ORIGIN || "*",
  jwtSecret: process.env.JWT_SECRET || fallbackJwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "24h",
  simIntervalMs: Math.max(1000, Number(process.env.SIM_INTERVAL_MS) || 3000),
  oversPerInnings: Math.min(20, Math.max(2, Number(process.env.OVERS_PER_INNINGS) || 10)),
  ai: {
    provider: (process.env.AI_PROVIDER || "fallback").toLowerCase(), // "gemini" | "openai" | "fallback"
    openaiApiKey: process.env.OPENAI_API_KEY || "",
    openaiModel: process.env.OPENAI_MODEL || "gpt-4o-mini",
    geminiApiKey: process.env.GEMINI_API_KEY || "",
    geminiModel: process.env.GEMINI_MODEL || "gemini-flash-latest",
    timeoutMs: Math.max(1000, Number(process.env.AI_TIMEOUT_MS) || 8000),
    cooldownMs: Math.max(5000, Number(process.env.AI_COOLDOWN_MS) || 30000),
  },
  moderation: {
    provider: (process.env.MODERATION_PROVIDER || "fallback").toLowerCase(), // "gemini" | "openai" | "fallback"
    openaiApiKey: process.env.OPENAI_API_KEY || "",
  },
  demoSeed: {
    adminEmail: process.env.DEMO_ADMIN_EMAIL || "admin@krikbuzz.live",
    adminPassword: process.env.DEMO_ADMIN_PASSWORD || "Admin@123",
    fanEmail: process.env.DEMO_FAN_EMAIL || "fan@krikbuzz.live",
    fanPassword: process.env.DEMO_FAN_PASSWORD || "Fan@123",
  },
};

module.exports = env;
