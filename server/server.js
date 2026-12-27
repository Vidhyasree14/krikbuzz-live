const env = require("./config/env");
const { connectDatabase, disconnectDatabase } = require("./config/database");
const { createKrikbuzzServer } = require("./app");

let activeServer = null;

async function start() {
  // Connect to MongoDB Atlas BEFORE starting Express or the match simulator.
  await connectDatabase(env.mongodbUri);

  activeServer = await createKrikbuzzServer({
    autoStartDemo: true,
  });

  const { httpServer, services } = activeServer;

  httpServer.listen(env.port, () => {
    console.log(`==================================================`);
    console.log(`  Krikbuzz Live Full-Stack Server`);
    console.log(`  App / API: http://localhost:${env.port}`);
    console.log(`  WebSocket: ws://localhost:${env.port}/ws?matchId=demo&since=0`);
    console.log(`  Storage:   MongoDB Atlas (Mongoose connected)`);
    console.log(`  AI Mode:   ${services.aiProvider.getActiveProviderName()}`);
    console.log(`  Demo Sim:  Running every ${env.simIntervalMs}ms`);
    console.log(`==================================================`);
  });
}

async function shutdown(signal) {
  console.log(`\nReceived ${signal}. Shutting down gracefully...`);
  try {
    if (activeServer) {
      await activeServer.close();
    }
    await disconnectDatabase();
    process.exit(0);
  } catch (err) {
    console.error("[Shutdown] Error during shutdown:", err.message);
    process.exit(1);
  }
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

start().catch((err) => {
  console.error("[Startup] Failed to start Krikbuzz Live server:", err.message);
  process.exit(1);
});
