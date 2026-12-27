const AppError = require("../utils/AppError");
const { serializeMatchSnapshot } = require("./cricketEngine");

/**
 * Grounded Ask Match AI service.
 * Strictly answers using persisted MongoDB match data. Never invents stats.
 */
class AskMatchService {
  constructor(matchRepository, commentaryRepository, aiProvider) {
    this.matchRepository = matchRepository;
    this.commentaryRepository = commentaryRepository;
    this.aiProvider = aiProvider;
  }

  async ask({ matchId, question }) {
    const match = await this.matchRepository.getMatch(matchId);
    if (!match) {
      throw new AppError(`Match '${matchId}' not found.`, 404, "MATCH_NOT_FOUND");
    }

    const trimmedQuestion = typeof question === "string" ? question.trim() : "";
    if (!trimmedQuestion) {
      throw new AppError("Question cannot be empty.", 400, "VALIDATION_ERROR");
    }
    if (trimmedQuestion.length > 400) {
      throw new AppError("Question must be 400 characters or fewer.", 400, "VALIDATION_ERROR");
    }

    const snapshot = serializeMatchSnapshot(match);
    const currentInnings = snapshot.innings[snapshot.currentInningsNumber - 1];
    const recentBalls = await this.matchRepository.getRecentBalls(matchId, 12);

    const factsContext = this._buildFactsContext(snapshot, currentInnings, recentBalls);

    // If a live LLM provider is configured, synthesize strictly from factsContext
    if (this.aiProvider.hasLiveAI()) {
      try {
        const systemPrompt =
          "You are Krikbuzz Live Match AI. Answer the user's question using ONLY the JSON match facts provided. Never invent statistics, weather, toss details not listed, injuries, or future predictions. If the requested information is not present in the facts, reply plainly that that information is unavailable from the current match data.";
        const result = await this.aiProvider.generateText({
          systemPrompt,
          userPrompt: `MATCH FACTS:\n${JSON.stringify(factsContext)}\n\nQUESTION: ${trimmedQuestion}`,
          maxTokens: 220,
          temperature: 0.1,
        });
        if (result && result.text) {
          return {
            answer: result.text,
            grounded: true,
            provider: result.provider,
            isFallback: false,
            matchSeq: snapshot.lastSeq,
          };
        }
      } catch (err) {
        console.warn("[AskMatchService] Live AI unavailable, using grounded engine:", err.message);
      }
    }

    const answer = this._answerDeterministically(trimmedQuestion, snapshot, currentInnings, recentBalls);
    return {
      answer,
      grounded: true,
      provider: "deterministic-fallback",
      isFallback: true,
      matchSeq: snapshot.lastSeq,
    };
  }

  _buildFactsContext(snapshot, currentInnings, recentBalls) {
    return {
      matchTitle: snapshot.title,
      status: snapshot.status,
      statusText: snapshot.statusText,
      result: snapshot.result,
      innings: snapshot.currentInningsNumber,
      battingTeam: currentInnings.battingTeamName,
      bowlingTeam: currentInnings.bowlingTeamName,
      score: `${snapshot.score}/${snapshot.wickets}`,
      overs: `${snapshot.overs}/${currentInnings.maxOvers}`,
      currentRunRate: snapshot.currentRunRate,
      target: snapshot.target,
      requiredRuns: snapshot.requiredRuns,
      requiredRunRate: snapshot.requiredRunRate,
      ballsRemaining: snapshot.ballsRemaining,
      extras: snapshot.extras,
      currentBatters: snapshot.currentBatters,
      currentBowler: snapshot.currentBowler,
      lastOver: currentInnings.overSummaries.slice(-1)[0] || null,
      fallOfWickets: currentInnings.fallOfWickets.slice(-5),
      recentDeliveries: recentBalls.slice(-6).map((b) => ({
        overs: b.overs,
        label: b.eventLabel,
        batter: b.batter,
        bowler: b.bowler,
        runsOnBall: b.totalRunsOnBall,
      })),
    };
  }

