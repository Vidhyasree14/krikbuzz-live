import { useEffect, useState } from "react";
import { Link } from "../context/RouterContext";
import { api } from "../services/api";
import {
  BoltIcon,
  ChatIcon,
  SparkleIcon,
  TargetIcon,
  TrophyIcon,
  ShieldIcon,
} from "../components/Icons";

const FEATURES = [
  {
    icon: BoltIcon,
    title: "Raw WebSocket Streaming",
    desc: "Sub-second ball-by-ball updates over ws with monotonic sequence numbers, auto-reconnect, and zero-loss replay.",
  },
  {
    icon: SparkleIcon,
    title: "Grounded Match AI",
    desc: "Asynchronous commentary and an Ask Match AI assistant strictly grounded in live match facts—never invented stats.",
  },
  {
    icon: TargetIcon,
    title: "Next-Over Predictions",
    desc: "Pick 0–5, 6–10, or 11+ runs before each over starts. Backend-enforced locking with 10/3/0 scoring.",
  },
  {
    icon: TrophyIcon,
    title: "Real-Time Leaderboard",
    desc: "Rankings update automatically after every completed over across all competing fans.",
  },
  {
    icon: ChatIcon,
    title: "Moderated Fan Chat",
    desc: "Live match room with 5 msgs / 10s rate limiting and pre-broadcast AI/rule moderation (HTTP 422 on abuse).",
  },
  {
    icon: ShieldIcon,
    title: "Role-Based Controls",
    desc: "JWT authentication with bcryptjs hashing and server-verified admin simulation endpoints.",
  },
];

export default function LandingPage() {
  const [liveMatch, setLiveMatch] = useState(null);
  const [loadErr, setLoadErr] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await api.getMatch("demo");
        if (active) {
          setLiveMatch(res.match);
          setLoadErr(false);
        }
      } catch {
        if (active) setLoadErr(true);
      }
    }
    load();
    const timer = setInterval(load, 4000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  return (
    <div>
      <section className="hero">
        <div>
          <div className="hero-eyebrow">
            <span className="pulse-dot green" />
            Real-Time Broadcast Experience
          </div>
          <h1>
            Every ball, live. <span>Smarter</span> with grounded AI.
          </h1>
          <p className="hero-desc">
            Follow live cricket with WebSocket ball-by-ball updates, full scorecards, next-over
            prediction battles, moderated fan chat, and an AI match assistant that answers strictly
            from real match data.
          </p>
          <div className="hero-cta">
            <Link to="/matches/demo" className="btn btn-primary btn-lg">
              Enter Live Match Centre
            </Link>
            <Link to="/matches" className="btn btn-secondary btn-lg">
              Browse Live Matches
            </Link>
          </div>
          <div className="hero-meta">
            <span>✓ WebSocket Replay</span>
            <span>✓ Zero Mock Scores</span>
            <span>✓ JWT + Role Auth</span>
          </div>
        </div>

        <div className="hero-preview-card" aria-label="Live demo match preview">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
            <span className="live-badge">
              <span className="pulse-dot" />
              DEMO LIVE
            </span>
            <span className="tag tabular">
              {liveMatch ? `Seq #${liveMatch.lastSeq}` : "Connecting..."}
            </span>
          </div>

          {liveMatch ? (
            <>
              <div style={{ fontSize: "0.86rem", color: "var(--text-muted)", marginBottom: 8 }}>
                {liveMatch.title} &bull; {liveMatch.format}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 14 }}>
                <div
                  className="team-logo"
                  style={{
                    background:
                      liveMatch.currentInningsNumber === 1
                        ? liveMatch.teams.home.color
                        : liveMatch.teams.away.color,
                  }}
                >
                  {liveMatch.currentInningsNumber === 1
                    ? liveMatch.teams.home.shortName
                    : liveMatch.teams.away.shortName}
                </div>
                <div>
                  <div className="score-big tabular" style={{ fontSize: "2.4rem" }}>
                    {liveMatch.score}/{liveMatch.wickets}
                  </div>
                  <div style={{ color: "var(--text-secondary)", fontSize: "0.9rem" }} className="tabular">
                    {liveMatch.overs}/{liveMatch.oversPerInnings} ov &bull; CRR{" "}
                    {liveMatch.currentRunRate.toFixed(2)}
                  </div>
                </div>
              </div>
              <p style={{ margin: "0 0 18px", color: "#86efac", fontSize: "0.88rem", fontWeight: 600 }}>
                {liveMatch.statusText}
              </p>
              <Link to="/matches/demo" className="btn btn-primary" style={{ width: "100%" }}>
                Watch Ball-by-Ball Stream →
              </Link>
            </>
          ) : loadErr ? (
            <div className="alert alert-warning" style={{ marginBottom: 0 }}>
              Backend server is not reachable yet. Start the Express server on port 5000 to stream
              the live demo match.
            </div>
          ) : (
            <div className="state-box" style={{ padding: "24px 0" }}>
              <div className="spinner" />
              Fetching live demo snapshot...
            </div>
          )}
        </div>
      </section>

      <section aria-label="Platform features">
        <div className="features-grid">
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <article key={f.title} className="feature-card">
                <div className="feature-icon">
                  <Icon size={20} />
                </div>
                <h3>{f.title}</h3>
                <p>{f.desc}</p>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
