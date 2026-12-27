const http = require("http");
const path = require("path");
const fs = require("fs");
const express = require("express");
const cors = require("cors");
const env = require("./config/env");

// MongoDB-backed repositories (Mongoose)
const UserRepository = require("./repositories/userRepository");
const MatchRepository = require("./repositories/matchRepository");
const PredictionRepository = require("./repositories/predictionRepository");
const ChatRepository = require("./repositories/chatRepository");
const CommentaryRepository = require("./repositories/commentaryRepository");

// Services
const AuthService = require("./services/authService");
const { MatchSimulator } = require("./services/matchSimulator");
const { PredictionService } = require("./services/predictionService");
const ModerationService = require("./services/moderationService");
const ChatService = require("./services/chatService");
const AIProvider = require("./services/aiProvider");
const { CommentaryService } = require("./services/commentaryService");
const AskMatchService = require("./services/askMatchService");

// Sockets & Middleware
const MatchWebSocketServer = require("./sockets/wsServer");
const createAuthMiddleware = require("./middleware/auth");
const { notFoundHandler, errorHandler } = require("./middleware/errorHandler");

// Controllers & Routes
const createHealthController = require("./controllers/healthController");
const createAuthController = require("./controllers/authController");
const createMatchController = require("./controllers/matchController");
const createPredictionController = require("./controllers/predictionController");
const createChatController = require("./controllers/chatController");
const createAskController = require("./controllers/askController");

const createHealthRoutes = require("./routes/healthRoutes");
const createAuthRoutes = require("./routes/authRoutes");
const createMatchRoutes = require("./routes/matchRoutes");

