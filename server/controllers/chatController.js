const { asyncHandler } = require("../middleware/errorHandler");

function createChatController(chatService, wsServer) {
  return {
    listMessages: asyncHandler(async (req, res) => {
      const { id } = req.params;
      const messages = await chatService.listMessages(id);
      res.status(200).json({ messages });
    }),

    postMessage: asyncHandler(async (req, res) => {
      const { id } = req.params;
      const { text } = req.body || {};
      const message = await chatService.postMessage({
        matchId: id,
        user: req.user,
        text,
      });

      // Broadcast only accepted, moderated, persisted messages.
      wsServer?.broadcastEvent(id, {
        type: "chat",
        matchId: id,
        message,
      });

      res.status(201).json({ message });
    }),
  };
}

module.exports = createChatController;
