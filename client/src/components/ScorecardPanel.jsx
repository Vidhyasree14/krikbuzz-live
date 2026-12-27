import { useState } from "react";

export default function ScorecardPanel({ match }) {
  const inningsList = match?.innings || [];
  const [selectedInnings, setSelectedInnings] = useState(
    match?.currentInningsNumber || 1
  );

  if (!match || inningsList.length === 0) {
    return (
      <div className="card">
        <div className="state-box">Scorecard data is not available yet.</div>
      </div>
    );
  }

  const activeInnings =
    inningsList.find((inn) => inn.number === selectedInnings) ||
    inningsList[inningsList.length - 1];

  const battersToShow = activeInnings.battingCard.filter(
    (b) => b.balls > 0 || b.out || b.isAtCrease
  );
  const bowlersToShow = activeInnings.bowlingCard.filter(
    (bw) => bw.legalBalls > 0 || bw.wides > 0 || bw.noBalls > 0 || bw.isCurrentBowler
  );

  return (
    <section className="card" aria-label="Full scorecard">
      <div className="card-header" style={{ flexWrap: "wrap" }}>
        <div>
          <h2 className="card-title">Full Scorecard</h2>
          <p className="card-subtitle">
            {activeInnings.battingTeamName} {activeInnings.runs}/{activeInnings.wickets} ({activeInnings.overs} ov)
          </p>
        </div>

        <div style={{ display: "flex", gap: 6 }}>
          {inningsList.map((inn) => (
            <button
              key={inn.number}
              type="button"
              className={`tab-btn ${activeInnings.number === inn.number ? "active" : ""}`}
              onClick={() => setSelectedInnings(inn.number)}
            >
              {inn.battingTeamShort} (Inn {inn.number})
            </button>
          ))}
        </div>
      </div>

      <div className="card-body stack" style={{ gap: 20 }}>
        <div>
          <h3 style={{ margin: "0 0 10px", fontSize: "0.9rem", color: "var(--text-secondary)" }}>
            Batting
          </h3>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Batter</th>
                  <th>Status</th>
                  <th className="num">R</th>
                  <th className="num">B</th>
                  <th className="num">4s</th>
                  <th className="num">6s</th>
                  <th className="num">SR</th>
                </tr>
              </thead>
              <tbody>
                {battersToShow.map((b) => (
                  <tr key={b.id} className={b.isAtCrease ? "highlight-row" : ""}>
                    <td>
                      <strong>{b.name}</strong>
                      {b.onStrike && (
                        <span className="strike-dot" style={{ marginLeft: 4 }}>*</span>
                      )}
                    </td>
                    <td style={{ color: b.out ? "var(--text-muted)" : "#86efac" }}>
                      {b.out ? b.dismissal : b.isAtCrease ? "batting" : "not out"}
                    </td>
                    <td className="num"><strong>{b.runs}</strong></td>
                    <td className="num">{b.balls}</td>
                    <td className="num">{b.fours}</td>
                    <td className="num">{b.sixes}</td>
                    <td className="num">{b.strikeRate.toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div
            style={{
              marginTop: 10,
              padding: "10px 12px",
              borderRadius: "var(--radius-sm)",
              background: "var(--bg-surface-2)",
              fontSize: "0.82rem",
              display: "flex",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 8,
            }}
          >
            <span>
              <strong>Extras:</strong> {activeInnings.extras.total} (wd{" "}
              {activeInnings.extras.wides}, nb {activeInnings.extras.noBalls}, b{" "}
              {activeInnings.extras.byes}, lb {activeInnings.extras.legByes})
            </span>
            <span className="tabular">
              <strong>Total:</strong> {activeInnings.runs}/{activeInnings.wickets} ({activeInnings.overs} ov, CRR{" "}
              {activeInnings.currentRunRate.toFixed(2)})
            </span>
          </div>
        </div>

        <div>
          <h3 style={{ margin: "0 0 10px", fontSize: "0.9rem", color: "var(--text-secondary)" }}>
            Bowling
          </h3>
          {bowlersToShow.length === 0 ? (
            <p style={{ margin: 0, color: "var(--text-muted)", fontSize: "0.85rem" }}>
              No deliveries bowled yet in this innings.
            </p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Bowler</th>
                    <th className="num">O</th>
                    <th className="num">R</th>
                    <th className="num">W</th>
                    <th className="num">Eco</th>
                    <th className="num">WD</th>
                    <th className="num">NB</th>
                  </tr>
                </thead>
                <tbody>
                  {bowlersToShow.map((bw) => (
                    <tr key={bw.id} className={bw.isCurrentBowler ? "highlight-row" : ""}>
                      <td>
                        <strong>{bw.name}</strong>
                        {bw.isCurrentBowler && (
                          <span className="tag" style={{ marginLeft: 6 }}>Bowling</span>
                        )}
                      </td>
                      <td className="num">{bw.overs}</td>
                      <td className="num">{bw.runsConceded}</td>
                      <td className="num"><strong>{bw.wickets}</strong></td>
                      <td className="num">{bw.economy.toFixed(2)}</td>
                      <td className="num">{bw.wides}</td>
                      <td className="num">{bw.noBalls}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {activeInnings.fallOfWickets.length > 0 && (
          <div>
            <h3 style={{ margin: "0 0 8px", fontSize: "0.9rem", color: "var(--text-secondary)" }}>
              Fall of Wickets
            </h3>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {activeInnings.fallOfWickets.map((fow) => (
                <span key={fow.wicketNumber} className="tag tabular">
                  {fow.wicketNumber}-{fow.score} ({fow.batterName}, {fow.overs} ov)
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
