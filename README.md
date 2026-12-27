# Krikbuzz Live — Real-Time Cricket Match Centre with AI

**Live Demo:** https://krikbuzz-live-nine-ebon.vercel.app

**Backend API:** https://krikbuzz-live-yxb2.onrender.com/api/health

**GitHub Repository:** https://github.com/Vidhyasree14/krikbuzz-live

A real-time cricket match centre featuring live score updates, ball-by-ball commentary, match predictions, leaderboard, live chat and AI-powered Ask Match.

> **Challenge Submission (3-line summary)**
> Krikbuzz Live is a real-time cricket match centre featuring sub-second ball-by-ball score streaming over raw WebSockets (`ws`) with monotonic sequence numbers and zero-loss ordered replay.
> Fans compete via backend-enforced next-over run predictions with live leaderboard scoring, chat in a rate-limited room protected by pre-broadcast moderation (HTTP 422), and ask questions to a strictly grounded Match AI assistant.
> Built with React, Vite, Express.js, JWT/bcryptjs role-based auth, and MongoDB Atlas via Mongoose for persistent users, matches, deliveries, predictions, chat, and AI commentary.

---

## Key Features

- **Continuous Live Match Engine (`demo`)**: Generates realistic cricket deliveries every 3 seconds (dots, 1s, 2s, 3s, 4s, 6s, wickets, wides, no-balls, byes, leg-byes) with proper legal-ball accounting, extras tracking, strike rotation, run rates, innings transitions, and automatic cycle restarts. Persists every ball and match state to MongoDB Atlas **before** broadcasting over WebSockets.
- **Raw WebSocket Streaming (`ws`)**: Mounted at `/ws?matchId=demo&since=<seq>` with monotonic sequence numbers preserved across server restarts, automatic client reconnection, duplicate-event filtering, and async replay-to-live buffering.
- **Authentication & Role Authorization**: Signup and login using `bcryptjs` password hashing and JWT bearer tokens persisted in MongoDB. Public signups always receive the `fan` role. Admin-only simulation endpoint (`POST /api/matches/:id/simulate`) is strictly enforced server-side.
- **Next-Over Predictions & Leaderboard**: Predict `0-5`, `6-10`, or `11+` runs before an over begins. One locked pick per fan per over (enforced by a compound unique MongoDB index), scored automatically on over completion (`10` exact, `3` adjacent, `0` miss).
- **Live Fan Chat with Moderation & Rate Limiting**: Real-time WebSocket chat persisted in MongoDB, capped at **5 messages per user in 10 seconds** (HTTP `429`) via indexed timestamp queries that survive restarts, with pre-broadcast moderation rejecting abusive messages with HTTP `422`.
- **Grounded AI Features**:
  - **Asynchronous Ball-by-Ball Commentary**: Runs independently after score broadcast and persists in MongoDB (`commentaries`). Clearly labelled deterministic fallback when no LLM API key is configured.
  - **Ask Match AI**: Answers match questions strictly from persisted MongoDB match state and refuses unavailable out-of-scope questions instead of inventing statistics.
- **Broadcast Dark UI**: Responsive desktop/tablet/mobile React + Vite interface with live connection indicator, full scorecard, commentary log, predictions, leaderboard, chat, Ask Match AI, and admin controls.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, Vite 8, JavaScript, custom broadcast CSS |
| Backend | Node.js (v24+), Express 5, WebSocket (`ws`) |
| Database | MongoDB Atlas with Mongoose 9 |
| Auth | `bcryptjs`, `jsonwebtoken` (JWT) |
| Config | `dotenv`, `cors` |
| Testing | Node built-in `node:test`, `node:assert/strict`, `fetch`, `ws` |

---

## Project Structure

```text
krikbuzz-live/
├── client/                  # React + Vite frontend
│   ├── src/
│   │   ├── components/      # Scoreboard, Commentary, Scorecard, Prediction, Chat, AI, Admin
│   │   ├── context/         # AuthContext, RouterContext
│   │   ├── hooks/           # useLiveMatch (REST hydration + WS replay/live sync)
│   │   ├── pages/           # Landing, Login, Signup, Matches, MatchCentre, Leaderboard, Admin
│   │   ├── services/        # api.js, wsClient.js
│   │   ├── styles/          # theme.css (dark broadcast sports theme)
│   │   └── utils/           # format helpers
│   ├── .env.example
│   └── vite.config.js       # Dev proxy for /api and /ws -> localhost:5000
├── server/                  # Express + ws + Mongoose backend
│   ├── config/              # env.js, database.js (Mongoose Atlas connection)
│   ├── controllers/         # health, auth, match, prediction, chat, ask
│   ├── middleware/          # auth (JWT + requireRole), errorHandler
│   ├── models/              # User, Match, Ball, Prediction, ChatMessage, Commentary, index, schemas
│   ├── repositories/        # MongoDB-backed repositories + interfaces.js
│   ├── routes/              # healthRoutes, authRoutes, matchRoutes
│   ├── services/            # auth, cricketEngine, matchSimulator, prediction, moderation, chat, aiProvider, commentary, askMatch
│   ├── sockets/             # wsServer.js (raw ws with async MongoDB replay-to-live buffer)
│   ├── tests/               # run.js (unit + MongoDB Atlas integration tests)
│   ├── utils/               # AppError, constants
│   ├── .env.example
│   ├── app.js               # testable async server factory
│   └── server.js            # connects MongoDB first, then starts HTTP/WS server
├── ARCHITECTURE.md
└── README.md
```

