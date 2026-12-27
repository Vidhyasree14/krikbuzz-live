const AppError = require("../utils/AppError");
const { CHAT_RATE_LIMIT } = require("../utils/constants");

class ChatService {
  constructor(chatRepository, matchRepository, moderationService) {
    this.chatRepository = chatRepository;
    this.matchRepository = matchRepository;
    this.moderationService = moderationService;
  }

  async listMessages(matchId, limit = 60) {
    const match = await this.matchRepository.getMatch(matchId);
    if (!match) {
      throw new AppError(`Match '${matchId}' not found.`, 404, "MATCH_NOT_FOUND");
    }
    return this.chatRepository.list(matchId, limit);
  }

  async postMessage({ matchId, user, text }) {
    const match = await this.matchRepository.getMatch(matchId);
    if (!match) {
      throw new AppError(`Match '${matchId}' not found.`, 404, "MATCH_NOT_FOUND");
    }

    const cleaned = typeof text === "string" ? text.trim() : "";
    if (!cleaned) {
      throw new AppError("Chat message cannot be empty.", 400, "VALIDATION_ERROR");
    }
    if (cleaned.length > CHAT_RATE_LIMIT.MAX_LENGTH) {
      throw new AppError(
        `Chat message must be ${CHAT_RATE_LIMIT.MAX_LENGTH} characters or fewer.`,
        400,
        "VALIDATION_ERROR"
      );
    }

    // Enforce backend rolling rate limit from persisted MongoDB timestamps:
    // maximum 5 messages per user in 10 seconds (survives restarts).
    const nowMs = Date.now();
    const recentTimestamps = await this.chatRepository.getUserRecentTimestamps(
      user.id,
      nowMs,
      CHAT_RATE_LIMIT.WINDOW_MS
    );

    if (recentTimestamps.length >= CHAT_RATE_LIMIT.MAX_MESSAGES) {
      const oldestInWindow = recentTimestamps[0];
      const retryAfterMs = Math.max(
        500,
        CHAT_RATE_LIMIT.WINDOW_MS - (nowMs - oldestInWindow)
      );
      throw new AppError(
        `Rate limit exceeded: maximum ${CHAT_RATE_LIMIT.MAX_MESSAGES} messages per ${CHAT_RATE_LIMIT.WINDOW_MS / 1000} seconds. Try again in ${Math.ceil(retryAfterMs / 1000)}s.`,
        429,
        "RATE_LIMITED",
        { retryAfterMs, limit: CHAT_RATE_LIMIT.MAX_MESSAGES, windowMs: CHAT_RATE_LIMIT.WINDOW_MS }
      );
    }

    // Moderate BEFORE persisting or broadcasting the message.
    const moderationResult = await this.moderationService.checkMessage(cleaned);
    if (!moderationResult.allowed) {
      throw new AppError(
        moderationResult.reason || "Message rejected by moderation.",
        422,
        "MODERATION_REJECTED",
        {
          category: moderationResult.category,
          provider: moderationResult.provider,
        }
      );
    }

    const saved = await this.chatRepository.append({
      matchId,
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      text: cleaned,
      moderation: {
        provider: moderationResult.provider,
        flagged: false,
      },
    });

    return saved;
  }

  async resetMatch(matchId) {
    await this.chatRepository.resetMatch(matchId);
  }
}

module.exports = ChatService;
