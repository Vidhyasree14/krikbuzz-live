import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { Link } from "../context/RouterContext";
import { api } from "../services/api";
import { TargetIcon } from "./Icons";

const BUCKETS = [
  { id: "0-5", label: "0–5 runs", hint: "Tight over" },
  { id: "6-10", label: "6–10 runs", hint: "Steady over" },
  { id: "11+", label: "11+ runs", hint: "Big over" },
];

export default function PredictionPanel({ match, lastOverResult, onPredicted }) {
  const { isAuthenticated } = useAuth();
  const [selectedBucket, setSelectedBucket] = useState("6-10");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [history, setHistory] = useState([]);
  const [summary, setSummary] = useState(null);

  const matchId = match?.id;
  const matchCycle = match?.cycle;
  const openWindow = match?.openPredictionWindow || null;

  const loadMyHistory = useCallback(async () => {
    if (!isAuthenticated || !matchId) return;
    try {
      const data = await api.getMyPredictions(matchId);
      setHistory(data.history || []);
      setSummary(data.summary || null);
    } catch {
      // ignore background fetch error
    }
  }, [isAuthenticated, matchId]);

  useEffect(() => {
    if (!isAuthenticated || !matchId) return undefined;
    let active = true;
    api
      .getMyPredictions(matchId)
      .then((data) => {
        if (!active) return;
        setHistory(data.history || []);
        setSummary(data.summary || null);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isAuthenticated, matchId, lastOverResult, matchCycle]);

  const alreadyPredictedForOpen = openWindow
    ? history.find(
        (p) => p.innings === openWindow.innings && p.over === openWindow.over
      )
    : null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!openWindow) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await api.submitPrediction(match.id, {
        innings: openWindow.innings,
        over: openWindow.over,
        bucket: selectedBucket,
      });
      setFeedback({
        type: "success",
        text: `Locked ${selectedBucket} runs for ${openWindow.label}.`,
      });
      await loadMyHistory();
      onPredicted?.();
    } catch (err) {
      setFeedback({ type: "error", text: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="card" aria-label="Next over prediction">
      <div className="card-header">
        <div>
          <h2 className="card-title">
            <TargetIcon size={17} /> Next Over Prediction
          </h2>
          <p className="card-subtitle">
            Exact: 10 pts &bull; Adjacent: 3 pts &bull; Miss: 0 pts
          </p>
        </div>
        {summary?.totalPoints !== undefined && isAuthenticated && (
          <span className="tag ai tabular">{summary.totalPoints} pts</span>
        )}
      </div>

      <div className="card-body">
        {lastOverResult && (
          <div className="alert alert-info" style={{ marginBottom: 14 }}>
            Over {lastOverResult.over} (Inn {lastOverResult.innings}) finished with{" "}
            <strong>{lastOverResult.actualRuns} runs</strong> (bucket{" "}
            <strong>{lastOverResult.actualBucket}</strong>). Leaderboard updated!
          </div>
        )}

        {!isAuthenticated ? (
          <div className="state-box" style={{ padding: "18px 8px" }}>
            <p style={{ margin: "0 0 12px" }}>
              Sign in to lock your next-over prediction and climb the leaderboard.
            </p>
            <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
              <Link to="/login" className="btn btn-primary btn-sm">
                Log in
              </Link>
              <Link to="/signup" className="btn btn-secondary btn-sm">
                Sign up
              </Link>
            </div>
          </div>
        ) : !openWindow ? (
          <div className="alert alert-warning" style={{ marginBottom: 0 }}>
            No over is currently open for predictions. Waiting for the next innings or cycle.
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: "0.86rem", fontWeight: 700 }}>
                Predict: <span style={{ color: "var(--accent)" }}>{openWindow.label}</span>
              </span>
              {alreadyPredictedForOpen ? (
                <span className="tag fallback">Locked: {alreadyPredictedForOpen.bucket}</span>
              ) : (
                <span className="tag">Open until ball 1</span>
              )}
            </div>

            <div className="bucket-grid" role="radiogroup" aria-label="Prediction run buckets">
              {BUCKETS.map((b) => {
                const isSelected = alreadyPredictedForOpen
                  ? alreadyPredictedForOpen.bucket === b.id
                  : selectedBucket === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    disabled={Boolean(alreadyPredictedForOpen) || submitting}
                    className={`bucket-btn ${isSelected ? "selected" : ""}`}
                    onClick={() => setSelectedBucket(b.id)}
                  >
                    <strong>{b.id}</strong>
                    <span>{b.hint}</span>
                  </button>
                );
              })}
            </div>

            {feedback && (
              <div className={`alert alert-${feedback.type}`} role="alert">
                {feedback.text}
              </div>
            )}

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: "100%" }}
              disabled={Boolean(alreadyPredictedForOpen) || submitting}
            >
              {alreadyPredictedForOpen
                ? `Prediction locked (${alreadyPredictedForOpen.bucket})`
                : submitting
                  ? "Locking prediction..."
                  : `Lock "${selectedBucket}" for Over ${openWindow.over}`}
            </button>
          </form>
        )}

        {isAuthenticated && history.length > 0 && (
          <div style={{ marginTop: 18 }}>
            <h3 style={{ margin: "0 0 8px", fontSize: "0.84rem", color: "var(--text-secondary)" }}>
              Your Prediction History
            </h3>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Over</th>
                    <th>Pick</th>
                    <th>Actual</th>
                    <th className="num">Pts</th>
                  </tr>
                </thead>
                <tbody>
                  {history.slice(0, 6).map((p) => (
                    <tr key={p.id}>
                      <td className="tabular">I{p.innings} O{p.over}</td>
                      <td><strong>{p.bucket}</strong></td>
                      <td>
                        {p.status === "scored" ? (
                          <span>
                            {p.actualRuns} ({p.actualBucket})
                          </span>
                        ) : (
                          <span className="tag">Pending</span>
                        )}
                      </td>
                      <td className="num">
                        {p.status === "scored" ? (
                          <strong
                            style={{
                              color:
                                p.points === 10
                                  ? "var(--accent)"
                                  : p.points === 3
                                    ? "var(--extra-amber)"
                                    : "var(--text-muted)",
                            }}
                          >
                            +{p.points}
                          </strong>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
