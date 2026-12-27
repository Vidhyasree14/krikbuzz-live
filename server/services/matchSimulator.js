const {
  createMatchState,
  applyDelivery,
  serializeMatchSnapshot,
} = require("./cricketEngine");
const { DEMO_MATCH_ID, DEMO_MATCH_TEAMS } = require("../utils/constants");
const env = require("../config/env");

const WICKET_TYPES = ["caught", "bowled", "lbw", "run_out"];

function pickRandomOutcome() {
  const roll = Math.random() * 100;
  if (roll < 26) return { kind: "dot" };
  if (roll < 56) return { kind: "single" };
  if (roll < 68) return { kind: "double" };
  if (roll < 71) return { kind: "triple" };
  if (roll < 81) return { kind: "four" };
  if (roll < 86) return { kind: "six" };
  if (roll < 91) {
    const wicketType = WICKET_TYPES[Math.floor(Math.random() * WICKET_TYPES.length)];
    return { kind: "wicket", wicketType };
  }
  if (roll < 94.5) return { kind: "wide", extraRuns: 0 };
  if (roll < 97) {
    const batRuns = Math.random() < 0.35 ? 4 : Math.random() < 0.65 ? 1 : 0;
    return { kind: "no_ball", batRuns };
  }
  if (roll < 98.5) return { kind: "bye", extraRuns: Math.random() < 0.3 ? 2 : 1 };
  return { kind: "leg_bye", extraRuns: Math.random() < 0.3 ? 2 : 1 };
}

class MatchSimulator {
  constructor(matchRepository, options = {}) {
    this.matchRepository = matchRepository;
    this.intervalMs = options.intervalMs || env.simIntervalMs;
    this.oversPerInnings = options.oversPerInnings || env.oversPerInnings;
    this.timers = new Map();
    this.inFlightTicks = new Set();
    this.matchLocks = new Map(); // Per-match promise queue to prevent duplicate balls
    this.callbacks = {
      onBall: options.onBall || (async () => {}),
      onOverComplete: options.onOverComplete || (async () => {}),
      onMatchReset: options.onMatchReset || (async () => {}),
      onStateChange: options.onStateChange || (() => {}),
    };
    this.resetCountdownTicks = new Map();
  }

  setCallbacks(callbacks) {
    this.callbacks = { ...this.callbacks, ...callbacks };
  }

  /**
   * Serializes state mutations per match so concurrent ticks or admin calls
   * cannot generate duplicate sequence numbers.
   */
  _withMatchLock(matchId, task) {
    const prev = this.matchLocks.get(matchId) || Promise.resolve();
    const next = prev.then(task, task);
    const tracked = next.finally(() => {
      if (this.matchLocks.get(matchId) === tracked) {
        this.matchLocks.delete(matchId);
      }
    });
    this.matchLocks.set(matchId, tracked);
    return next;
  }

  async initDemoMatch({ autoStart = true } = {}) {
    const seedState = createMatchState({
      id: DEMO_MATCH_ID,
      homeTeam: DEMO_MATCH_TEAMS.home,
      awayTeam: DEMO_MATCH_TEAMS.away,
      oversPerInnings: this.oversPerInnings,
      cycle: 1,
      initialSeq: 0,
    });

    // Idempotent upsert: never creates duplicate demo matches on restart or race.
    const match = await this.matchRepository.ensureMatch(seedState);

    // Guard against crash between Ball insert and Match seqCounter save.
    const highestBallSeq = await this.matchRepository.getHighestSeq(DEMO_MATCH_ID);
    if (highestBallSeq > (match.seqCounter || 0)) {
      match.seqCounter = highestBallSeq;
      await this.matchRepository.saveMatch(match);
    }

    if (autoStart) {
      await this.start(DEMO_MATCH_ID);
    }
    return match;
  }

  isRunning(matchId) {
    return this.timers.has(matchId);
  }

  async start(matchId = DEMO_MATCH_ID) {
    if (this.timers.has(matchId)) return;
    const match = await this.matchRepository.getMatch(matchId);
    if (!match) return;

    const timer = setInterval(() => {
      if (this.inFlightTicks.has(matchId)) return;
      this.inFlightTicks.add(matchId);
      this._tick(matchId)
        .catch((err) => {
          console.error(`[MatchSimulator] Tick error for ${matchId}:`, err.message);
        })
        .finally(() => {
          this.inFlightTicks.delete(matchId);
        });
    }, this.intervalMs);

    if (typeof timer.unref === "function") {
      timer.unref();
    }

    this.timers.set(matchId, timer);
    this.callbacks.onStateChange(
      serializeMatchSnapshot(match, {
        isSimulating: true,
        intervalMs: this.intervalMs,
      })
    );
  }

  async pause(matchId = DEMO_MATCH_ID) {
    const timer = this.timers.get(matchId);
    if (timer) {
      clearInterval(timer);
      this.timers.delete(matchId);
    }
    const match = await this.matchRepository.getMatch(matchId);
    if (match) {
      this.callbacks.onStateChange(
        serializeMatchSnapshot(match, {
          isSimulating: false,
          intervalMs: this.intervalMs,
        })
      );
    }
  }

  stopAll() {
    for (const timer of this.timers.values()) {
      clearInterval(timer);
    }
    this.timers.clear();
  }

  async setIntervalMs(matchId, newIntervalMs) {
    const clamped = Math.min(10000, Math.max(1000, Number(newIntervalMs) || 3000));
    this.intervalMs = clamped;
    const wasRunning = this.isRunning(matchId);
    if (wasRunning) {
      await this.pause(matchId);
      await this.start(matchId);
    }
    return this.intervalMs;
  }

