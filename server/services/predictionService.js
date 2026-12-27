const AppError = require("../utils/AppError");
const { PREDICTION_BUCKETS, PREDICTION_POINTS } = require("../utils/constants");
const { isPredictionOverLocked, getOpenPredictionWindow } = require("./cricketEngine");

function getBucketForRuns(runs) {
  const value = Number(runs) || 0;
  if (value <= 5) return "0-5";
  if (value <= 10) return "6-10";
  return "11+";
}

function normalizeBucket(raw) {
  if (typeof raw !== "string") return "";
  return raw.trim().replace(/[–—]/g, "-");
}

function calculatePredictionScore(predictedBucket, actualRuns) {
  const actualBucket = getBucketForRuns(actualRuns);
  const predictedIdx = PREDICTION_BUCKETS.indexOf(predictedBucket);
  const actualIdx = PREDICTION_BUCKETS.indexOf(actualBucket);

  if (predictedIdx === -1 || actualIdx === -1) {
    return { actualBucket, points: PREDICTION_POINTS.MISS, resultType: "miss" };
  }

  const distance = Math.abs(predictedIdx - actualIdx);
  if (distance === 0) {
    return { actualBucket, points: PREDICTION_POINTS.EXACT, resultType: "exact" };
  }
  if (distance === 1) {
    return { actualBucket, points: PREDICTION_POINTS.ADJACENT, resultType: "adjacent" };
  }
  return { actualBucket, points: PREDICTION_POINTS.MISS, resultType: "miss" };
}

class PredictionService {
  constructor(predictionRepository, matchRepository) {
    this.predictionRepository = predictionRepository;
    this.matchRepository = matchRepository;
  }

  async submitPrediction({ matchId, user, innings, over, bucket }) {
    const match = await this.matchRepository.getMatch(matchId);
    if (!match) {
      throw new AppError(`Match '${matchId}' not found.`, 404, "MATCH_NOT_FOUND");
    }

    const parsedInnings = Number(innings);
    const parsedOver = Number(over);
    const normalizedBucket = normalizeBucket(bucket);

    if (!Number.isInteger(parsedInnings) || parsedInnings < 1 || parsedInnings > 2) {
      throw new AppError("Innings must be 1 or 2.", 400, "VALIDATION_ERROR");
    }
    if (
      !Number.isInteger(parsedOver) ||
      parsedOver < 1 ||
      parsedOver > match.oversPerInnings
    ) {
      throw new AppError(
        `Over must be an integer between 1 and ${match.oversPerInnings}.`,
        400,
        "VALIDATION_ERROR"
      );
    }
    if (!PREDICTION_BUCKETS.includes(normalizedBucket)) {
      throw new AppError(
        `Invalid bucket. Allowed values: ${PREDICTION_BUCKETS.join(", ")}.`,
        400,
        "VALIDATION_ERROR"
      );
    }

    if (isPredictionOverLocked(match, parsedInnings, parsedOver)) {
      throw new AppError(
        `Predictions for Innings ${parsedInnings}, Over ${parsedOver} are locked because the over has already started.`,
        409,
        "PREDICTION_LOCKED"
      );
    }

    const existing = await this.predictionRepository.findByUserAndOver(
      matchId,
      user.id,
      parsedInnings,
      parsedOver
    );
    if (existing) {
      throw new AppError(
        `You already locked a prediction (${existing.bucket}) for Innings ${parsedInnings}, Over ${parsedOver}. Predictions cannot be changed.`,
        409,
        "DUPLICATE_PREDICTION"
      );
    }

    const prediction = await this.predictionRepository.create({
      matchId,
      userId: user.id,
      userName: user.name,
      innings: parsedInnings,
      over: parsedOver,
      bucket: normalizedBucket,
    });

    if (!prediction) {
      throw new AppError(
        `You already locked a prediction for Innings ${parsedInnings}, Over ${parsedOver}. Predictions cannot be changed.`,
        409,
        "DUPLICATE_PREDICTION"
      );
    }

    return {
      prediction,
      openWindow: getOpenPredictionWindow(match),
    };
  }

  async scoreCompletedOver({ matchId, innings, over, runs }) {
    const allForOver = await this.predictionRepository.listByOver(matchId, innings, over);
    const pending = allForOver.filter((p) => p.status !== "scored");

    const actualBucket = getBucketForRuns(runs);
    const scored = [];
    const scoredAt = new Date().toISOString();

    for (const prediction of pending) {
      const outcome = calculatePredictionScore(prediction.bucket, runs);
      const updated = await this.predictionRepository.updateScore(matchId, prediction.id, {
        actualRuns: runs,
        actualBucket: outcome.actualBucket,
        points: outcome.points,
        resultType: outcome.resultType,
        scoredAt,
      });
      if (updated) scored.push(updated);
    }

    const leaderboard = await this.getLeaderboard(matchId);

    return {
      innings,
      over,
      actualRuns: runs,
      actualBucket,
      scoredCount: scored.length,
      scoredPredictions: scored,
      leaderboard,
    };
  }

  async getLeaderboard(matchId, currentUserId = null) {
    const match = await this.matchRepository.getMatch(matchId);
    if (!match) {
      throw new AppError(`Match '${matchId}' not found.`, 404, "MATCH_NOT_FOUND");
    }

    const allPredictions = await this.predictionRepository.listAll(matchId);
    const totals = new Map();

    for (const p of allPredictions) {
      if (!totals.has(p.userId)) {
        totals.set(p.userId, {
          userId: p.userId,
          userName: p.userName,
          totalPoints: 0,
          predictionsMade: 0,
          scoredCount: 0,
          exactHits: 0,
          adjacentHits: 0,
          misses: 0,
        });
      }
      const entry = totals.get(p.userId);
      entry.predictionsMade += 1;
      if (p.status === "scored") {
        entry.scoredCount += 1;
        entry.totalPoints += p.points || 0;
        if (p.resultType === "exact") entry.exactHits += 1;
        else if (p.resultType === "adjacent") entry.adjacentHits += 1;
        else entry.misses += 1;
      }
    }

    return Array.from(totals.values())
      .sort((a, b) => {
        if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
        if (b.exactHits !== a.exactHits) return b.exactHits - a.exactHits;
        if (b.adjacentHits !== a.adjacentHits) return b.adjacentHits - a.adjacentHits;
        return a.userName.localeCompare(b.userName);
      })
      .map((entry, idx) => ({
        rank: idx + 1,
        ...entry,
        isCurrentUser: currentUserId ? entry.userId === currentUserId : false,
      }));
  }

  async getUserHistory(matchId, userId) {
    const match = await this.matchRepository.getMatch(matchId);
    if (!match) {
      throw new AppError(`Match '${matchId}' not found.`, 404, "MATCH_NOT_FOUND");
    }
    const [history, leaderboard] = await Promise.all([
      this.predictionRepository.listByUser(matchId, userId),
      this.getLeaderboard(matchId, userId),
    ]);
    const myRank = leaderboard.find((e) => e.userId === userId) || null;
    return {
      history,
      summary: myRank || {
        rank: null,
        totalPoints: 0,
        predictionsMade: history.length,
        scoredCount: 0,
        exactHits: 0,
        adjacentHits: 0,
        misses: 0,
      },
      openWindow: getOpenPredictionWindow(match),
    };
  }

  async resetMatch(matchId) {
    await this.predictionRepository.resetMatch(matchId);
  }
}

module.exports = {
  PredictionService,
  getBucketForRuns,
  calculatePredictionScore,
};
