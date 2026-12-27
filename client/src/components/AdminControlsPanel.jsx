import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { api } from "../services/api";
import { ShieldIcon } from "./Icons";

const OUTCOMES = [
  { id: "dot", label: "Dot (0)" },
  { id: "single", label: "1 Run" },
  { id: "double", label: "2 Runs" },
  { id: "four", label: "Four (4)" },
  { id: "six", label: "Six (6)" },
  { id: "wicket", label: "Wicket (W)" },
  { id: "wide", label: "Wide" },
  { id: "no_ball", label: "No-ball" },
  { id: "bye", label: "Bye" },
  { id: "leg_bye", label: "Leg-bye" },
];

export default function AdminControlsPanel({ match, onUpdated }) {
  const { isAdmin } = useAuth();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [intervalMs, setIntervalMs] = useState(match?.simulation?.intervalMs || 3000);

  if (!isAdmin) return null;

  const runAction = async (payload, successMsg) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await api.simulate(match.id, payload);
      setFeedback({ type: "success", text: successMsg || `Executed ${payload.action}.` });
      onUpdated?.(res.match);
    } catch (err) {
      setFeedback({ type: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card" aria-label="Admin simulation controls">
      <div className="card-header">
        <div>
          <h2 className="card-title">
            <ShieldIcon size={17} /> Admin Match Simulator
          </h2>
          <p className="card-subtitle">
            Server-verified admin endpoint: <code>POST /api/matches/{match.id}/simulate</code>
          </p>
        </div>
        <span className={`tag ${match.simulation?.running ? "ai" : "fallback"}`}>
          {match.simulation?.running ? "Auto-Sim Running" : "Paused"}
        </span>
      </div>

      <div className="card-body stack" style={{ gap: 14 }}>
        {feedback && (
          <div className={`alert alert-${feedback.type}`} style={{ marginBottom: 0 }} role="status">
            {feedback.text}
          </div>
        )}

        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={busy}
            onClick={() => runAction({ action: "next_ball" }, "Simulated next random delivery.")}
          >
            Bowl Next Ball
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={busy}
            onClick={() => runAction({ action: "next_over" }, "Completed current over.")}
          >
            Complete Over
          </button>
          {match.simulation?.running ? (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busy}
              onClick={() => runAction({ action: "pause" }, "Auto-simulation paused.")}
            >
              Pause Auto-Sim
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busy}
              onClick={() => runAction({ action: "start" }, "Auto-simulation resumed.")}
            >
              Start Auto-Sim
            </button>
          )}
          <button
            type="button"
            className="btn btn-danger btn-sm"
            disabled={busy}
            onClick={() => runAction({ action: "reset" }, "Match reset to new demo cycle.")}
          >
            Reset Demo Match
          </button>
        </div>

        <div>
          <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginBottom: 8 }}>
            Trigger specific delivery outcome (great for live walkthroughs):
          </div>
          <div className="outcome-grid">
            {OUTCOMES.map((o) => (
              <button
                key={o.id}
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={busy}
                onClick={() =>
                  runAction(
                    { action: "next_ball", outcome: o.id },
                    `Bowled forced outcome: ${o.label}.`
                  )
                }
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <label htmlFor="sim-interval" className="form-label" style={{ margin: 0 }}>
            Tick interval:
          </label>
          <select
            id="sim-interval"
            className="select"
            style={{ width: "auto" }}
            value={intervalMs}
            onChange={(e) => setIntervalMs(Number(e.target.value))}
          >
            <option value={1500}>1.5 seconds (fast)</option>
            <option value={3000}>3.0 seconds (default)</option>
            <option value={5000}>5.0 seconds (relaxed)</option>
          </select>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={busy}
            onClick={() =>
              runAction(
                { action: "set_interval", intervalMs },
                `Simulation interval updated to ${intervalMs}ms.`
              )
            }
          >
            Apply Speed
          </button>
        </div>
      </div>
    </section>
  );
}
