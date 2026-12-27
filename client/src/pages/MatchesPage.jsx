import { useEffect, useState } from "react";
import { Link } from "../context/RouterContext";
import { api } from "../services/api";
import { formatStatusLabel } from "../utils/format";

export default function MatchesPage() {
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadMatches = async () => {
    try {
      const res = await api.listMatches();
      setMatches(res.matches || []);
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMatches();
    const timer = setInterval(loadMatches, 4000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Live Matches</h1>
          <p>Real-time fixtures powered by the Krikbuzz Live simulation engine.</p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={loadMatches}>
          Refresh
        </button>
      </div>

      {loading ? (
        <div className="card state-box">
          <div className="spinner" />
          Loading live matches...
        </div>
      ) : error ? (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      ) : matches.length === 0 ? (
        <div className="card state-box">No live matches available right now.</div>
      ) : (
        <div className="match-card-grid">
          {matches.map((m) => {
            const inn1 = m.innings?.[0];
            const inn2 = m.innings?.[1];
            return (
              <article key={m.id} className="card">
                <div className="card-header">
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span className={`live-badge ${m.status === "completed" ? "completed" : ""}`}>
                      {m.status === "live" && <span className="pulse-dot" />}
                      {formatStatusLabel(m.status)}
                    </span>
                    <span className="tag">{m.format}</span>
                  </div>
                  <span className="tag tabular">Seq #{m.lastSeq}</span>
                </div>

                <div className="card-body">
                  <div style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginBottom: 14 }}>
                    {m.venue} &bull; Match Cycle #{m.cycle}
                  </div>

                  <div className="stack" style={{ gap: 12, marginBottom: 16 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <div className="team-logo sm" style={{ background: m.teams.home.color }}>
                          {m.teams.home.shortName}
                        </div>
                        <strong>{m.teams.home.name}</strong>
                      </div>
                      <span className="tabular" style={{ fontWeight: 700 }}>
                        {inn1 ? `${inn1.runs}/${inn1.wickets} (${inn1.overs})` : "—"}
                      </span>
                    </div>

                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <div className="team-logo sm" style={{ background: m.teams.away.color }}>
                          {m.teams.away.shortName}
                        </div>
                        <strong>{m.teams.away.name}</strong>
                      </div>
                      <span className="tabular" style={{ fontWeight: 700 }}>
                        {inn2 ? `${inn2.runs}/${inn2.wickets} (${inn2.overs})` : "Yet to bat"}
                      </span>
                    </div>
                  </div>

                  <p style={{ margin: "0 0 16px", fontSize: "0.88rem", color: "#86efac", fontWeight: 600 }}>
                    {m.statusText}
                  </p>

                  <Link to={`/matches/${m.id}`} className="btn btn-primary" style={{ width: "100%" }}>
                    Open Match Centre
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
