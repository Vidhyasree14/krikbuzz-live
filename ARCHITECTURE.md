# Krikbuzz Live — Architecture Guide

## 1. High-Level Architecture

Krikbuzz Live uses a decoupled client-server architecture with a layered Express + raw WebSocket backend backed by **MongoDB Atlas (Mongoose 9)** and a React + Vite single-page frontend.

```text
┌───────────────────────────┐        HTTP/REST (/api/*)        ┌─────────────────────────────────┐
│   React + Vite Frontend   │ ───────────────────────────────▶ │     Express 5 HTTP Server       │
│  - MatchCentrePage        │                                  │  - Routes / Controllers         │
│  - useLiveMatch hook      │ ◀─────────────────────────────── │  - Auth & Role Middleware (JWT) │
│  - api.js & wsClient.js   │        JSON Responses            │  - Error Handler                │
│                           │                                  └───────────────┬─────────────────┘
│  (Auto-reconnect +        │        WebSocket (/ws?matchId&since)             │
│   lastSeq deduplication)  │ ◀═══════════════════════════════                 ▼
└───────────────────────────┘   ball / commentary / chat /     ┌─────────────────────────────────┐
                                leaderboard / match_state      │         Domain Services         │
                                                               │  - CricketEngine (pure logic)   │
                                                               │  - MatchSimulator (3s loop,     │
                                                               │    per-match async mutex)       │
                                                               │  - PredictionService (10/3/0)   │
                                                               │  - ChatService + Moderation     │
                                                               │  - CommentaryService (async)    │
                                                               │  - AskMatchService (grounded)   │
                                                               │  - AIProvider (modular)         │
                                                               └───────────────┬─────────────────┘
                                                                               ▼
                                                               ┌─────────────────────────────────┐
                                                               │  MongoDB-Backed Repositories    │
                                                               │  - UserRepository               │
                                                               │  - MatchRepository              │
                                                               │  - PredictionRepository         │
                                                               │  - ChatRepository               │
                                                               │  - CommentaryRepository         │
                                                               └───────────────┬─────────────────┘
                                                                               ▼
                                                               ┌─────────────────────────────────┐
                                                               │    MongoDB Atlas (Mongoose 9)   │
                                                               │  users • matches • balls •      │
                                                               │  predictions • chat_messages •  │
                                                               │  commentaries                   │
                                                               └─────────────────────────────────┘
```

---

## 2. Database Connection & Collections

Connection management lives in `server/config/database.js`:

- Reads `process.env.MONGODB_URI` (via `env.mongodbUri`).
- Connects **before** calling `createKrikbuzzServer()` and `httpServer.listen()` in `server/server.js`.
- Masks credentials in any error string before throwing or logging.
- Exposes `connectDatabase`, `disconnectDatabase`, `isDatabaseConnected`, and `getConnectionState` (reported via `GET /api/health`).

### Collections & Indexes

| Model / Collection | Key Indexes | Purpose |
| --- | --- | --- |
| `User` (`users`) | `id` (unique), `email` (unique) | Accounts with `bcryptjs` `passwordHash` and `role` (`fan` \| `admin`) |
| `Match` (`matches`) | `id` (unique), `status` | Live match snapshot, innings state, and persisted `seqCounter` |
| `Ball` (`balls`) | `{ matchId: 1, seq: 1 }` (unique), `{ matchId: 1, timestamp: -1 }` | Ordered ball-by-ball event log for replay across restarts |
| `Prediction` (`predictions`) | `id` (unique), `{ matchId: 1, userId: 1, innings: 1, over: 1 }` (unique), `{ matchId: 1, innings: 1, over: 1, status: 1 }`, `{ matchId: 1, userId: 1, innings: -1, over: -1 }` | One locked prediction per fan per match/innings/over |
| `ChatMessage` (`chat_messages`) | `id` (unique), `{ matchId: 1, timestamp: -1 }`, `{ userId: 1, timestamp: -1 }` | Moderated chat history + persistent rolling rate-limit queries |
| `Commentary` (`commentaries`) | `{ matchId: 1, seq: 1 }` (unique) | Async AI/fallback commentary per delivery |

