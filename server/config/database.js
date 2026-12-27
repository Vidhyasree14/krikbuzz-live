const mongoose = require("mongoose");

const READY_STATES = Object.freeze({
  0: "disconnected",
  1: "connected",
  2: "connecting",
  3: "disconnecting",
});

/**
 * Establish a MongoDB Atlas connection using Mongoose.
 * Reads `process.env.MONGODB_URI` unless an explicit URI is passed (e.g., tests).
 * Never logs credentials or the raw URI string.
 */
async function connectDatabase(uri = process.env.MONGODB_URI, options = {}) {
  const connectionUri = typeof uri === "string" ? uri.trim() : "";

  if (!connectionUri) {
    throw new Error(
      "MONGODB_URI is missing. Add MONGODB_URI to server/.env before starting the server."
    );
  }

  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  mongoose.set("strictQuery", true);

  try {
    await mongoose.connect(connectionUri, {
      serverSelectionTimeoutMS: 10000,
      socketTimeoutMS: 45000,
      maxPoolSize: 10,
      autoIndex: true,
      ...options,
    });
  } catch (err) {
    // Throw a clean error without echoing the raw URI or credentials.
    const safeMsg = String(err.message || "Unknown MongoDB connection error").replace(
      /mongodb(\+srv)?:\/\/[^\s@]+@/gi,
      "mongodb$1://***:***@"
    );
    throw new Error(`Failed to connect to MongoDB: ${safeMsg}`);
  }

  const dbName = mongoose.connection.name || "default";
  const host = mongoose.connection.host || "atlas";
  console.log(`[Database] Connected to MongoDB (db="${dbName}", host="${host}")`);
  return mongoose.connection;
}

async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    console.log("[Database] Disconnected from MongoDB");
  }
}

function isDatabaseConnected() {
  return mongoose.connection.readyState === 1;
}

function getConnectionState() {
  return READY_STATES[mongoose.connection.readyState] || "unknown";
}

module.exports = {
  connectDatabase,
  disconnectDatabase,
  isDatabaseConnected,
  getConnectionState,
};
