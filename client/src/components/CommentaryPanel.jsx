import { formatTimeShort, getBallBadgeClass } from "../utils/format";
import { SparkleIcon } from "./Icons";

export default function CommentaryPanel({ balls, commentaryBySeq }) {
  const ordered = [...balls].reverse().slice(0, 40);

  return (
    <section className="card" aria-label="Ball-by-ball commentary">
      <div className="card-header">
        <div>
          <h2 className="card-title">
            <SparkleIcon size={17} /> Ball-by-Ball Commentary
          </h2>
          <p className="card-subtitle">
            Async commentary streams separately from live WebSocket score updates
          </p>
        </div>
        <span className="tag tabular">{balls.length} deliveries</span>
      </div>

      {ordered.length === 0 ? (
        <div className="state-box">
          No deliveries yet. The live demo simulator bowls a ball every 3 seconds.
        </div>
      ) : (
        <div className="commentary-list" role="log" aria-live="polite">
          {ordered.map((ball) => {
            const comm = commentaryBySeq[ball.seq];
            const isBoundary =
              ball.outcomeKind === "four" || ball.outcomeKind === "six";
            return (
              <article
                key={ball.seq}
                className={`commentary-item ${ball.isWicket ? "is-wicket" : ""} ${
                  isBoundary ? "is-boundary" : ""
                }`}
              >
                <div className="comm-over tabular">{ball.overs}</div>
                <div>
                  <span className={`ball-pill ${getBallBadgeClass(ball.eventLabel)}`}>
                    {ball.eventLabel}
                  </span>
                </div>
                <div>
                  {comm ? (
                    <>
                      <p className="comm-text">{comm.text}</p>
                      <div className="comm-meta">
                        <span className={`tag ${comm.isFallback ? "fallback" : "ai"}`}>
                          {comm.isFallback ? "Fallback Commentary" : `AI • ${comm.provider}`}
                        </span>
                        <span className="tabular">Seq #{ball.seq}</span>
                        <span>Inn {ball.innings}</span>
                        <span>{formatTimeShort(ball.timestamp)}</span>
                        {comm.errorNote && (
                          <span style={{ color: "var(--extra-amber)" }}>{comm.errorNote}</span>
                        )}
                      </div>
                    </>
                  ) : (
                    <>
                      <p className="comm-text" style={{ color: "var(--text-secondary)" }}>
                        {ball.bowler} to {ball.batter} — <strong>{ball.eventLabel}</strong> ({ball.battingTeamShort} {ball.runs}/{ball.wickets})
                      </p>
                      <div className="comm-meta">
                        <span className="tag">Generating commentary...</span>
                        <span className="tabular">Seq #{ball.seq}</span>
                        <span>{formatTimeShort(ball.timestamp)}</span>
                      </div>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
