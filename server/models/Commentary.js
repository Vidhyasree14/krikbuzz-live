const mongoose = require("mongoose");

const commentarySchema = new mongoose.Schema(
  {
    type: { type: String, default: "commentary" },
    matchId: { type: String, required: true },
    seq: { type: Number, required: true },
    innings: { type: Number, required: true },
    over: { type: Number, required: true },
    ball: { type: Number, required: true },
    overs: { type: String, required: true },
    eventLabel: { type: String, required: true },
    text: { type: String, required: true },
    provider: { type: String, required: true },
    isFallback: { type: Boolean, default: true },
    errorNote: { type: String, default: null },
    timestamp: { type: String, default: () => new Date().toISOString() },
  },
  {
    versionKey: false,
    collection: "commentaries",
  }
);

commentarySchema.index({ matchId: 1, seq: 1 }, { unique: true });

module.exports =
  mongoose.models.Commentary || mongoose.model("Commentary", commentarySchema);
