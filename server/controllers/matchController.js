const AppError = require("../utils/AppError");
const { asyncHandler } = require("../middleware/errorHandler");

function createMatchController({
  matchRepository,
  simulator,
  commentaryService,
  wsServer,
}) {
  return {
    listMatches: asyncHandler(async (req, res) => {
      const matches = await simulator.listMatchSnapshots();
      res.status(200).json({ matches });
    }),

    getMatchById: asyncHandler(async (req, res) => {
      const { id } = req.params;
      const snapshot = await simulator.getMatchSnapshot(id);
      if (!snapshot) {
        throw new AppError(`Match '${id}' not found.`, 404, "MATCH_NOT_FOUND");
      }
      res.status(200).json({ match: snapshot });
    }),

    getBallsSince: asyncHandler(async (req, res) => {
      const { id } = req.params;
      const match = await matchRepository.getMatch(id);
      if (!match) {
        throw new AppError(`Match '${id}' not found.`, 404, "MATCH_NOT_FOUND");
      }
      const sinceParam = req.query.since;
      const parsed = Number(sinceParam);
      const sinceSeq =
        sinceParam !== undefined && Number.isFinite(parsed) && parsed >= 0
          ? Math.floor(parsed)
          : 0;

      const balls = await matchRepository.getBallsSince(id, sinceSeq);
      res.status(200).json({ balls });
    }),

    getCommentarySince: asyncHandler(async (req, res) => {
      const { id } = req.params;
      const match = await matchRepository.getMatch(id);
      if (!match) {
        throw new AppError(`Match '${id}' not found.`, 404, "MATCH_NOT_FOUND");
      }
      const sinceParam = req.query.since;
      const parsed = Number(sinceParam);
      const sinceSeq =
        sinceParam !== undefined && Number.isFinite(parsed) && parsed >= 0
          ? Math.floor(parsed)
          : 0;
      const commentary = await commentaryService.listSince(id, sinceSeq);
      res.status(200).json({ commentary });
    }),

    simulate: asyncHandler(async (req, res) => {
      const { id } = req.params;
      const match = await matchRepository.getMatch(id);
      if (!match) {
        throw new AppError(`Match '${id}' not found.`, 404, "MATCH_NOT_FOUND");
      }

      const { action = "next_ball", outcome = null, intervalMs } = req.body || {};

      switch (action) {
        case "next_ball": {
          const result = await simulator.simulateNextBall(id, outcome);
          return res.status(200).json({
            action,
            ball: result.ballEvent,
            match: result.snapshot,
          });
        }
        case "next_over": {
          const result = await simulator.simulateCurrentOver(id);
          return res.status(200).json({
            action,
            ballsSimulated: result.ballsSimulated,
            balls: result.balls,
            match: result.snapshot,
          });
        }
        case "start": {
          await simulator.start(id);
          const snapshot = await simulator.getMatchSnapshot(id);
          return res.status(200).json({ action, match: snapshot });
        }
        case "pause": {
          await simulator.pause(id);
          const snapshot = await simulator.getMatchSnapshot(id);
          return res.status(200).json({ action, match: snapshot });
        }
        case "set_interval": {
          const updatedInterval = await simulator.setIntervalMs(id, intervalMs);
          const snapshot = await simulator.getMatchSnapshot(id);
          wsServer?.broadcastEvent(id, {
            type: "match_state",
            matchId: id,
            match: snapshot,
          });
          return res.status(200).json({
            action,
            intervalMs: updatedInterval,
            match: snapshot,
          });
        }
        case "reset": {
          const snapshot = await simulator.resetMatch(id);
          return res.status(200).json({ action, match: snapshot });
        }
        default:
          throw new AppError(
            `Unsupported simulation action '${action}'. Allowed: next_ball, next_over, start, pause, set_interval, reset.`,
            400,
            "VALIDATION_ERROR"
          );
      }
    }),
  };
}

module.exports = createMatchController;
