/**
 * Pure cricket scoring engine.
 * Handles legal-ball accounting, extras, strike rotation, wickets,
 * over totals, run rates, innings transitions, and scorecard projections.
 */

function formatOvers(legalBalls) {
  const safeBalls = Math.max(0, Number(legalBalls) || 0);
  return `${Math.floor(safeBalls / 6)}.${safeBalls % 6}`;
}

function calculateRunRate(runs, legalBalls) {
  if (!legalBalls || legalBalls <= 0) return 0;
  return Number(((runs / legalBalls) * 6).toFixed(2));
}

function calculateStrikeRate(runs, ballsFaced) {
  if (!ballsFaced || ballsFaced <= 0) return 0;
  return Number(((runs / ballsFaced) * 100).toFixed(2));
}

function createExtras() {
  return {
    total: 0,
    wides: 0,
    noBalls: 0,
    byes: 0,
    legByes: 0,
  };
}

function createBatterLine(player) {
  return {
    id: player.id,
    name: player.name,
    role: player.role,
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
    out: false,
    dismissal: "not out",
  };
}

function createBowlerLine(player) {
  return {
    id: player.id,
    name: player.name,
    role: player.role,
    legalBalls: 0,
    runsConceded: 0,
    wickets: 0,
    wides: 0,
    noBalls: 0,
    dots: 0,
  };
}

function createInningsState(inningsNumber, battingTeam, bowlingTeam, maxOvers) {
  const battingOrder = battingTeam.players.map(createBatterLine);
  const bowlers = bowlingTeam.players.slice(6).map(createBowlerLine); // 5 specialist/all-round bowlers

  return {
    number: inningsNumber,
    battingTeamId: battingTeam.id,
    battingTeamName: battingTeam.name,
    battingTeamShort: battingTeam.shortName,
    bowlingTeamId: bowlingTeam.id,
    bowlingTeamName: bowlingTeam.name,
    bowlingTeamShort: bowlingTeam.shortName,
    maxOvers,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    extras: createExtras(),
    battingCard: battingOrder,
    bowlingCard: bowlers,
    strikerIdx: 0,
    nonStrikerIdx: 1,
    nextBatterIdx: 2,
    currentBowlerIdx: 0,
    fallOfWickets: [],
    overRuns: {}, // { [overNumber]: totalRunsInOver }
    overEvents: {}, // { [overNumber]: eventLabel[] }
    status: "in_progress", // "in_progress" | "completed"
    completedReason: null,
  };
}

function createMatchState({ id, homeTeam, awayTeam, oversPerInnings = 10, cycle = 1, initialSeq = 0 }) {
  const innings1 = createInningsState(1, homeTeam, awayTeam, oversPerInnings);

  return {
    id,
    title: `${homeTeam.name} vs ${awayTeam.name}`,
    format: `T${oversPerInnings} Live Demo`,
    venue: "Krikbuzz Arena, Mumbai",
    cycle,
    oversPerInnings,
    teams: {
      home: homeTeam,
      away: awayTeam,
    },
    status: "live", // "live" | "innings_break" | "completed"
    statusText: `${homeTeam.shortName} won the toss and elected to bat first`,
    result: null,
    currentInningsNumber: 1,
    target: null,
    innings: [innings1],
    seqCounter: initialSeq,
    lastBall: null,
    lastUpdatedAt: new Date().toISOString(),
  };
}

function getCurrentInnings(match) {
  return match.innings[match.currentInningsNumber - 1];
}

function startSecondInnings(match) {
  const innings1 = match.innings[0];
  match.target = innings1.runs + 1;
  const innings2 = createInningsState(2, match.teams.away, match.teams.home, match.oversPerInnings);
  match.innings.push(innings2);
  match.currentInningsNumber = 2;
  match.status = "live";
  match.statusText = `${match.teams.away.shortName} need ${match.target} runs in ${match.oversPerInnings} overs`;
  return innings2;
}

