const { asyncHandler } = require("../middleware/errorHandler");

function createAskController(askMatchService) {
  return {
    ask: asyncHandler(async (req, res) => {
      const { id } = req.params;
      const { question } = req.body || {};
      const result = await askMatchService.ask({
        matchId: id,
        question,
      });
      res.status(200).json(result);
    }),
  };
}

module.exports = createAskController;
