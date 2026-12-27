/**
 * Asynchronous, non-blocking ball-by-ball commentary generator.
 * Grounded strictly in the current ball event and match snapshot.
 * If no external LLM key is configured, returns clearly labelled deterministic fallback text.
 */

function buildFallbackCommentary(ball) {
  const prefix = `${ball.overs} ov — ${ball.bowler} to ${ball.batter}:`;
  const scoreContext = `${ball.battingTeamShort} ${ball.runs}/${ball.wickets} (CRR ${ball.currentRunRate.toFixed(2)}).`;

  switch (ball.outcomeKind) {
    case "dot":
      return `${prefix} No run. Tight line keeps ${ball.batter} quiet. ${scoreContext}`;
    case "single":
      return `${prefix} 1 run. Worked into the gap to rotate the strike. ${scoreContext}`;
    case "double":
      return `${prefix} 2 runs. Good running between the wickets to pick up a brace. ${scoreContext}`;
    case "triple":
      return `${prefix} 3 runs. Placed into open space, batters come back for three. ${scoreContext}`;
    case "four":
      return `${prefix} FOUR! Driven past the infield for a boundary. ${scoreContext}`;
    case "six":
      return `${prefix} SIX! Cleanly struck over the boundary rope. ${scoreContext}`;
    case "wicket": {
      const dismissal = ball.wicketType ? ball.wicketType.replace("_", " ") : "out";
      return `${prefix} WICKET! ${ball.dismissedBatter || ball.batter} is ${dismissal}. Huge breakthrough for ${ball.bowlingTeamShort}. ${scoreContext}`;
    }
    case "wide":
      return `${prefix} WIDE. +${ball.totalRunsOnBall} extra run${ball.totalRunsOnBall === 1 ? "" : "s"}, ball does not count toward the over. ${scoreContext}`;
    case "no_ball":
      return `${prefix} NO-BALL! +${ball.extraRuns} extra${ball.batRuns > 0 ? ` and ${ball.batRuns} off the bat` : ""}, legal ball count unchanged. ${scoreContext}`;
    case "bye":
      return `${prefix} BYE (${ball.totalRunsOnBall} run${ball.totalRunsOnBall === 1 ? "" : "s"}). Extras added to the team total. ${scoreContext}`;
    case "leg_bye":
      return `${prefix} LEG-BYE (${ball.totalRunsOnBall} run${ball.totalRunsOnBall === 1 ? "" : "s"}). Extras added to the team total. ${scoreContext}`;
    default:
      return `${prefix} ${ball.eventLabel}. ${scoreContext}`;
  }
}

class CommentaryService {
  constructor(commentaryRepository, aiProvider, onCommentary = () => {}) {
    this.commentaryRepository = commentaryRepository;
    this.aiProvider = aiProvider;
    this.onCommentary = onCommentary;
  }

  setOnCommentary(callback) {
    this.onCommentary = callback;
  }

  /**
   * Fires asynchronously and never throws back into the live ball broadcast path.
   */
  queueCommentary(ballEvent, matchSnapshot) {
    setImmediate(() => {
      this._generateAndEmit(ballEvent, matchSnapshot).catch((err) => {
        console.error(
          `[CommentaryService] Failed for match=${ballEvent.matchId} seq=${ballEvent.seq}:`,
          err.message
        );
      });
    });
  }

  async _generateAndEmit(ballEvent, matchSnapshot) {
    let text = "";
    let provider = "deterministic-fallback";
    let isFallback = true;
    let errorNote = null;

    if (this.aiProvider.hasLiveAI()) {
      try {
        const systemPrompt =
          "You are a concise cricket broadcaster. Write exactly 1-2 short sentences of commentary based ONLY on the JSON ball event provided. Do NOT invent player history, pitch speed, shot zones not present, or extra statistics.";
        const userPrompt = JSON.stringify({
          overs: ballEvent.overs,
          innings: ballEvent.innings,
          batter: ballEvent.batter,
          bowler: ballEvent.bowler,
          outcome: ballEvent.outcomeKind,
          runsOnBall: ballEvent.totalRunsOnBall,
          batRuns: ballEvent.batRuns,
          extraType: ballEvent.extraType,
          isWicket: ballEvent.isWicket,
          wicketType: ballEvent.wicketType,
          score: `${ballEvent.runs}/${ballEvent.wickets}`,
          battingTeam: ballEvent.battingTeamShort,
          bowlingTeam: ballEvent.bowlingTeamShort,
          currentRunRate: ballEvent.currentRunRate,
          target: ballEvent.target,
          requiredRuns: ballEvent.requiredRuns,
          matchStatus: matchSnapshot?.status,
        });

        const result = await this.aiProvider.generateText({
          systemPrompt,
          userPrompt,
          maxTokens: 90,
          temperature: 0.3,
        });
        if (result && result.text) {
          text = result.text;
          provider = result.provider;
          isFallback = false;
        }
      } catch (err) {
        errorNote = `AI provider unavailable (${err.message}); showing fallback.`;
        text = buildFallbackCommentary(ballEvent);
      }
    } else {
      text = buildFallbackCommentary(ballEvent);
    }

    const entry = {
      type: "commentary",
      matchId: ballEvent.matchId,
      seq: ballEvent.seq,
      innings: ballEvent.innings,
      over: ballEvent.over,
      ball: ballEvent.ball,
      overs: ballEvent.overs,
      eventLabel: ballEvent.eventLabel,
      text,
      provider,
      isFallback,
      errorNote,
      timestamp: new Date().toISOString(),
    };

    const saved = await this.commentaryRepository.save(ballEvent.matchId, entry);
    this.onCommentary(saved);
    return saved;
  }

  async listSince(matchId, sinceSeq = 0) {
    return this.commentaryRepository.listSince(matchId, sinceSeq);
  }

  async listRecent(matchId, limit = 30) {
    return this.commentaryRepository.listRecent(matchId, limit);
  }

  async resetMatch(matchId) {
    await this.commentaryRepository.resetMatch(matchId);
  }
}

module.exports = {
  CommentaryService,
  buildFallbackCommentary,
};