/**
 * Apply a single delivery outcome to `match` (mutates match in place) and returns:
 *   { ballEvent, overCompleted, completedOverNumber, completedOverRuns, inningsCompleted, matchCompleted }
 *
 * `outcome` shape:
 *   {
 *     kind: "dot" | "single" | "double" | "triple" | "four" | "six" | "wicket" | "wide" | "no_ball" | "bye" | "leg_bye",
 *     batRuns?: number,
 *     extraRuns?: number,
 *     wicketType?: string,
 *   }
 */
function applyDelivery(match, outcome, timestamp = new Date().toISOString()) {
  if (match.status === "completed") {
    throw new Error("Cannot apply delivery to a completed match.");
  }

  if (match.status === "innings_break") {
    startSecondInnings(match);
  }

  const innings = getCurrentInnings(match);
  const maxLegalBalls = innings.maxOvers * 6;
  const currentOverNumber = Math.floor(innings.legalBalls / 6) + 1; // 1-indexed
  const bowler = innings.bowlingCard[innings.currentBowlerIdx];
  const striker = innings.battingCard[innings.strikerIdx];
  const nonStriker = innings.battingCard[innings.nonStrikerIdx];

  let isLegal = true;
  let extraType = null;
  let extraRunsAdded = 0;
  let batRuns = 0;
  let totalRunsOnBall = 0;
  let isWicket = false;
  let wicketType = null;
  let dismissedBatterName = null;
  let eventLabel = "0";
  let shouldSwapStrike = false;
  let batterFacedBall = true;
  let chargeRunsToBowler = 0;

  switch (outcome.kind) {
    case "dot":
      batRuns = 0;
      eventLabel = "0";
      bowler.dots += 1;
      break;
    case "single":
      batRuns = 1;
      totalRunsOnBall = 1;
      chargeRunsToBowler = 1;
      shouldSwapStrike = true;
      eventLabel = "1";
      break;
    case "double":
      batRuns = 2;
      totalRunsOnBall = 2;
      chargeRunsToBowler = 2;
      eventLabel = "2";
      break;
    case "triple":
      batRuns = 3;
      totalRunsOnBall = 3;
      chargeRunsToBowler = 3;
      shouldSwapStrike = true;
      eventLabel = "3";
      break;
    case "four":
      batRuns = 4;
      totalRunsOnBall = 4;
      chargeRunsToBowler = 4;
      striker.fours += 1;
      eventLabel = "4";
      break;
    case "six":
      batRuns = 6;
      totalRunsOnBall = 6;
      chargeRunsToBowler = 6;
      striker.sixes += 1;
      eventLabel = "6";
      break;
    case "wide":
      isLegal = false;
      batterFacedBall = false;
      extraType = "wide";
      extraRunsAdded = 1 + (outcome.extraRuns || 0);
      totalRunsOnBall = extraRunsAdded;
      chargeRunsToBowler = extraRunsAdded;
      innings.extras.wides += extraRunsAdded;
      innings.extras.total += extraRunsAdded;
      bowler.wides += extraRunsAdded;
      if ((outcome.extraRuns || 0) % 2 === 1) shouldSwapStrike = true;
      eventLabel = extraRunsAdded > 1 ? `${extraRunsAdded}wd` : "WD";
      break;
    case "no_ball":
      isLegal = false;
      batterFacedBall = true;
      extraType = "no_ball";
      batRuns = outcome.batRuns || 0;
      extraRunsAdded = 1;
      totalRunsOnBall = extraRunsAdded + batRuns;
      chargeRunsToBowler = totalRunsOnBall;
      innings.extras.noBalls += extraRunsAdded;
      innings.extras.total += extraRunsAdded;
      bowler.noBalls += 1;
      if (batRuns === 4) striker.fours += 1;
      if (batRuns === 6) striker.sixes += 1;
      if (batRuns % 2 === 1) shouldSwapStrike = true;
      eventLabel = batRuns > 0 ? `NB+${batRuns}` : "NB";
      break;
    case "bye":
      extraType = "bye";
      extraRunsAdded = outcome.extraRuns || 1;
      totalRunsOnBall = extraRunsAdded;
      innings.extras.byes += extraRunsAdded;
      innings.extras.total += extraRunsAdded;
      if (extraRunsAdded % 2 === 1) shouldSwapStrike = true;
      eventLabel = `${extraRunsAdded}b`;
      break;
    case "leg_bye":
      extraType = "leg_bye";
      extraRunsAdded = outcome.extraRuns || 1;
      totalRunsOnBall = extraRunsAdded;
      innings.extras.legByes += extraRunsAdded;
      innings.extras.total += extraRunsAdded;
      if (extraRunsAdded % 2 === 1) shouldSwapStrike = true;
      eventLabel = `${extraRunsAdded}lb`;
      break;
    case "wicket":
      isWicket = true;
      wicketType = outcome.wicketType || "caught";
      dismissedBatterName = striker.name;
      eventLabel = "W";
      bowler.wickets += 1;
      bowler.dots += 1;
      break;
    default:
      throw new Error(`Unsupported delivery outcome kind: ${outcome.kind}`);
  }

  // Update team and batter/bowler figures
  innings.runs += totalRunsOnBall;
  if (batterFacedBall) {
    striker.balls += 1;
  }
  striker.runs += batRuns;
  bowler.runsConceded += chargeRunsToBowler;

  if (isLegal) {
    innings.legalBalls += 1;
    bowler.legalBalls += 1;
  }

  // Track per-over run totals (includes extras for prediction bucket scoring)
  innings.overRuns[currentOverNumber] =
    (innings.overRuns[currentOverNumber] || 0) + totalRunsOnBall;
  if (!innings.overEvents[currentOverNumber]) {
    innings.overEvents[currentOverNumber] = [];
  }
  innings.overEvents[currentOverNumber].push(eventLabel);

  const legalBallsInOver = isLegal
    ? ((innings.legalBalls - 1) % 6) + 1
    : innings.legalBalls % 6;

  // Handle wicket record and next batter
  if (isWicket) {
    innings.wickets += 1;
    const dismissalText =
      wicketType === "bowled"
        ? `b ${bowler.name}`
        : wicketType === "lbw"
          ? `lbw b ${bowler.name}`
          : wicketType === "run_out"
            ? `run out (${bowler.name})`
            : `c & b ${bowler.name}`;

    striker.out = true;
    striker.dismissal = dismissalText;
    innings.fallOfWickets.push({
      wicketNumber: innings.wickets,
      score: innings.runs,
      overs: formatOvers(innings.legalBalls),
      batterName: striker.name,
      dismissal: dismissalText,
      bowlerName: bowler.name,
    });

    if (innings.wickets < 10 && innings.nextBatterIdx < innings.battingCard.length) {
      innings.strikerIdx = innings.nextBatterIdx;
      innings.nextBatterIdx += 1;
    }
  }

  // Check innings/match end conditions
  let inningsCompleted = false;
  let matchCompleted = false;
  const targetChased = innings.number === 2 && match.target !== null && innings.runs >= match.target;
  const allOut = innings.wickets >= 10;
  const oversFinished = innings.legalBalls >= maxLegalBalls;
  const overCompletedByBalls = isLegal && legalBallsInOver === 6;

  if (targetChased) {
    innings.status = "completed";
    innings.completedReason = "target_chased";
    inningsCompleted = true;
    matchCompleted = true;
    match.status = "completed";
    const wicketsRemaining = 10 - innings.wickets;
    match.result = `${innings.battingTeamName} won by ${wicketsRemaining} wicket${wicketsRemaining === 1 ? "" : "s"}`;
    match.statusText = match.result;
  } else if (allOut || oversFinished) {
    innings.status = "completed";
    innings.completedReason = allOut ? "all_out" : "overs_completed";
    inningsCompleted = true;

    if (innings.number === 1) {
      match.status = "innings_break";
      match.target = innings.runs + 1;
      match.statusText = `Innings break: ${match.teams.away.name} need ${match.target} runs to win`;
    } else {
      matchCompleted = true;
      match.status = "completed";
      const margin = match.target - 1 - innings.runs;
      if (margin > 0) {
        match.result = `${match.teams.home.name} won by ${margin} run${margin === 1 ? "" : "s"}`;
      } else {
        match.result = "Match Tied";
      }
      match.statusText = match.result;
    }
  } else {
    if (innings.number === 2 && match.target !== null) {
      const reqRuns = Math.max(0, match.target - innings.runs);
      const ballsLeft = Math.max(0, maxLegalBalls - innings.legalBalls);
      match.statusText = `${innings.battingTeamShort} need ${reqRuns} runs from ${ballsLeft} ball${ballsLeft === 1 ? "" : "s"}`;
    } else {
      match.statusText = `${innings.battingTeamName} batting (${formatOvers(innings.legalBalls)}/${innings.maxOvers} ov)`;
    }
  }

  // Rotate strike for odd runs
  if (!inningsCompleted && shouldSwapStrike) {
    const tmp = innings.strikerIdx;
    innings.strikerIdx = innings.nonStrikerIdx;
    innings.nonStrikerIdx = tmp;
  }

  // End-of-over rotation
  let overCompleted = false;
  let completedOverNumber = null;
  let completedOverRuns = null;

  if (overCompletedByBalls || inningsCompleted) {
    overCompleted = true;
    completedOverNumber = currentOverNumber;
    completedOverRuns = innings.overRuns[currentOverNumber] || 0;
  }

  if (overCompletedByBalls && !inningsCompleted) {
    const tmp = innings.strikerIdx;
    innings.strikerIdx = innings.nonStrikerIdx;
    innings.nonStrikerIdx = tmp;
    innings.currentBowlerIdx = (innings.currentBowlerIdx + 1) % innings.bowlingCard.length;
  }

  // Compute rates and chase stats
  const currentRunRate = calculateRunRate(innings.runs, innings.legalBalls);
  const ballsRemaining = Math.max(0, maxLegalBalls - innings.legalBalls);
  const requiredRuns =
    innings.number === 2 && match.target !== null ? Math.max(0, match.target - innings.runs) : null;
  const requiredRunRate =
    requiredRuns !== null && ballsRemaining > 0
      ? Number(((requiredRuns / ballsRemaining) * 6).toFixed(2))
      : requiredRuns === 0
        ? 0
        : null;

  // Monotonically increasing sequence number
  match.seqCounter += 1;
  match.lastUpdatedAt = timestamp;

  const ballEvent = {
    type: "ball",
    seq: match.seqCounter,
    matchId: match.id,
    cycle: match.cycle,
    innings: innings.number,
    over: currentOverNumber,
    ball: legalBallsInOver,
    overs: formatOvers(innings.legalBalls),
    runs: innings.runs,
    wickets: innings.wickets,
    extras: { ...innings.extras },
    timestamp,
    // Rich cricket context fields
    isLegal,
    extraType,
    extraRuns: extraRunsAdded,
    batRuns,
    totalRunsOnBall,
    eventLabel,
    isWicket,
    wicketType,
    dismissedBatter: dismissedBatterName,
    outcomeKind: outcome.kind,
    batter: striker.name,
    nonStriker: nonStriker ? nonStriker.name : null,
    bowler: bowler.name,
    battingTeam: innings.battingTeamName,
    battingTeamShort: innings.battingTeamShort,
    bowlingTeam: innings.bowlingTeamName,
    bowlingTeamShort: innings.bowlingTeamShort,
    currentRunRate,
    target: match.target,
    requiredRuns,
    requiredRunRate,
    ballsRemaining,
    overCompleted,
    overRuns: innings.overRuns[currentOverNumber] || 0,
    inningsStatus: innings.status,
    matchStatus: match.status,
    statusText: match.statusText,
  };

  match.lastBall = ballEvent;

  return {
    ballEvent,
    overCompleted,
    completedOverNumber,
    completedOverRuns,
    inningsCompleted,
    matchCompleted,
  };
}

