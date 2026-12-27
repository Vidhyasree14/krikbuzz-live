import ConnectionStatus from "./ConnectionStatus";
import { formatStatusLabel, getBallBadgeClass } from "../utils/format";

export default function ScoreboardHeader({
  match,
  balls,
  wsStatus,
  wsMeta,
  replayNotice,
  flashBallSeq,
  onResync,
}) {
  if (!match) return null;

  const currentInnings = match.innings?.[match.currentInningsNumber - 1];
  const battingTeam =
    match.currentInningsNumber === 1 ? match.teams.home : match.teams.away;
  const bowlingTeam =
    match.currentInningsNumber === 1 ? match.teams.away : match.teams.home;
  const innings1 = match.innings?.[0];
  const recentBalls = balls.slice(-10);

  return (
    <section
      key={flashBallSeq || "init"}
      className={`scoreboard-hero ${flashBallSeq ? "flash" : ""}`}
      aria-label="Live match scoreboard"
    >
      <div className="scoreboard-top">
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span
            className={`live-badge ${
              match.status === "innings_break"
                ? "break"
                : match.status === "completed"
                  ? "completed"
                  : ""
            }`}
          >
            {match.status === "live" && <span className="pulse-dot" />}
            {formatStatusLabel(match.status)}
          </span>
          <span className="tag">{match.format}</span>
          <span className="tag">Cycle #{match.cycle}</span>
          <span style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>{match.venue}</span>
        </div>

        <ConnectionStatus
          status={wsStatus}
          meta={wsMeta}
          replayNotice={replayNotice}
          onResync={onResync}
        />
      </div>

      <div className="scoreboard-main">
        <div>
          <div className="score-teams">
            <div
              className="team-logo"
              style={{ background: battingTeam.color }}
              aria-hidden="true"
            >
              {battingTeam.shortName}
            </div>
            <div>
              <div style={{ fontSize: "0.95rem", color: "var(--text-secondary)", fontWeight: 600 }}>
                {battingTeam.name} <span style={{ color: "var(--text-muted)" }}>vs {bowlingTeam.name}</span>
              </div>
              <div style={{ display: "flex", alignItems: "baseline", flexWrap: "wrap", marginTop: 4 }}>
                <span className="score-big tabular" aria-live="polite">
                  {match.score}/{match.wickets}
                </span>
                <span className="score-overs tabular">
                  ({match.overs}/{match.oversPerInnings} ov)
                </span>
              </div>
            </div>
          </div>

          <p
            style={{
              margin: "12px 0 0",
              fontSize: "0.92rem",
              color: "#86efac",
              fontWeight: 600,
            }}
          >
            {match.statusText}
          </p>
          {match.currentInningsNumber === 2 && innings1 && (
            <p style={{ margin: "4px 0 0", fontSize: "0.8rem", color: "var(--text-muted)" }}>
              {match.teams.home.shortName} 1st innings: {innings1.runs}/{innings1.wickets} ({innings1.overs} ov)
            </p>
          )}
        </div>

        <div className="score-stats-row">
          <div className="stat-chip">
            <span className="stat-chip-label">CRR</span>
            <span className="stat-chip-value tabular">{match.currentRunRate.toFixed(2)}</span>
          </div>
          {match.target !== null && match.currentInningsNumber === 2 ? (
            <>
              <div className="stat-chip">
                <span className="stat-chip-label">Target</span>
                <span className="stat-chip-value tabular">{match.target}</span>
              </div>
              <div className="stat-chip">
                <span className="stat-chip-label">RRR</span>
                <span className="stat-chip-value tabular">
                  {match.requiredRunRate !== null ? match.requiredRunRate.toFixed(2) : "—"}
                </span>
              </div>
            </>
          ) : (
            <div className="stat-chip">
              <span className="stat-chip-label">Extras</span>
              <span className="stat-chip-value tabular">{match.extras?.total || 0}</span>
            </div>
          )}
          <div className="stat-chip">
            <span className="stat-chip-label">This Over</span>
            <span className="stat-chip-value tabular">
              {currentInnings?.currentOverRuns || 0} runs
            </span>
          </div>
        </div>
      </div>

      <div className="scoreboard-strip">
        <div className="mini-players">
          {match.currentBatters.length > 0 ? (
            match.currentBatters.map((b) => (
              <div className="mini-player" key={b.id}>
                <div className="mini-player-name">
                  <span>{b.name}</span>
                  {b.onStrike && (
                    <span className="strike-dot" title="On strike" aria-label="on strike">
                      *
                    </span>
                  )}
                </div>
                <div className="mini-player-stat tabular">
                  <strong>{b.runs}</strong> ({b.balls}) &bull; {b.fours}×4 {b.sixes}×6
                </div>
              </div>
            ))
          ) : (
            <span style={{ color: "var(--text-muted)", fontSize: "0.85rem" }}>
              Waiting for next delivery...
            </span>
          )}
        </div>

        <div>
          {match.currentBowler ? (
            <div className="mini-player" style={{ maxWidth: 250 }}>
              <div className="mini-player-name">
                <span>Bowling: {match.currentBowler.name}</span>
              </div>
              <div className="mini-player-stat tabular">
                {match.currentBowler.wickets}/{match.currentBowler.runsConceded} ({match.currentBowler.overs} ov) &bull; Eco{" "}
                {match.currentBowler.economy.toFixed(2)}
              </div>
            </div>
          ) : null}
        </div>

        <div>
          <div style={{ fontSize: "0.72rem", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6 }}>
            Recent Deliveries
          </div>
          <div className="recent-balls" aria-label="Recent ball outcomes">
            {recentBalls.length === 0 ? (
              <span style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
                First ball coming up...
              </span>
            ) : (
              recentBalls.map((ball, idx) => (
                <span
                  key={ball.seq}
                  className={`ball-pill ${getBallBadgeClass(ball.eventLabel)} ${
                    idx === recentBalls.length - 1 ? "latest" : ""
                  }`}
                  title={`Seq #${ball.seq} • ${ball.overs} ov • ${ball.bowler} to ${ball.batter}`}
                >
                  {ball.eventLabel}
                </span>
              ))
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
