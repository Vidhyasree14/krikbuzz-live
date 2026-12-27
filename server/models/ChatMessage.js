const mongoose = require("mongoose");

const chatMessageSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    matchId: { type: String, required: true },
    userId: { type: String, required: true },
    userName: { type: String, required: true },
    userRole: { type: String, enum: ["fan", "admin"], default: "fan" },
    text: { type: String, required: true, maxlength: 300 },
    moderation: {
      provider: { type: String, default: "rule-based-fallback" },
      flagged: { type: Boolean, default: false },
    },
    timestamp: { type: Date, default: () => new Date() },
  },
  {
    versionKey: false,
    collection: "chat_messages",
  }
);

// Chronological chat retrieval per match
chatMessageSchema.index({ matchId: 1, timestamp: -1 });
// Fast rolling rate-limit queries per user across restarts
chatMessageSchema.index({ userId: 1, timestamp: -1 });

module.exports =
  mongoose.models.ChatMessage || mongoose.model("ChatMessage", chatMessageSchema);
