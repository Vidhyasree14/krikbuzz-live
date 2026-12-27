const { asyncHandler } = require("../middleware/errorHandler");

function createPredictionController(predictionService) {
  return {
    createPrediction: asyncHandler(async (req, res) => {
      const { id } = req.params;
      const { innings, over, bucket } = req.body || {};
      const result = await predictionService.submitPrediction({
        matchId: id,
        user: req.user,
        innings,
        over,
        bucket,
      });
      res.status(201).json(result);
    }),

    getLeaderboard: asyncHandler(async (req, res) => {
      const { id } = req.params;
      const currentUserId = req.user ? req.user.id : null;
      const leaderboard = await predictionService.getLeaderboard(id, currentUserId);
      res.status(200).json({ leaderboard });
    }),

    getMyPredictions: asyncHandler(async (req, res) => {
      const { id } = req.params;
      const data = await predictionService.getUserHistory(id, req.user.id);
      res.status(200).json(data);
    }),
  };
}

module.exports = createPredictionController;
