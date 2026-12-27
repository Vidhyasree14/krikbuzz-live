const { getConnectionState, isDatabaseConnected } = require("../config/database");

function createHealthController({ wsServer, simulator, aiProvider }) {
  return {
    getHealth(req, res) {
      const dbConnected = isDatabaseConnected();
      res.status(200).json({
        status: "ok",
        service: "krikbuzz-live-api",
        storage: "mongodb",
        database: {
          connected: dbConnected,
          state: getConnectionState(),
        },
        aiProvider: aiProvider ? aiProvider.getActiveProviderName() : "deterministic-fallback",
        connectedClients: wsServer ? wsServer.getConnectedCount() : 0,
        demoMatchRunning: simulator ? simulator.isRunning("demo") : false,
        timestamp: new Date().toISOString(),
      });
    },
  };
}

module.exports = createHealthController;
