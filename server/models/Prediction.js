const mongoose = require("mongoose");

const predictionSchema = new mongoose.Schema(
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
    innings: { type: Number, required: true },
    over: { type: Number, required: true },
    bucket: {
      type: String,
      enum: ["0-5", "6-10", "11+"],
      required: true,
    },
    status: {
      type: String,
      enum: ["locked", "scored"],
      default: "locked",
    },
    actualRuns: { type: Number, default: null },
    actualBucket: { type: String, default: null },
    points: { type: Number, default: null },
    resultType: {
      type: String,
      enum: ["exact", "adjacent", "miss", null],
      default: null,
    },
    createdAt: { type: String, default: () => new Date().toISOString() },
    scoredAt: { type: String, default: null },
  },
  {
    versionKey: false,
    collection: "predictions",
  }
);

// Strictly enforce one prediction per user, match, innings, and over at DB level
predictionSchema.index(
  { matchId: 1, userId: 1, innings: 1, over: 1 },
  { unique: true }
);
predictionSchema.index({ matchId: 1, innings: 1, over: 1, status: 1 });
predictionSchema.index({ matchId: 1, userId: 1, innings: -1, over: -1 });

module.exports =
  mongoose.models.Prediction || mongoose.model("Prediction", predictionSchema);