async function createKrikbuzzServer(options = {}) {
  const autoStartDemo = options.autoStartDemo !== undefined ? options.autoStartDemo : true;
  const simIntervalMs = options.simIntervalMs || env.simIntervalMs;
  const oversPerInnings = options.oversPerInnings || env.oversPerInnings;

  // Initialize MongoDB-backed repositories (allows optional repository overrides for isolated tests)
  const userRepository = options.repositories?.userRepository || new UserRepository();
  const matchRepository = options.repositories?.matchRepository || new MatchRepository();
  const predictionRepository =
    options.repositories?.predictionRepository || new PredictionRepository();
  const chatRepository = options.repositories?.chatRepository || new ChatRepository();
  const commentaryRepository =
    options.repositories?.commentaryRepository || new CommentaryRepository();

  await userRepository.seedDefaults();

  // Initialize services
  const authService = new AuthService(userRepository);
  const aiProvider = new AIProvider(options.aiOptions);
  const moderationService = new ModerationService({
    ...options.moderationOptions,
    aiProvider,
  });
  const predictionService = new PredictionService(predictionRepository, matchRepository);
  const chatService = new ChatService(chatRepository, matchRepository, moderationService);
  const commentaryService = new CommentaryService(commentaryRepository, aiProvider);
  const askMatchService = new AskMatchService(matchRepository, commentaryRepository, aiProvider);
  const simulator = new MatchSimulator(matchRepository, {
    intervalMs: simIntervalMs,
    oversPerInnings,
  });

  // Express app + HTTP server + raw `ws` WebSocket server
  const app = express();
  app.use(
    cors({
      origin: env.clientOrigin === "*" ? true : env.clientOrigin.split(",").map((s) => s.trim()),
      credentials: true,
    })
  );
  app.use(express.json({ limit: "256kb" }));

  const httpServer = http.createServer(app);
  const wsServer = new MatchWebSocketServer(httpServer, matchRepository, commentaryRepository);

  // Wire asynchronous commentary broadcast separately from live ball score broadcast
  commentaryService.setOnCommentary((entry) => {
    wsServer.broadcastEvent(entry.matchId, entry);
  });

  // Wire simulator callbacks -> live WS broadcast (AFTER DB persistence) + async AI commentary + prediction scoring
  simulator.setCallbacks({
    onBall: async (ballEvent, snapshot) => {
      // 1. Broadcast persisted score event immediately (never wait on AI commentary)
      wsServer.broadcastBall(ballEvent.matchId, ballEvent);
      wsServer.broadcastEvent(ballEvent.matchId, {
        type: "match_state",
        matchId: ballEvent.matchId,
        match: snapshot,
      });

      // 2. Queue AI commentary asynchronously
      commentaryService.queueCommentary(ballEvent, snapshot);
    },
    onOverComplete: async ({ matchId, innings, over, runs }) => {
      const result = await predictionService.scoreCompletedOver({
        matchId,
        innings,
        over,
        runs,
      });
      wsServer.broadcastEvent(matchId, {
        type: "leaderboard_update",
        matchId,
        overResult: {
          innings: result.innings,
          over: result.over,
          actualRuns: result.actualRuns,
          actualBucket: result.actualBucket,
          scoredCount: result.scoredCount,
        },
        leaderboard: result.leaderboard,
      });
    },
    onMatchReset: async (snapshot) => {
      await Promise.all([
        commentaryService.resetMatch(snapshot.id),
        predictionService.resetMatch(snapshot.id),
        chatService.resetMatch(snapshot.id),
      ]);
      wsServer.broadcastEvent(snapshot.id, {
        type: "match_reset",
        matchId: snapshot.id,
        match: snapshot,
        leaderboard: [],
        timestamp: new Date().toISOString(),
      });
    },
    onStateChange: (snapshot) => {
      wsServer.broadcastEvent(snapshot.id, {
        type: "match_state",
        matchId: snapshot.id,
        match: snapshot,
      });
    },
  });

  // Ensure demo match exists in MongoDB (idempotent; resumes persisted state & seqCounter)
  await simulator.initDemoMatch({ autoStart: autoStartDemo });

  // Middleware & routes
  const authMiddleware = createAuthMiddleware(authService);
  const healthController = createHealthController({ wsServer, simulator, aiProvider });
  const authController = createAuthController(authService);
  const matchController = createMatchController({
    matchRepository,
    simulator,
    commentaryService,
    wsServer,
  });
  const predictionController = createPredictionController(predictionService);
  const chatController = createChatController(chatService, wsServer);
  const askController = createAskController(askMatchService);

  app.use("/api", createHealthRoutes(healthController));
  app.use("/api/auth", createAuthRoutes(authController, authMiddleware));
  app.use(
    "/api/matches",
    createMatchRoutes({
      matchController,
      predictionController,
      chatController,
      askController,
      authMiddleware,
    })
  );

  // Serve built React frontend from client/dist at the backend base URL (e.g. http://localhost:5000)
  const clientDistPath = path.resolve(__dirname, "../client/dist");
  const clientIndexHtml = path.join(clientDistPath, "index.html");
  if (fs.existsSync(clientIndexHtml)) {
    app.use(express.static(clientDistPath));
    // Express 5-safe SPA fallback: send index.html for non-API/non-WS HTML GET routes
    app.use((req, res, next) => {
      if (
        req.method === "GET" &&
        !req.path.startsWith("/api") &&
        !req.path.startsWith("/ws") &&
        req.accepts("html")
      ) {
        return res.sendFile(clientIndexHtml);
      }
      return next();
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  async function close() {
    simulator.stopAll();
    await wsServer.close();
    await new Promise((resolve) => {
      if (httpServer.listening) {
        httpServer.close(() => resolve());
      } else {
        resolve();
      }
    });
  }

  return {
    app,
    httpServer,
    wsServer,
    close,
    services: {
      authService,
      simulator,
      predictionService,
      moderationService,
      chatService,
      commentaryService,
      askMatchService,
      aiProvider,
    },
    repositories: {
      userRepository,
      matchRepository,
      predictionRepository,
      chatRepository,
      commentaryRepository,
    },
  };
}

module.exports = { createKrikbuzzServer };