/**
 * Returns the next over number that is currently open for predictions.
 * Before delivery 1 of over 1: over 1 is open.
 * Once at least 1 delivery has been bowled in over N: over N is locked, over N+1 is open.
 */
function getOpenPredictionWindow(match) {
  if (match.status === "completed") {
    return null;
  }
  if (match.status === "innings_break") {
    return { innings: 2, over: 1, label: "Innings 2 • Over 1" };
  }
  const innings = getCurrentInnings(match);
  const currentOver = Math.floor(innings.legalBalls / 6) + 1;
  const deliveriesInCurrentOver = (innings.overEvents[currentOver] || []).length;

  const targetOver = deliveriesInCurrentOver === 0 ? currentOver : currentOver + 1;
  if (targetOver > innings.maxOvers) {
    if (innings.number === 1) {
      return { innings: 2, over: 1, label: "Innings 2 • Over 1" };
    }
    return null;
  }
  return {
    innings: innings.number,
    over: targetOver,
    label: `Innings ${innings.number} • Over ${targetOver}`,
  };
}

function isPredictionOverLocked(match, inningsNumber, overNumber) {
  if (match.status === "completed") return true;
  if (match.status === "innings_break") {
    return inningsNumber < 2;
  }
  const currentInnings = getCurrentInnings(match);
  if (inningsNumber < currentInnings.number) return true;
  if (inningsNumber > currentInnings.number) return false;

  const currentOver = Math.floor(currentInnings.legalBalls / 6) + 1;
  if (overNumber < currentOver) return true;
  if (overNumber === currentOver) {
    const deliveriesInCurrentOver = (currentInnings.overEvents[currentOver] || []).length;
    return deliveriesInCurrentOver > 0;
  }
  return false;
}

