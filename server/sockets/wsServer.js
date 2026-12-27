const { WebSocketServer, WebSocket } = require("ws");
const { URL } = require("url");

/**
 * Raw `ws` WebSocket server mounted at `/ws?matchId=<id>&since=<seq>`.
 *
 * Guarantees:
 * - Ordered replay of all persisted missed ball events (`seq > since`) from MongoDB
 *   before streaming live events.
 * - Zero lost events and zero duplicate events during the async replay-to-live transition.
 * - Separate broadcast channels for `ball`, `commentary`, `chat`, `leaderboard_update`,
 *   `match_state`, and `match_reset` so commentary never blocks score updates.
 */
class MatchWebSocketServer {
  constructor(server, matchRepository, commentaryRepository) {
    this.matchRepository = matchRepository;
    this.commentaryRepository = commentaryRepository;
    this.clientsByMatch = new Map(); // matchId -> Set<ClientEntry>

    this.wss = new WebSocketServer({
      server,
      path: "/ws",
    });

    this.wss.on("connection", (ws, req) => {
      this._handleConnection(ws, req).catch((err) => {
        console.error("[WS] Connection setup error:", err.message);
        try {
          ws.close(1011, "Internal server error");
        } catch {
          // ignore
        }
      });
    });

    // Periodic heartbeat to drop stale connections gracefully
    this.heartbeatInterval = setInterval(() => {
      for (const ws of this.wss.clients) {
        if (ws.isAlive === false) {
          ws.terminate();
          continue;
        }
        ws.isAlive = false;
        try {
          ws.ping();
        } catch {
          ws.terminate();
        }
      }
    }, 30000);

    if (typeof this.heartbeatInterval.unref === "function") {
      this.heartbeatInterval.unref();
    }
  }

  _safeSend(ws, payload) {
    if (ws.readyState !== WebSocket.OPEN) return false;
    try {
      ws.send(JSON.stringify(payload));
      return true;
    } catch (err) {
      console.error("[WS] Failed to send payload:", err.message);
      return false;
    }
  }

  async _handleConnection(ws, req) {
    ws.isAlive = true;
    ws.on("pong", () => {
      ws.isAlive = true;
    });

    let parsedUrl;
    try {
      parsedUrl = new URL(req.url || "/ws", "http://localhost");
    } catch {
      ws.close(1008, "Invalid WebSocket URL");
      return;
    }

    const matchId = parsedUrl.searchParams.get("matchId") || "demo";
    const sinceParam = parsedUrl.searchParams.get("since");
    const parsedSince = Number(sinceParam);
    const sinceSeq =
      sinceParam !== null && Number.isFinite(parsedSince) && parsedSince >= 0
        ? Math.floor(parsedSince)
        : 0;

    // Register client entry in `replaying` state synchronously BEFORE any await
    // so live events broadcast during MongoDB replay queries are buffered safely.
    const entry = {
      ws,
      matchId,
      state: "replaying",
      lastSentSeq: sinceSeq,
      pendingQueue: [],
      pendingMisc: [],
    };

    if (!this.clientsByMatch.has(matchId)) {
      this.clientsByMatch.set(matchId, new Set());
    }
    this.clientsByMatch.get(matchId).add(entry);

    ws.on("close", () => this._removeClient(entry));
    ws.on("error", (err) => {
      console.error(`[WS] Client error on match=${matchId}:`, err.message);
      this._removeClient(entry);
    });

    ws.on("message", (raw) => {
      try {
        const msg = JSON.parse(String(raw));
        if (msg && msg.type === "ping") {
          this._safeSend(ws, { type: "pong", timestamp: new Date().toISOString() });
        }
      } catch {
        // Ignore malformed client frames without dropping live score stream
      }
    });

    const match = await this.matchRepository.getMatch(matchId);
    if (!match) {
      this._removeClient(entry);
      this._safeSend(ws, {
        type: "error",
        code: "MATCH_NOT_FOUND",
        message: `Match '${matchId}' not found.`,
      });
      ws.close(1008, "Match not found");
      return;
    }

    await this._replayAndPromote(entry, sinceSeq);
  }

  async _replayAndPromote(entry, sinceSeq) {
    // 1. Read persisted missed ball events strictly ordered by `seq > sinceSeq`.
    const missedBalls = await this.matchRepository.getBallsSince(entry.matchId, sinceSeq);
    missedBalls.sort((a, b) => a.seq - b.seq);

    if (entry.ws.readyState !== WebSocket.OPEN) {
      this._removeClient(entry);
      return;
    }

    for (const ball of missedBalls) {
      if (ball.seq > entry.lastSentSeq) {
        this._safeSend(entry.ws, ball);
        entry.lastSentSeq = ball.seq;
      }
    }

    // 2. Also replay persisted commentary for missed balls.
    if (this.commentaryRepository) {
      const missedCommentary = await this.commentaryRepository.listSince(
        entry.matchId,
        sinceSeq
      );
      for (const item of missedCommentary) {
        this._safeSend(entry.ws, item);
      }
    }

    // 3. Flush any live ball events buffered while MongoDB replay ran (deduplicated).
    entry.pendingQueue.sort((a, b) => a.seq - b.seq);
    for (const ball of entry.pendingQueue) {
      if (ball.seq > entry.lastSentSeq) {
        this._safeSend(entry.ws, ball);
        entry.lastSentSeq = ball.seq;
      }
    }
    entry.pendingQueue = [];

    // 4. Flush buffered non-ball events (commentary, chat, leaderboard updates).
    for (const payload of entry.pendingMisc) {
      this._safeSend(entry.ws, payload);
    }
    entry.pendingMisc = [];

    // 5. Promote connection to live mode and emit replay_complete marker.
    entry.state = "live";
    this._safeSend(entry.ws, {
      type: "replay_complete",
      matchId: entry.matchId,
      replayedCount: missedBalls.length,
      lastSeq: entry.lastSentSeq,
      timestamp: new Date().toISOString(),
    });
  }

  _removeClient(entry) {
    const set = this.clientsByMatch.get(entry.matchId);
    if (!set) return;
    set.delete(entry);
    if (set.size === 0) {
      this.clientsByMatch.delete(entry.matchId);
    }
  }

  broadcastBall(matchId, ballEvent) {
    const set = this.clientsByMatch.get(matchId);
    if (!set || set.size === 0) return;

    for (const entry of set) {
      if (entry.state === "replaying") {
        entry.pendingQueue.push(ballEvent);
        continue;
      }
      if (ballEvent.seq > entry.lastSentSeq) {
        const sent = this._safeSend(entry.ws, ballEvent);
        if (sent) {
          entry.lastSentSeq = ballEvent.seq;
        }
      }
    }
  }

  broadcastEvent(matchId, payload) {
    const set = this.clientsByMatch.get(matchId);
    if (!set || set.size === 0) return;

    for (const entry of set) {
      if (entry.state === "replaying") {
        entry.pendingMisc.push(payload);
        continue;
      }
      this._safeSend(entry.ws, payload);
    }
  }

  getConnectedCount(matchId) {
    if (matchId) {
      return this.clientsByMatch.get(matchId)?.size || 0;
    }
    let total = 0;
    for (const set of this.clientsByMatch.values()) {
      total += set.size;
    }
    return total;
  }

  close() {
    clearInterval(this.heartbeatInterval);
    for (const ws of this.wss.clients) {
      try {
        ws.terminate();
      } catch {
        // ignore close errors
      }
    }
    return new Promise((resolve) => {
      this.wss.close(() => resolve());
    });
  }
}

module.exports = MatchWebSocketServer;
