const Commentary = require("../models/Commentary");

function stripCommentaryDoc(doc) {
  if (!doc) return null;
  const { _id, ...rest } = doc;
  return rest;
}

/**
 * MongoDB-backed AI commentary repository using Mongoose.
 * Uses unique `(matchId, seq)` so commentary entries are idempotent per delivery.
 */
class CommentaryRepository {
  async save(matchId, entry) {
    const payload = { ...entry, matchId };
    delete payload._id;

    const doc = await Commentary.findOneAndUpdate(
      { matchId, seq: Number(entry.seq) },
      { $set: payload },
      { upsert: true, returnDocument: "after", lean: true }
    );
    return stripCommentaryDoc(doc);
  }

  async getBySeq(matchId, seq) {
    const doc = await Commentary.findOne({ matchId, seq: Number(seq) }).lean();
    return stripCommentaryDoc(doc);
  }

  async listSince(matchId, sinceSeq = 0) {
    const safeSince = Number.isFinite(Number(sinceSeq))
      ? Math.max(0, Math.floor(Number(sinceSeq)))
      : 0;
    const docs = await Commentary.find({
      matchId,
      seq: { $gt: safeSince },
    })
      .sort({ seq: 1 })
      .lean();
    return docs.map(stripCommentaryDoc);
  }

  async listRecent(matchId, limit = 30) {
    const docs = await Commentary.find({ matchId })
      .sort({ seq: -1 })
      .limit(Math.max(1, limit))
      .lean();
    return docs.map(stripCommentaryDoc);
  }

  async resetMatch(matchId) {
    await Commentary.deleteMany({ matchId });
  }
}

module.exports = CommentaryRepository;