function serializeInnings(innings) {
  const maxLegalBalls = innings.maxOvers * 6;
  const overs = formatOvers(innings.legalBalls);
  const currentRunRate = calculateRunRate(innings.runs, innings.legalBalls);

  const battingCard = innings.battingCard.map((b, idx) => ({
    ...b,
    strikeRate: calculateStrikeRate(b.runs, b.balls),
    onStrike: innings.status === "in_progress" && idx === innings.strikerIdx && !b.out,
    isAtCrease:
      innings.status === "in_progress" &&
      (idx === innings.strikerIdx || idx === innings.nonStrikerIdx) &&
      !b.out,
  }));

  const bowlingCard = innings.bowlingCard.map((bw, idx) => ({
    ...bw,
    overs: formatOvers(bw.legalBalls),
    economy: calculateRunRate(bw.runsConceded, bw.legalBalls),
    isCurrentBowler: innings.status === "in_progress" && idx === innings.currentBowlerIdx,
  }));

  const currentOverNumber = Math.min(
    innings.maxOvers,
    Math.floor(innings.legalBalls / 6) + 1
  );

  return {
    number: innings.number,
    battingTeamId: innings.battingTeamId,
    battingTeamName: innings.battingTeamName,
    battingTeamShort: innings.battingTeamShort,
    bowlingTeamId: innings.bowlingTeamId,
    bowlingTeamName: innings.bowlingTeamName,
    bowlingTeamShort: innings.bowlingTeamShort,
    maxOvers: innings.maxOvers,
    runs: innings.runs,
    wickets: innings.wickets,
    legalBalls: innings.legalBalls,
    ballsRemaining: Math.max(0, maxLegalBalls - innings.legalBalls),
    overs,
    currentRunRate,
    extras: { ...innings.extras },
    status: innings.status,
    completedReason: innings.completedReason,
    currentOverNumber,
    currentOverBalls: [...(innings.overEvents[currentOverNumber] || [])],
    currentOverRuns: innings.overRuns[currentOverNumber] || 0,
    overSummaries: Object.keys(innings.overRuns)
      .map(Number)
      .sort((a, b) => a - b)
      .map((overNum) => ({
        over: overNum,
        runs: innings.overRuns[overNum],
        events: [...(innings.overEvents[overNum] || [])],
      })),
    battingCard,
    bowlingCard,
    fallOfWickets: [...innings.fallOfWickets],
  };
}

