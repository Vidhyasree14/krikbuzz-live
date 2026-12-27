const express = require("express");
const { ROLES } = require("../utils/constants");

function createMatchRoutes({
  matchController,
  predictionController,
  chatController,
  askController,
  authMiddleware,
}) {
  const router = express.Router();

  // Public match reads
  router.get("/", matchController.listMatches);
  router.get("/:id", matchController.getMatchById);
  router.get("/:id/balls", matchController.getBallsSince);
  router.get("/:id/commentary", matchController.getCommentarySince);

  // Predictions & leaderboard
  router.post(
    "/:id/predictions",
    authMiddleware.authenticate,
    predictionController.createPrediction
  );
  router.get(
    "/:id/predictions/me",
    authMiddleware.authenticate,
    predictionController.getMyPredictions
  );
  router.get(
    "/:id/leaderboard",
    authMiddleware.optionalAuth,
    predictionController.getLeaderboard
  );

  // Live fan chat
  router.get("/:id/chat", chatController.listMessages);
  router.post("/:id/chat", authMiddleware.authenticate, chatController.postMessage);

  // Ask Match AI (grounded in in-memory match data)
  router.post("/:id/ask", authMiddleware.optionalAuth, askController.ask);

  // Admin-only simulation endpoint
  router.post(
    "/:id/simulate",
    authMiddleware.authenticate,
    authMiddleware.requireRole(ROLES.ADMIN),
    matchController.simulate
  );

  return router;
}

module.exports = createMatchRoutes;
