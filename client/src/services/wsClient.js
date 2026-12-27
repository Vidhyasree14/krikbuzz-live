/**
 * Resilient raw WebSocket client for `/ws?matchId=<id>&since=<seq>`.
 *
 * - Tracks `lastSeq` across reconnects to request ordered replay of missed balls.
 * - Deduplicates ball events (`seq <= lastSeq`) so replay-to-live never duplicates.
 * - Automatically reconnects with exponential backoff on disconnect/error.
 */

function resolveWsUrl(matchId, sinceSeq) {
  const configured = (import.meta.env.VITE_WS_BASE_URL || "").replace(/\/$/, "");
  if (configured) {
    return `${configured}/ws?matchId=${encodeURIComponent(matchId)}&since=${encodeURIComponent(sinceSeq)}`;
  }
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/ws?matchId=${encodeURIComponent(matchId)}&since=${encodeURIComponent(sinceSeq)}`;
}

export class MatchWebSocketClient {
  constructor(matchId, handlers = {}) {
    this.matchId = matchId;
    this.handlers = handlers;
    this.ws = null;
    this.lastSeq = Number(handlers.initialSeq) || 0;
    this.seenSeqs = new Set();
    this.reconnectAttempt = 0;
    this.reconnectTimer = null;
    this.heartbeatTimer = null;
    this.manuallyClosed = false;
  }

  connect() {
    this.manuallyClosed = false;
    this._clearTimers();
    this._setStatus(this.reconnectAttempt > 0 ? "reconnecting" : "connecting");

    const url = resolveWsUrl(this.matchId, this.lastSeq);
    let socket;
    try {
      socket = new WebSocket(url);
    } catch (err) {
      this._handleError(err);
      this._scheduleReconnect();
      return;
    }

    this.ws = socket;

    socket.onopen = () => {
      this.reconnectAttempt = 0;
      this._setStatus("connected");
      this.heartbeatTimer = setInterval(() => {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ type: "ping" }));
        }
      }, 25000);
    };

    socket.onmessage = (event) => {
      let data;
      try {
        data = JSON.parse(event.data);
      } catch {
        return;
      }

      if (!data || !data.type) return;

      if (data.type === "ball") {
        // Strict deduplication and monotonic sequence tracking
        if (this.seenSeqs.has(data.seq) || data.seq <= this.lastSeq) {
          return;
        }
        this.seenSeqs.add(data.seq);
        this.lastSeq = data.seq;
        // Bound seen set memory while retaining recent sequences
        if (this.seenSeqs.size > 500) {
          const oldest = this.seenSeqs.values().next().value;
          this.seenSeqs.delete(oldest);
        }
        this.handlers.onBall?.(data);
        return;
      }

      if (data.type === "replay_complete") {
        if (typeof data.lastSeq === "number" && data.lastSeq > this.lastSeq) {
          this.lastSeq = data.lastSeq;
        }
        this.handlers.onReplayComplete?.(data);
        return;
      }

      if (data.type === "commentary") {
        this.handlers.onCommentary?.(data);
        return;
      }

      if (data.type === "chat") {
        this.handlers.onChat?.(data.message);
        return;
      }

      if (data.type === "leaderboard_update") {
        this.handlers.onLeaderboardUpdate?.(data);
        return;
      }

      if (data.type === "match_state") {
        this.handlers.onMatchState?.(data.match);
        return;
      }

      if (data.type === "match_reset") {
        this.seenSeqs.clear();
        if (data.match?.lastSeq > this.lastSeq) {
          this.lastSeq = data.match.lastSeq;
        }
        this.handlers.onMatchReset?.(data);
        return;
      }

      if (data.type === "error") {
        this.handlers.onError?.(data);
      }
    };

    socket.onerror = () => {
      this._handleError(new Error("WebSocket connection error."));
    };

    socket.onclose = () => {
      this._clearHeartbeat();
      if (!this.manuallyClosed) {
        this._setStatus("reconnecting");
        this._scheduleReconnect();
      } else {
        this._setStatus("disconnected");
      }
    };
  }

  disconnect() {
    this.manuallyClosed = true;
    this._clearTimers();
    if (this.ws) {
      try {
        this.ws.close(1000, "Client disconnecting");
      } catch {
        // ignore close errors
      }
      this.ws = null;
    }
    this._setStatus("disconnected");
  }

  _setStatus(status) {
    this.handlers.onStatusChange?.(status, {
      attempt: this.reconnectAttempt,
      lastSeq: this.lastSeq,
    });
  }

  _handleError(err) {
    this.handlers.onError?.(err);
  }

  _scheduleReconnect() {
    if (this.manuallyClosed) return;
    this.reconnectAttempt += 1;
    const delayMs = Math.min(10000, 1000 * Math.pow(1.6, this.reconnectAttempt - 1));
    this.reconnectTimer = setTimeout(() => {
      this.connect();
    }, delayMs);
  }

  _clearHeartbeat() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  _clearTimers() {
    this._clearHeartbeat();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }
}
