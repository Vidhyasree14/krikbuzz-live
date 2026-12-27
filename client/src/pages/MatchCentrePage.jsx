import { useState } from "react";
import { useLiveMatch } from "../hooks/useLiveMatch";
import { useAuth } from "../context/AuthContext";
import ScoreboardHeader from "../components/ScoreboardHeader";
import CommentaryPanel from "../components/CommentaryPanel";
import ScorecardPanel from "../components/ScorecardPanel";
import PredictionPanel from "../components/PredictionPanel";
import LeaderboardPanel from "../components/LeaderboardPanel";
import LiveChatPanel from "../components/LiveChatPanel";
import AskMatchPanel from "../components/AskMatchPanel";
import AdminControlsPanel from "../components/AdminControlsPanel";

export default function MatchCentrePage({ matchId = "demo" }) {
  const { isAdmin } = useAuth();
  const [activeTab, setActiveTab] = useState("commentary");
  const {
    match,
    balls,
    commentaryBySeq,
    chatMessages,
    leaderboard,
    lastOverResult,
    loading,
    error,
    wsStatus,
    wsMeta,
    replayNotice,
    flashBallSeq,
    refreshMatch,
    refreshLeaderboard,
    forceResync,
  } = useLiveMatch(matchId);

  if (loading) {
    return (
      <div className="card state-box" style={{ marginTop: 24 }}>
        <div className="spinner" />
        Connecting to live match centre...
      </div>
    );
  }

  if (error || !match) {
    return (
      <div className="card card-body" style={{ marginTop: 24 }}>
        <div className="alert alert-error" role="alert">
          {error || `Match '${matchId}' could not be loaded.`}
        </div>
        <button type="button" className="btn btn-secondary" onClick={forceResync}>
          Retry
        </button>
      </div>
    );
  }

  return (
    <div>
      <ScoreboardHeader
        match={match}
        balls={balls}
        wsStatus={wsStatus}
        wsMeta={wsMeta}
        replayNotice={replayNotice}
        flashBallSeq={flashBallSeq}
        onResync={forceResync}
      />

      {isAdmin && (
        <div style={{ marginBottom: 20 }}>
          <AdminControlsPanel match={match} onUpdated={() => refreshMatch()} />
        </div>
      )}

      <div className="match-layout">
        <div className="stack">
          <div className="tabs" role="tablist" aria-label="Match centre views">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "commentary"}
              className={`tab-btn ${activeTab === "commentary" ? "active" : ""}`}
              onClick={() => setActiveTab("commentary")}
            >
              Commentary
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "scorecard"}
              className={`tab-btn ${activeTab === "scorecard" ? "active" : ""}`}
              onClick={() => setActiveTab("scorecard")}
            >
              Full Scorecard
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "ask"}
              className={`tab-btn ${activeTab === "ask" ? "active" : ""}`}
              onClick={() => setActiveTab("ask")}
            >
              Ask Match AI
            </button>
          </div>

          {activeTab === "commentary" && (
            <CommentaryPanel balls={balls} commentaryBySeq={commentaryBySeq} />
          )}
          {activeTab === "scorecard" && <ScorecardPanel match={match} />}
          {activeTab === "ask" && <AskMatchPanel matchId={matchId} />}

          {/* Keep Ask Match AI readily accessible below commentary on desktop too */}
          {activeTab !== "ask" && <AskMatchPanel matchId={matchId} />}
        </div>

        <aside className="stack" aria-label="Interactive fan widgets">
          <PredictionPanel
            match={match}
            lastOverResult={lastOverResult}
            onPredicted={refreshLeaderboard}
          />
          <LeaderboardPanel leaderboard={leaderboard} compact />
          <LiveChatPanel matchId={matchId} messages={chatMessages} />
        </aside>
      </div>
    </div>
  );
}
