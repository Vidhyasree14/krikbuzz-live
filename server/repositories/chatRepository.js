const crypto = require("crypto");
const ChatMessage = require("../models/ChatMessage");

function toPlainChat(doc) {
  if (!doc) return null;
  return {
    id: doc.id,
    matchId: doc.matchId,
    userId: doc.userId,
    userName: doc.userName,
    userRole: doc.userRole,
    text: doc.text,
    moderation: doc.moderation || { provider: "rule-based-fallback", flagged: false },
    timestamp:
      doc.timestamp instanceof Date
        ? doc.timestamp.toISOString()
        : String(doc.timestamp || new Date().toISOString()),
  };
}

/**
 * MongoDB-backed chat repository using Mongoose.
 * Enforces rolling rate limits using indexed timestamp queries in MongoDB.
 */
class ChatRepository {
  async append({ matchId, userId, userName, userRole, text, moderation }) {
    const doc = await ChatMessage.create({
      id: `msg-${crypto.randomUUID()}`,
      matchId,
      userId,
      userName,
      userRole,
      text,
      moderation,
      timestamp: new Date(),
    });
    return toPlainChat(doc.toObject());
  }

  async list(matchId, limit = 60) {
    const docs = await ChatMessage.find({ matchId })
      .sort({ timestamp: -1 })
      .limit(Math.max(1, limit))
      .lean();
    return docs.reverse().map(toPlainChat);
  }

  async getUserRecentTimestamps(userId, nowMs, windowMs) {
    const cutoff = new Date(nowMs - windowMs);
    const docs = await ChatMessage.find({
      userId: String(userId),
      timestamp: { $gt: cutoff },
    })
      .sort({ timestamp: 1 })
      .select({ timestamp: 1 })
      .lean();

    return docs.map((d) => new Date(d.timestamp).getTime());
  }

  async resetMatch(matchId) {
    await ChatMessage.deleteMany({ matchId });
  }
}

module.exports = ChatRepository;
