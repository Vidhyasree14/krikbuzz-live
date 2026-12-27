const mongoose = require("mongoose");

const extrasSchema = new mongoose.Schema(
  {
    total: { type: Number, default: 0 },
    wides: { type: Number, default: 0 },
    noBalls: { type: Number, default: 0 },
    byes: { type: Number, default: 0 },
    legByes: { type: Number, default: 0 },
  },
  { _id: false }
);

const ballSchema = new mongoose.Schema(
  {
    type: { type: String, default: "ball" },
    matchId: { type: String, required: true },
    seq: { type: Number, required: true },
    cycle: { type: Number, default: 1 },
    innings: { type: Number, required: true },
    over: { type: Number, required: true },
    ball: { type: Number, required: true },
    overs: { type: String, required: true },
    runs: { type: Number, required: true },
    wickets: { type: Number, required: true },
    extras: { type: extrasSchema, required: true },
    timestamp: { type: String, required: true },
    isLegal: { type: Boolean, required: true },
    extraType: { type: String, default: null },
    extraRuns: { type: Number, default: 0 },
    batRuns: { type: Number, default: 0 },
    totalRunsOnBall: { type: Number, default: 0 },
    eventLabel: { type: String, required: true },
    isWicket: { type: Boolean, default: false },
    wicketType: { type: String, default: null },
    dismissedBatter: { type: String, default: null },
    outcomeKind: { type: String, required: true },
    batter: { type: String, required: true },
    nonStriker: { type: String, default: null },
    bowler: { type: String, required: true },
    battingTeam: { type: String, required: true },
    battingTeamShort: { type: String, required: true },
    bowlingTeam: { type: String, required: true },
    bowlingTeamShort: { type: String, required: true },
    currentRunRate: { type: Number, default: 0 },
    target: { type: Number, default: null },
    requiredRuns: { type: Number, default: null },
    requiredRunRate: { type: Number, default: null },
    ballsRemaining: { type: Number, default: 0 },
    overCompleted: { type: Boolean, default: false },
    overRuns: { type: Number, default: 0 },
    inningsStatus: { type: String, default: "in_progress" },
    matchStatus: { type: String, default: "live" },
    statusText: { type: String, default: "" },
  },
  {
    versionKey: false,
    collection: "balls",
  }
);

// Unique sequence number per match — prevents duplicates and powers fast replay (`seq > since`)
ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });
// Chronological retrieval index
ballSchema.index({ matchId: 1, timestamp: -1 });

module.exports = mongoose.models.Ball || mongoose.model("Ball", ballSchema);
