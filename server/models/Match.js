const mongoose = require("mongoose");

const matchSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    title: { type: String, required: true },
    format: { type: String, required: true },
    venue: { type: String, required: true },
    cycle: { type: Number, required: true, default: 1 },
    oversPerInnings: { type: Number, required: true, default: 10 },
    teams: { type: mongoose.Schema.Types.Mixed, required: true },
    status: {
      type: String,
      enum: ["live", "innings_break", "completed"],
      default: "live",
      required: true,
      index: true,
    },
    statusText: { type: String, default: "" },
    result: { type: String, default: null },
    currentInningsNumber: { type: Number, required: true, default: 1 },
    target: { type: Number, default: null },
    innings: { type: [mongoose.Schema.Types.Mixed], default: [] },
    // Persisted monotonic sequence counter so restarts continue seamlessly
    seqCounter: { type: Number, required: true, default: 0 },
    lastBall: { type: mongoose.Schema.Types.Mixed, default: null },
    lastUpdatedAt: { type: String, default: () => new Date().toISOString() },
  },
  {
    versionKey: false,
    minimize: false,
    timestamps: true,
    collection: "matches",
  }
);

module.exports = mongoose.models.Match || mongoose.model("Match", matchSchema);
