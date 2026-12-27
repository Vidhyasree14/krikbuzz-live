import { useAuth } from "../context/AuthContext";
import { TrophyIcon } from "./Icons";

export default function LeaderboardPanel({ leaderboard, compact = false }) {
  const { user } = useAuth();
  const rows = compact ? leaderboard.slice(0, 6) : leaderboard;

  return (
    <section className="card" aria-label="Prediction leaderboard">
      <div className="card-header">
        <div>
          <h2 className="card-title">
            <TrophyIcon size={17} /> Leaderboard
          </h2>
          <p className="card-subtitle">Updated automatically after each completed over</p>
        </div>
        <span className="tag tabular">{leaderboard.length} players</span>
      </div>

      {rows.length === 0 ? (
        <div className="state-box">
          No predictions placed yet. Be the first to predict the next over!
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Rank</th>
                <th>Fan</th>
                <th className="num">Picks</th>
                <th className="num">Exact</th>
                <th className="num">Pts</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((entry) => {
                const isMe = user && entry.userId === user.id;
                return (
                  <tr key={entry.userId} className={isMe ? "highlight-row" : ""}>
                    <td className="tabular">
                      <strong>#{entry.rank}</strong>
                    </td>
                    <td>
                      <strong>{entry.userName}</strong>
                      {isMe && (
                        <span className="tag ai" style={{ marginLeft: 6 }}>
                          You
                        </span>
                      )}
                    </td>
                    <td className="num">{entry.predictionsMade}</td>
                    <td className="num">{entry.exactHits}</td>
                    <td className="num">
                      <strong style={{ color: "var(--accent)" }}>{entry.totalPoints}</strong>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