function serializeMatchSnapshot(match, { isSimulating = false, intervalMs = 3000 } = {}) {
  const currentInnings = getCurrentInnings(match);
  const maxLegalBalls = currentInnings.maxOvers * 6;
  const ballsRemaining = Math.max(0, maxLegalBalls - currentInnings.legalBalls);
  const requiredRuns =
    currentInnings.number === 2 && match.target !== null
      ? Math.max(0, match.target - currentInnings.runs)
      : null;
  const requiredRunRate =
    requiredRuns !== null && ballsRemaining > 0
      ? Number(((requiredRuns / ballsRemaining) * 6).toFixed(2))
      : requiredRuns === 0
        ? 0
        : null;

  const striker = currentInnings.battingCard[currentInnings.strikerIdx];
  const nonStriker = currentInnings.battingCard[currentInnings.nonStrikerIdx];
  const bowler = currentInnings.bowlingCard[currentInnings.currentBowlerIdx];

  return {
    id: match.id,
    title: match.title,
    format: match.format,
    venue: match.venue,
    cycle: match.cycle,
    oversPerInnings: match.oversPerInnings,
    teams: {
      home: {
        id: match.teams.home.id,
        name: match.teams.home.name,
        shortName: match.teams.home.shortName,
        color: match.teams.home.color,
        accent: match.teams.home.accent,
      },
      away: {
        id: match.teams.away.id,
        name: match.teams.away.name,
        shortName: match.teams.away.shortName,
        color: match.teams.away.color,
        accent: match.teams.away.accent,
      },
    },
    status: match.status,
    statusText: match.statusText,
    result: match.result,
    currentInningsNumber: match.currentInningsNumber,
    target: match.target,
    requiredRuns,
    requiredRunRate,
    ballsRemaining,
    score: currentInnings.runs,
    wickets: currentInnings.wickets,
    overs: formatOvers(currentInnings.legalBalls),
    legalBalls: currentInnings.legalBalls,
    currentRunRate: calculateRunRate(currentInnings.runs, currentInnings.legalBalls),
    extras: { ...currentInnings.extras },
    currentBatters: [striker, nonStriker]
      .filter((b) => b && !b.out)
      .map((b) => ({
        id: b.id,
        name: b.name,
        runs: b.runs,
        balls: b.balls,
        fours: b.fours,
        sixes: b.sixes,
        strikeRate: calculateStrikeRate(b.runs, b.balls),
        onStrike: striker && b.id === striker.id,
      })),
    currentBowler: bowler
      ? {
          id: bowler.id,
          name: bowler.name,
          overs: formatOvers(bowler.legalBalls),
          runsConceded: bowler.runsConceded,
          wickets: bowler.wickets,
          economy: calculateRunRate(bowler.runsConceded, bowler.legalBalls),
        }
      : null,
    openPredictionWindow: getOpenPredictionWindow(match),
    lastSeq: match.seqCounter,
    lastBall: match.lastBall,
    lastUpdatedAt: match.lastUpdatedAt,
    simulation: {
      running: isSimulating,
      intervalMs,
    },
    innings: match.innings.map(serializeInnings),
  };
}

module.exports = {
  formatOvers,
  calculateRunRate,
  calculateStrikeRate,
  createMatchState,
  getCurrentInnings,
  startSecondInnings,
  applyDelivery,
  getOpenPredictionWindow,
  isPredictionOverLocked,
  serializeInnings,
  serializeMatchSnapshot,
};