---

## Environment Variables (`server/.env`)

Required variables:
```env
PORT=5000
NODE_ENV=development
CLIENT_ORIGIN=http://localhost:5173
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster-url>/<dbname>?retryWrites=true&w=majority
JWT_SECRET=<strong-random-secret>
JWT_EXPIRES_IN=24h
```

Optional simulator, demo seed, and AI settings are documented in `server/.env.example`.

> **Security:** Never commit `server/.env` or place real secrets in `server/.env.example`. The root `.gitignore` ignores `.env` and `.env.*` while keeping `!.env.example` tracked.

---

## Installation & Local Development

### 1. Backend (port 5000)

```powershell
cd D:\Projects\krikbuzz-live\server
npm install
npm run dev
```

Startup order:
1. Connects to MongoDB Atlas via `process.env.MONGODB_URI` (fails cleanly without leaking credentials if missing/unreachable).
2. Seeds default admin and fan accounts idempotently (if missing).
3. Ensures the `demo` match exists (idempotent upsert; resumes persisted state and monotonic `seqCounter` if it already exists).
4. Starts the Express HTTP server, raw `ws` WebSocket server, and 3-second continuous match simulator.

### 2. Frontend (port 5173)

```powershell
cd D:\Projects\krikbuzz-live\client
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## Demo Login Accounts

Seeded idempotently into MongoDB on startup (passwords hashed with `bcryptjs`):

| Role | Email | Password | Capabilities |
| --- | --- | --- | --- |
| **Admin** | `admin@krikbuzz.live` | `Admin@123` | All fan features + admin match simulation controls (`POST /api/matches/:id/simulate`) |
| **Fan** | `fan@krikbuzz.live` | `Fan@123` | Predictions, leaderboard, moderated fan chat, Ask Match AI |

---

## Running Tests & Build Checks

```powershell
# Backend unit + MongoDB Atlas integration suite
# Uses an isolated `krikbuzz_live_test` database on your configured cluster and drops it after completion.
cd D:\Projects\krikbuzz-live\server
npm test

# Frontend build & lint
cd D:\Projects\krikbuzz-live\client
npm run build
npm run lint
```

---

## Mandatory API Overview

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Returns `{ "status": "ok", "storage": "mongodb", "database": { "connected": true, ... } }` |
| `POST` | `/api/auth/signup` | Public | Register a new `fan` account (`{ name, email, password }`) |
| `POST` | `/api/auth/login` | Public | Authenticate (`{ email, password }`) -> `{ token, user }` |
| `GET` | `/api/auth/me` | JWT | Return authenticated user profile |
| `GET` | `/api/matches` | Public | List active matches (includes `demo`) |
| `GET` | `/api/matches/:id` | Public | Full match snapshot + scorecard |
| `GET` | `/api/matches/:id/balls?since=<seq>` | Public | Ordered persisted ball replay `{ balls: [] }` |
| `GET` | `/api/matches/:id/commentary?since=<seq>` | Public | Ordered persisted commentary entries |
| `POST` | `/api/matches/:id/predictions` | JWT | Lock prediction `{ innings, over, bucket }` |
| `GET` | `/api/matches/:id/predictions/me` | JWT | Current user's prediction history & summary |
| `GET` | `/api/matches/:id/leaderboard` | Optional JWT | Match prediction rankings |
| `GET` | `/api/matches/:id/chat` | Public | Recent accepted chat messages |
| `POST` | `/api/matches/:id/chat` | JWT | Send moderated, rate-limited chat `{ text }` |
| `POST` | `/api/matches/:id/ask` | Optional JWT | Grounded match Q&A `{ question }` -> `{ answer, ... }` |
| `POST` | `/api/matches/:id/simulate` | Admin JWT | Trigger `next_ball`, `next_over`, `start`, `pause`, `set_interval`, or `reset` |
| `WS` | `/ws?matchId=<id>&since=<seq>` | Public | Ordered replay from MongoDB + live streaming socket |

---

## Deployment Notes

- **Backend**: Deploy `server/` to a WebSocket-capable Node host (Render, Railway, Fly.io, VPS). Set `NODE_ENV=production`, `MONGODB_URI`, a strong `JWT_SECRET`, and `CLIENT_ORIGIN` to your deployed frontend origin. Ensure your deployment host's outbound IPs are allowed in MongoDB Atlas Network Access.
- **Frontend**: Build `client/` with `npm run build` and deploy `dist/` to Vercel, Netlify, or Cloudflare Pages. Set `VITE_API_BASE_URL` and `VITE_WS_BASE_URL`.