---

## 3. Persistence-Before-Broadcast & Restart Safety

1. **Idempotent Demo Match Seeding**:
   - `MatchSimulator.initDemoMatch()` uses `Match.findOneAndUpdate({ id: "demo" }, { $setOnInsert: seedState }, { upsert: true })` so restarts or concurrent startups never create duplicate `demo` matches.
   - Reconciles `match.seqCounter = Math.max(match.seqCounter, highestBallSeq)` to recover cleanly if a prior crash occurred between inserting a `Ball` and saving `Match`.
2. **Per-Match Async Serialization**:
   - `MatchSimulator._withMatchLock(matchId, fn)` serializes deliveries and resets per match so concurrent ticks or admin calls cannot emit duplicate sequences.
   - `inFlightTicks` prevents overlapping `setInterval` ticks when MongoDB Atlas latency spikes.
3. **Write-Before-Broadcast Guarantee**:
   - Every delivery writes the `Ball` document and updated `Match` document to MongoDB **first**.
   - Only after MongoDB confirms persistence does the simulator broadcast the ball event over WebSockets and queue async commentary.
4. **Monotonic Sequence Across Resets & Restarts**:
   - `resetMatch()` increments `cycle` and resets scores/overs/wickets while preserving `seqCounter = Math.max(prev.seqCounter, highestBallSeq)`, so connected WebSocket clients never discard new balls as stale duplicates.

---

## 4. WebSocket Replay-to-Live Transition (`server/sockets/wsServer.js`)

Endpoint: `/ws?matchId=<id>&since=<seq>` (raw `ws` library).

1. On connection, the server registers the client entry in `state: "replaying"` with `lastSentSeq = since` **synchronously before any `await`**.
2. Validates match existence in MongoDB (`getMatch`).
3. Fetches missed persisted balls (`seq > since`, sorted ascending) and missed commentary from MongoDB.
4. Any live event arriving while MongoDB replay queries are in flight is buffered in `pendingQueue` / `pendingMisc`.
5. Sends missed balls in order, then sorts and flushes `pendingQueue` skipping any event with `seq <= lastSentSeq`.
6. Flushes `pendingMisc`, transitions to `state: "live"`, and emits `{ type: "replay_complete", replayedCount, lastSeq }`.

Client resilience (`client/src/services/wsClient.js`):
- Maintains `lastSeq` and a bounded `seenSeqs` set for strict deduplication.
- Auto-reconnects with exponential backoff (`1s` → `10s`) passing the latest `lastSeq` in the query string.

---

## 5. Auth, Predictions, Chat & AI Flows

- **Auth (`authService.js`, `middleware/auth.js`)**: `bcryptjs` (10 salt rounds), JWT tokens signed with `env.jwtSecret`, server-side `authenticate` (DB lookup via `userRepository.findById`) and `requireRole("admin")` on `POST /api/matches/:id/simulate`.
- **Cricket Engine (`cricketEngine.js`)**: Pure scoring functions (legal balls vs wides/no-balls, byes/leg-byes, strike rotation, CRR/RRR, innings transitions, scorecard serialization).
- **Predictions (`predictionService.js`)**: Backend locking when over starts (`409`), DB unique index duplicate prevention (`409`), automatic `10`/`3`/`0` scoring on over completion, WebSocket `leaderboard_update`.
- **Chat (`chatService.js`, `moderationService.js`)**: Rolling `5` messages / `10s` rate limit queried from indexed MongoDB timestamps (`429`), pre-broadcast moderation (`422`, rejected messages are never persisted or broadcast).
- **AI Commentary (`commentaryService.js`) & Ask Match AI (`askMatchService.js`)**: Modular `AIProvider` (`openai` / `gemini` / clearly labelled `deterministic-fallback`). Commentary persists asynchronously in `commentaries` without delaying live score delivery. Ask Match answers strictly from the persisted MongoDB match snapshot and recent `Ball` records.
