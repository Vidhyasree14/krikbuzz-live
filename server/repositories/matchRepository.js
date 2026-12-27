const Match = require("../models/Match");
const Ball = require("../models/Ball");

function stripMatchDoc(doc) {
  if (!doc) return null;
  const { _id, createdAt, updatedAt, ...rest } = doc;
  return rest;
}

function stripBallDoc(doc) {
  if (!doc) return null;
  const { _id, ...rest } = doc;
  return rest;
}

/**
 * MongoDB-backed match and ball event repository using Mongoose.
 * Enforces unique `(matchId, seq)` and preserves monotonic sequence across restarts.
 */
class MatchRepository {
  async ensureMatch(matchState) {
    const doc = await Match.findOneAndUpdate(
      { id: matchState.id },
      { $setOnInsert: matchState },
      { upsert: true, returnDocument: "after", lean: true }
    );
    return stripMatchDoc(doc);
  }

  async saveMatch(match) {
    const payload = { ...match };
    delete payload._id;
    delete payload.createdAt;
    delete payload.updatedAt;

    const doc = await Match.findOneAndUpdate(
      { id: match.id },
      { $set: payload },
      { upsert: true, returnDocument: "after", lean: true }
    );
    return stripMatchDoc(doc);
  }

  async getMatch(matchId) {
    const doc = await Match.findOne({ id: matchId }).lean();
    return stripMatchDoc(doc);
  }

  async listMatches() {
    const docs = await Match.find().sort({ id: 1 }).lean();
    return docs.map(stripMatchDoc);
  }

  async appendBall(matchId, ballEvent) {
    const payload = { ...ballEvent, matchId };
    delete payload._id;

    try {
      const created = await Ball.create(payload);
      return stripBallDoc(created.toObject());
    } catch (err) {
      if (err && err.code === 11000) {
        throw new Error(
          `Duplicate ball sequence detected for match ${matchId}, seq ${ballEvent.seq}`
        );
      }
      throw err;
    }
  }

  async getBallsSince(matchId, sinceSeq = 0) {
    const safeSince = Number.isFinite(Number(sinceSeq))
      ? Math.max(0, Math.floor(Number(sinceSeq)))
      : 0;
    const docs = await Ball.find({
      matchId,
      seq: { $gt: safeSince },
    })
      .sort({ seq: 1 })
      .lean();
    return docs.map(stripBallDoc);
  }

  async getAllBalls(matchId) {
    const docs = await Ball.find({ matchId }).sort({ seq: 1 }).lean();
    return docs.map(stripBallDoc);
  }

  async getRecentBalls(matchId, limit = 12) {
    const docs = await Ball.find({ matchId })
      .sort({ seq: -1 })
      .limit(Math.max(1, limit))
      .lean();
    return docs.reverse().map(stripBallDoc);
  }

  async getLastBall(matchId) {
    const doc = await Ball.findOne({ matchId }).sort({ seq: -1 }).lean();
    return stripBallDoc(doc);
  }

  async getHighestSeq(matchId) {
    const doc = await Ball.findOne({ matchId }).sort({ seq: -1 }).select({ seq: 1 }).lean();
    return doc ? doc.seq : 0;
  }

  async resetBalls(matchId) {
    await Ball.deleteMany({ matchId });
  }

  async deleteMatchAndBalls(matchId) {
    await Promise.all([
      Match.deleteOne({ id: matchId }),
      Ball.deleteMany({ matchId }),
    ]);
  }
}

module.exports = MatchRepository;
