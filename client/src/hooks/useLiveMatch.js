import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../services/api";
import { MatchWebSocketClient } from "../services/wsClient";

/**
 * Custom hook encapsulating live match state, initial snapshot hydration,
 * raw WebSocket connection with auto-reconnect and sequence-ordered replay,
 * commentary, chat, and leaderboard updates.
 */
export function useLiveMatch(matchId) {
  const [match, setMatch] = useState(null);
  const [balls, setBalls] = useState([]);
  const [commentaryBySeq, setCommentaryBySeq] = useState({});
  const [chatMessages, setChatMessages] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [lastOverResult, setLastOverResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [wsStatus, setWsStatus] = useState("connecting");
  const [wsMeta, setWsMeta] = useState({ attempt: 0, lastSeq: 0 });
  const [replayNotice, setReplayNotice] = useState(null);
  const [flashBallSeq, setFlashBallSeq] = useState(null);

  const clientRef = useRef(null);
  const lastSeqRef = useRef(0);

  const refreshLeaderboard = useCallback(async () => {
    try {
      const data = await api.getLeaderboard(matchId);
      setLeaderboard(data.leaderboard || []);
    } catch {
      // non-fatal background refresh
    }
  }, [matchId]);

  const refreshMatch = useCallback(async () => {
    try {
      const data = await api.getMatch(matchId);
      setMatch(data.match);
      if (data.match?.lastSeq > lastSeqRef.current) {
        lastSeqRef.current = data.match.lastSeq;
      }
    } catch (err) {
      setError(err.message);
    }
  }, [matchId]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setBalls([]);
    setCommentaryBySeq({});
    setChatMessages([]);
    setLastOverResult(null);
    lastSeqRef.current = 0;

    async function bootstrap() {
      try {
        const [matchRes, ballsRes, commRes, chatRes, lbRes] = await Promise.all([
          api.getMatch(matchId),
          api.getBallsSince(matchId, 0),
          api.getCommentarySince(matchId, 0),
          api.getChatMessages(matchId),
          api.getLeaderboard(matchId),
        ]);

        if (!active) return;

        setMatch(matchRes.match);
        const initialBalls = ballsRes.balls || [];
        setBalls(initialBalls);

        const commMap = {};
        for (const entry of commRes.commentary || []) {
          commMap[entry.seq] = entry;
        }
        setCommentaryBySeq(commMap);
        setChatMessages(chatRes.messages || []);
        setLeaderboard(lbRes.leaderboard || []);

        const maxSeq = initialBalls.length
          ? initialBalls[initialBalls.length - 1].seq
          : matchRes.match?.lastSeq || 0;
        lastSeqRef.current = maxSeq;
        setLoading(false);

        // Open raw WebSocket starting from `maxSeq` to receive only new or missed deliveries
        const wsClient = new MatchWebSocketClient(matchId, {
          initialSeq: maxSeq,
          onStatusChange: (status, meta) => {
            if (!active) return;
            setWsStatus(status);
            setWsMeta(meta);
          },
          onBall: (ballEvent) => {
            if (!active) return;
            lastSeqRef.current = Math.max(lastSeqRef.current, ballEvent.seq);
            setFlashBallSeq(ballEvent.seq);
            setBalls((prev) => {
              if (prev.some((b) => b.seq === ballEvent.seq)) return prev;
              return [...prev, ballEvent].sort((a, b) => a.seq - b.seq);
            });
          },
          onReplayComplete: (info) => {
            if (!active) return;
            if (info.replayedCount > 0) {
              setReplayNotice(`Synced ${info.replayedCount} missed ball${info.replayedCount === 1 ? "" : "s"}`);
              setTimeout(() => {
                if (active) setReplayNotice(null);
              }, 3500);
            }
          },
          onCommentary: (entry) => {
            if (!active) return;
            setCommentaryBySeq((prev) => ({
              ...prev,
              [entry.seq]: entry,
            }));
          },
          onChat: (msg) => {
            if (!active) return;
            setChatMessages((prev) => {
              if (prev.some((m) => m.id === msg.id)) return prev;
              return [...prev.slice(-99), msg];
            });
          },
          onLeaderboardUpdate: (payload) => {
            if (!active) return;
            setLeaderboard(payload.leaderboard || []);
            if (payload.overResult) {
              setLastOverResult(payload.overResult);
            }
          },
          onMatchState: (snapshot) => {
            if (!active || !snapshot) return;
            setMatch(snapshot);
          },
          onMatchReset: (payload) => {
            if (!active) return;
            setMatch(payload.match);
            setBalls([]);
            setCommentaryBySeq({});
            setChatMessages([]);
            setLeaderboard(payload.leaderboard || []);
            setLastOverResult(null);
            if (payload.match?.lastSeq > lastSeqRef.current) {
              lastSeqRef.current = payload.match.lastSeq;
            }
          },
        });

        clientRef.current = wsClient;
        wsClient.connect();
      } catch (err) {
        if (!active) return;
        setError(err.message || "Failed to load match data.");
        setLoading(false);
      }
    }

    bootstrap();

    return () => {
      active = false;
      if (clientRef.current) {
        clientRef.current.disconnect();
        clientRef.current = null;
      }
    };
  }, [matchId]);

  const forceResync = useCallback(() => {
    refreshMatch();
    refreshLeaderboard();
    if (clientRef.current) {
      clientRef.current.disconnect();
      clientRef.current.connect();
    }
  }, [refreshMatch, refreshLeaderboard]);

  return {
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
  };
}
