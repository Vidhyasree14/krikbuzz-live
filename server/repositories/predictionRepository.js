const crypto = require("crypto");
const Prediction = require("../models/Prediction");

function stripPredictionDoc(doc) {
  if (!doc) return null;
  const { _id, ...rest } = doc;
  return rest;
}

/**
 * MongoDB-backed prediction repository using Mongoose.
 * Uniqueness of `(matchId, userId, innings, over)` is enforced by a compound unique index.
 */
class PredictionRepository {
  async create({ matchId, userId, userName, innings, over, bucket }) {
    try {
      const doc = await Prediction.create({
        id: `pred-${crypto.randomUUID()}`,
        matchId,
        userId,
        userName,
        innings,
        over,
        bucket,
        status: "locked",
        actualRuns: null,
        actualBucket: null,
        points: null,
        resultType: null,
        createdAt: new Date().toISOString(),
        scoredAt: null,
      });
      return stripPredictionDoc(doc.toObject());
    } catch (err) {
      if (err && err.code === 11000) {
        return null;
      }
      throw err;
    }
  }

  async findByUserAndOver(matchId, userId, innings, over) {
    const doc = await Prediction.findOne({
      matchId,
      userId,
      innings,
      over,
    }).lean();
    return stripPredictionDoc(doc);
  }

  async listByOver(matchId, innings, over) {
    const docs = await Prediction.find({ matchId, innings, over }).lean();
    return docs.map(stripPredictionDoc);
  }

  async listByUser(matchId, userId) {
    const docs = await Prediction.find({ matchId, userId })
      .sort({ innings: -1, over: -1 })
      .lean();
    return docs.map(stripPredictionDoc);
  }

  async listAll(matchId) {
    const docs = await Prediction.find({ matchId }).lean();
    return docs.map(stripPredictionDoc);
  }

  async updateScore(
    matchId,
    predictionId,
    { actualRuns, actualBucket, points, resultType, scoredAt }
  ) {
    const doc = await Prediction.findOneAndUpdate(
      { matchId, id: predictionId },
      {
        $set: {
          status: "scored",
          actualRuns,
          actualBucket,
          points,
          resultType,
          scoredAt: scoredAt || new Date().toISOString(),
        },
      },
      { returnDocument: "after", lean: true }
    );
    return stripPredictionDoc(doc);
  }

  async resetMatch(matchId) {
    await Prediction.deleteMany({ matchId });
  }
}

module.exports = PredictionRepository;