  _answerDeterministically(question, snapshot, currentInnings, recentBalls) {
    const q = question.toLowerCase();

    // Score
    if (/\b(current score|score|runs scored|what is the score|how many runs)\b/.test(q) && !/required|need|win|extra|last over|previous over/.test(q)) {
      const targetPart =
        snapshot.target !== null
          ? ` Target is ${snapshot.target} (${snapshot.requiredRuns} runs required from ${snapshot.ballsRemaining} balls).`
          : "";
      return `${currentInnings.battingTeamName} are ${snapshot.score}/${snapshot.wickets} in ${snapshot.overs} overs (CRR: ${snapshot.currentRunRate.toFixed(2)}).${targetPart}`;
    }

    // Required runs / target / chase
    if (/\b(required|need|chase|target|to win|rrr)\b/.test(q)) {
      if (snapshot.currentInningsNumber === 1 || snapshot.target === null) {
        return `This is the first innings (${currentInnings.battingTeamName} ${snapshot.score}/${snapshot.wickets} in ${snapshot.overs} overs). No target or required runs have been set yet.`;
      }
      if (snapshot.status === "completed") {
        return `The match has ended: ${snapshot.result || snapshot.statusText}.`;
      }
      return `${currentInnings.battingTeamName} need ${snapshot.requiredRuns} more run${snapshot.requiredRuns === 1 ? "" : "s"} from ${snapshot.ballsRemaining} ball${snapshot.ballsRemaining === 1 ? "" : "s"} to reach the target of ${snapshot.target} (RRR: ${snapshot.requiredRunRate !== null ? snapshot.requiredRunRate.toFixed(2) : "N/A"}).`;
    }

    // Who is batting / batters at crease
    if (/\b(who is batting|batting|batters|batsmen|crease|striker|non-striker|non striker)\b/.test(q)) {
      if (snapshot.currentBatters.length === 0) {
        return `No active batters are currently at the crease (match status: ${snapshot.statusText}).`;
      }
      const lines = snapshot.currentBatters.map(
        (b) =>
          `${b.name}${b.onStrike ? " (on strike)" : ""}: ${b.runs} (${b.balls}b, ${b.fours}×4, ${b.sixes}×6, SR ${b.strikeRate.toFixed(1)})`
      );
      return `Currently batting for ${currentInnings.battingTeamName}: ${lines.join("; ")}.`;
    }

    // Who is bowling / bowler
    if (/\b(who is bowling|bowler|bowling|economy)\b/.test(q)) {
      if (!snapshot.currentBowler) {
        return `Current bowler information is unavailable right now.`;
      }
      const bw = snapshot.currentBowler;
      return `${bw.name} is currently bowling for ${currentInnings.bowlingTeamName}: ${bw.overs} overs, ${bw.runsConceded} runs conceded, ${bw.wickets} wicket${bw.wickets === 1 ? "" : "s"} (Eco ${bw.economy.toFixed(2)}).`;
    }

    // Run rate
    if (/\b(run rate|crr|scoring rate)\b/.test(q)) {
      const rrrPart =
        snapshot.requiredRunRate !== null
          ? ` Required run rate is ${snapshot.requiredRunRate.toFixed(2)}.`
          : "";
      return `The current run rate is ${snapshot.currentRunRate.toFixed(2)} runs per over (${snapshot.score} runs in ${snapshot.overs} overs).${rrrPart}`;
    }

    // Wickets / fall of wickets
    if (/\b(wicket|wickets|out|dismiss|fall of wickets|fow)\b/.test(q)) {
      if (snapshot.wickets === 0) {
        return `No wickets have fallen yet in innings ${snapshot.currentInningsNumber}. ${currentInnings.battingTeamName} are ${snapshot.score}/0.`;
      }
      const lastWicket = currentInnings.fallOfWickets[currentInnings.fallOfWickets.length - 1];
      return `${snapshot.wickets} wicket${snapshot.wickets === 1 ? " has" : "s have"} fallen in innings ${snapshot.currentInningsNumber}. Latest dismissal: ${lastWicket.batterName} (${lastWicket.dismissal}) at ${lastWicket.score}/${lastWicket.wicketNumber} (${lastWicket.overs} ov).`;
    }

    // Extras
    if (/\b(extra|extras|wide|wides|no ball|no-ball|bye|leg bye)\b/.test(q)) {
      const ex = snapshot.extras;
      return `Extras so far in innings ${snapshot.currentInningsNumber}: ${ex.total} total (${ex.wides} wides, ${ex.noBalls} no-balls, ${ex.byes} byes, ${ex.legByes} leg-byes).`;
    }

    // Last over / recent balls
    if (/\b(last over|previous over|this over|recent ball|recent deliveries|what happened)\b/.test(q)) {
      const summaries = currentInnings.overSummaries;
      if (summaries.length === 0) {
        return `No deliveries have been bowled yet in innings ${snapshot.currentInningsNumber}.`;
      }
      const latestCompleted =
        currentInnings.status === "completed" ||
        currentInnings.legalBalls % 6 === 0
          ? summaries[summaries.length - 1]
          : summaries.length >= 2
            ? summaries[summaries.length - 2]
            : summaries[summaries.length - 1];

      const isCurrent =
        latestCompleted.over === currentInnings.currentOverNumber &&
        currentInnings.legalBalls % 6 !== 0 &&
        currentInnings.status === "in_progress";

      const label = isCurrent ? `Current over (Over ${latestCompleted.over})` : `Last completed over (Over ${latestCompleted.over})`;
      return `${label} produced ${latestCompleted.runs} run${latestCompleted.runs === 1 ? "" : "s"}: [${latestCompleted.events.join(", ")}].`;
    }

    // Match status / overs / teams
    if (/\b(status|team|teams|who is playing|venue|overs|inning|innings|result|winner)\b/.test(q)) {
      const summary = `${snapshot.title} (${snapshot.format}) at ${snapshot.venue}. Status: ${snapshot.statusText}. Current score: ${currentInnings.battingTeamShort} ${snapshot.score}/${snapshot.wickets} in ${snapshot.overs}/${currentInnings.maxOvers} overs.`;
      return summary;
    }

    // Explicitly refuse out-of-scope / unavailable data rather than hallucinating!
    if (
      /\b(weather|rain|pitch|crowd|attendance|ticket|salary|ranking|career|history|world cup|ipl|average|century|injury|coach|owner|forecast|win probability|who will win|predict|umpire)\b/.test(q)
    ) {
      return `That information is unavailable from the current live match data. I can only answer questions about the live scoreboard, batters, bowler, run rate, wickets, extras, target, and recent overs for ${snapshot.title}.`;
    }

    // General fallback summary if balls exist, still clearly honest about scope
    if (recentBalls.length === 0) {
      return `I don't have delivery data for that question yet. ${snapshot.title} is live at ${snapshot.score}/${snapshot.wickets} (${snapshot.overs} overs). Try asking about the score, batters, bowler, run rate, wickets, or extras.`;
    }

    return `I couldn't find a direct answer to that specific question in the available match data. Current snapshot: ${currentInnings.battingTeamName} ${snapshot.score}/${snapshot.wickets} in ${snapshot.overs} overs (CRR ${snapshot.currentRunRate.toFixed(2)}), status: ${snapshot.statusText}.`;
  }
}

module.exports = AskMatchService;
