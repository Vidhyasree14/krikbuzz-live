import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { Link } from "../context/RouterContext";
import { api } from "../services/api";
import AdminControlsPanel from "../components/AdminControlsPanel";

export default function AdminPage() {
  const { isAuthenticated, isAdmin } = useAuth();
  const [match, setMatch] = useState(null);
  const [error, setError] = useState(null);

  const load = async () => {
    try {
      const res = await api.getMatch("demo");
      setMatch(res.match);
      setError(null);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    load();
    const timer = setInterval(load, 3000);
    return () => clearInterval(timer);
  }, []);

  if (!isAuthenticated || !isAdmin) {
    return (
      <div className="card auth-card" style={{ margin: "40px auto", textAlign: "center" }}>
        <h1>Admin Access Required</h1>
        <p style={{ color: "var(--text-muted)", marginBottom: 18 }}>
          Match simulation controls are restricted to server-verified admin accounts.
        </p>
        <Link to="/login" className="btn btn-primary">
          Sign in as Admin
        </Link>
      </div>
    );
  }

  return (
    <div className="stack">
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1>Admin Simulation Console</h1>
          <p>Control the live demo match (`demo`) and trigger specific delivery events.</p>
        </div>
        <Link to="/matches/demo" className="btn btn-secondary btn-sm">
          Open Match Centre
        </Link>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {match && (
        <>
          <div className="card card-body" style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 16 }}>
            <div>
              <div style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>{match.title}</div>
              <div className="score-big tabular" style={{ fontSize: "2rem", marginTop: 4 }}>
                {match.score}/{match.wickets}{" "}
                <span className="score-overs">({match.overs}/{match.oversPerInnings} ov)</span>
              </div>
              <div style={{ fontSize: "0.88rem", color: "#86efac", marginTop: 4 }}>
                {match.statusText}
              </div>
            </div>
            <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
              <span className="tag tabular">Seq #{match.lastSeq}</span>
              <span className="tag">Cycle #{match.cycle}</span>
            </div>
          </div>

          <AdminControlsPanel match={match} onUpdated={(m) => setMatch(m)} />
        </>
      )}
    </div>
  );
}
