import { useEffect, useState } from "react";
import { api } from "../services/api";
import LeaderboardPanel from "../components/LeaderboardPanel";
import { Link } from "../context/RouterContext";

export default function LeaderboardPage() {
  const [leaderboard, setLeaderboard] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = async () => {
    try {
      const res = await api.getLeaderboard("demo");
      setLeaderboard(res.leaderboard || []);
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Prediction Leaderboard</h1>
          <p>Exact bucket: 10 pts &bull; Adjacent bucket: 3 pts &bull; Otherwise: 0 pts.</p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={load}>
            Refresh
          </button>
          <Link to="/matches/demo" className="btn btn-primary btn-sm">
            Go to Match Centre
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="card state-box">
          <div className="spinner" />
          Loading leaderboard...
        </div>
      ) : error ? (
        <div className="alert alert-error">{error}</div>
      ) : (
        <LeaderboardPanel leaderboard={leaderboard} />
      )}
    </div>
  );
}