  async _tick(matchId) {
    const match = await this.matchRepository.getMatch(matchId);
    if (!match) return;

    // Brief pause between innings or after match completes before starting next demo cycle
    if (match.status === "innings_break" || match.status === "completed") {
      const remaining = this.resetCountdownTicks.get(matchId) ?? 2;
      if (remaining > 0) {
        this.resetCountdownTicks.set(matchId, remaining - 1);
        return;
      }
      this.resetCountdownTicks.delete(matchId);

      if (match.status === "completed") {
        await this.resetMatch(matchId);
        return;
      }
    }

    await this.simulateNextBall(matchId);
  }

  simulateNextBall(matchId = DEMO_MATCH_ID, forcedOutcome = null) {
    return this._withMatchLock(matchId, () =>
      this._simulateNextBallUnlocked(matchId, forcedOutcome)
    );
  }

  async _simulateNextBallUnlocked(matchId, forcedOutcome = null) {
    let match = await this.matchRepository.getMatch(matchId);
    if (!match) {
      throw new Error(`Match not found: ${matchId}`);
    }

    // If admin triggers next ball on a completed match, restart cycle cleanly.
    if (match.status === "completed") {
      await this._resetMatchUnlocked(matchId);
      match = await this.matchRepository.getMatch(matchId);
    }

    // Keep seq strictly monotonic even if another process wrote to the balls collection.
    const highestBallSeq = await this.matchRepository.getHighestSeq(matchId);
    if (highestBallSeq > (match.seqCounter || 0)) {
      match.seqCounter = highestBallSeq;
    }

    const outcome = forcedOutcome
      ? this._normalizeOutcome(forcedOutcome)
      : pickRandomOutcome();

    const result = applyDelivery(match, outcome, new Date().toISOString());

    // Persist ball event FIRST, then updated match snapshot, BEFORE broadcasting over WS.
    const persistedBall = await this.matchRepository.appendBall(matchId, result.ballEvent);
    const persistedMatch = await this.matchRepository.saveMatch(match);

    const snapshot = serializeMatchSnapshot(persistedMatch, {
      isSimulating: this.isRunning(matchId),
      intervalMs: this.intervalMs,
    });

    await this.callbacks.onBall(persistedBall, snapshot);

    if (result.overCompleted) {
      await this.callbacks.onOverComplete({
        matchId,
        innings: persistedBall.innings,
        over: result.completedOverNumber,
        runs: result.completedOverRuns,
        ballEvent: persistedBall,
        snapshot,
      });
    }

    if (result.inningsCompleted || result.matchCompleted) {
      this.resetCountdownTicks.set(matchId, 2);
    }

    return { ...result, ballEvent: persistedBall, snapshot };
  }

  async simulateCurrentOver(matchId = DEMO_MATCH_ID) {
    const results = [];
    let guard = 0;
    while (guard < 16) {
      guard += 1;
      const res = await this.simulateNextBall(matchId);
      results.push(res.ballEvent);
      if (res.overCompleted || res.inningsCompleted || res.matchCompleted) {
        break;
      }
    }
    const snapshot = await this.getMatchSnapshot(matchId);
    return {
      ballsSimulated: results.length,
      balls: results,
      snapshot,
    };
  }

  resetMatch(matchId = DEMO_MATCH_ID) {
    return this._withMatchLock(matchId, () => this._resetMatchUnlocked(matchId));
  }

  async _resetMatchUnlocked(matchId) {
    const prev = await this.matchRepository.getMatch(matchId);
    const highestBallSeq = await this.matchRepository.getHighestSeq(matchId);

    // Preserve monotonic sequence counter across demo cycles AND server restarts.
    const nextCycle = prev ? prev.cycle + 1 : 1;
    const preservedSeq = Math.max(prev?.seqCounter || 0, highestBallSeq);

    const fresh = createMatchState({
      id: matchId,
      homeTeam: DEMO_MATCH_TEAMS.home,
      awayTeam: DEMO_MATCH_TEAMS.away,
      oversPerInnings: this.oversPerInnings,
      cycle: nextCycle,
      initialSeq: preservedSeq,
    });

    await this.matchRepository.saveMatch(fresh);
    await this.matchRepository.resetBalls(matchId);
    this.resetCountdownTicks.delete(matchId);

    const snapshot = serializeMatchSnapshot(fresh, {
      isSimulating: this.isRunning(matchId),
      intervalMs: this.intervalMs,
    });
    await this.callbacks.onMatchReset(snapshot);
    return snapshot;
  }

  _normalizeOutcome(input) {
    if (typeof input === "string") {
      if (input === "wicket") {
        return { kind: "wicket", wicketType: "caught" };
      }
      if (input === "wide") return { kind: "wide", extraRuns: 0 };
      if (input === "no_ball") return { kind: "no_ball", batRuns: 0 };
      if (input === "bye") return { kind: "bye", extraRuns: 1 };
      if (input === "leg_bye") return { kind: "leg_bye", extraRuns: 1 };
      return { kind: input };
    }
    return input;
  }

  async getMatchSnapshot(matchId = DEMO_MATCH_ID) {
    const match = await this.matchRepository.getMatch(matchId);
    if (!match) return null;
    return serializeMatchSnapshot(match, {
      isSimulating: this.isRunning(matchId),
      intervalMs: this.intervalMs,
    });
  }

  async listMatchSnapshots() {
    const matches = await this.matchRepository.listMatches();
    return matches.map((match) =>
      serializeMatchSnapshot(match, {
        isSimulating: this.isRunning(match.id),
        intervalMs: this.intervalMs,
      })
    );
  }
}

module.exports = {
  MatchSimulator,
  pickRandomOutcome,
};
