const { describe, it, before, after, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const WebSocket = require("ws");
require("dotenv").config();

const { createKrikbuzzServer } = require("../app");
const { connectDatabase, disconnectDatabase } = require("../config/database");
const { User, Match, Ball, Prediction, ChatMessage, Commentary } = require("../models");
const {
  createMatchState,
  applyDelivery,
  formatOvers,
  calculateRunRate,
} = require("../services/cricketEngine");
const { DEMO_MATCH_TEAMS } = require("../utils/constants");
const { calculatePredictionScore } = require("../services/predictionService");

const TEST_URI = process.env.TEST_MONGODB_URI || process.env.MONGODB_URI || "";
const TEST_DB_NAME = "krikbuzz_live_test";

async function clearTestCollections() {
  await Promise.all([
    User.deleteMany({}),
    Match.deleteMany({}),
    Ball.deleteMany({}),
    Prediction.deleteMany({}),
    ChatMessage.deleteMany({}),
    Commentary.deleteMany({}),
  ]);
}

async function startTestServer(options = {}) {
  const ctx = await createKrikbuzzServer({
    autoStartDemo: false,
    oversPerInnings: 4,
    ...options,
  });
  await new Promise((resolve) => ctx.httpServer.listen(0, "127.0.0.1", resolve));
  const { port } = ctx.httpServer.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  const wsBaseUrl = `ws://127.0.0.1:${port}`;

  async function apiJson(path, { method = "GET", body, token } = {}) {
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    return { status: res.status, data };
  }

  return { ...ctx, port, baseUrl, wsBaseUrl, apiJson };
}

function connectWs(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const messages = [];
    ws.on("message", (raw) => {
      try {
        messages.push(JSON.parse(String(raw)));
      } catch {
        // ignore
      }
    });
    ws.once("open", () => resolve({ ws, messages }));
    ws.once("error", reject);
  });
}

function waitFor(predicate, timeoutMs = 4000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const timer = setInterval(() => {
      const value = predicate();
      if (value) {
        clearInterval(timer);
        resolve(value);
      } else if (Date.now() - start > timeoutMs) {
        clearInterval(timer);
        reject(new Error("Timed out waiting for condition"));
      }
    }, 20);
  });
}

describe("Cricket Engine Scoring Logic (Unit)", () => {
  it("handles legal balls, wides, no-balls, byes, leg-byes, wickets, and run rate accurately", () => {
    const match = createMatchState({
      id: "unit-test",
      homeTeam: DEMO_MATCH_TEAMS.home,
      awayTeam: DEMO_MATCH_TEAMS.away,
      oversPerInnings: 4,
    });

    let res = applyDelivery(match, { kind: "dot" });
    assert.equal(res.ballEvent.overs, "0.1");
    assert.equal(res.ballEvent.runs, 0);
    assert.equal(res.ballEvent.seq, 1);

    res = applyDelivery(match, { kind: "wide", extraRuns: 0 });
    assert.equal(res.ballEvent.isLegal, false);
    assert.equal(res.ballEvent.overs, "0.1");
    assert.equal(res.ballEvent.runs, 1);
    assert.equal(res.ballEvent.extras.wides, 1);

    res = applyDelivery(match, { kind: "no_ball", batRuns: 4 });
    assert.equal(res.ballEvent.isLegal, false);
    assert.equal(res.ballEvent.overs, "0.1");
    assert.equal(res.ballEvent.runs, 6);
    assert.equal(res.ballEvent.extras.noBalls, 1);

    res = applyDelivery(match, { kind: "four" });
    assert.equal(res.ballEvent.overs, "0.2");
    assert.equal(res.ballEvent.runs, 10);

    res = applyDelivery(match, { kind: "bye", extraRuns: 2 });
    assert.equal(res.ballEvent.overs, "0.3");
    assert.equal(res.ballEvent.runs, 12);
    assert.equal(match.innings[0].bowlingCard[0].runsConceded, 10);

    res = applyDelivery(match, { kind: "leg_bye", extraRuns: 1 });
    assert.equal(res.ballEvent.overs, "0.4");
    assert.equal(res.ballEvent.runs, 13);

    res = applyDelivery(match, { kind: "wicket", wicketType: "bowled" });
    assert.equal(res.ballEvent.overs, "0.5");
    assert.equal(res.ballEvent.wickets, 1);

    res = applyDelivery(match, { kind: "six" });
    assert.equal(res.ballEvent.overs, "1.0");
    assert.equal(res.ballEvent.runs, 19);
    assert.equal(res.overCompleted, true);
    assert.equal(res.completedOverRuns, 19);
    assert.equal(formatOvers(6), "1.0");
    assert.equal(calculateRunRate(19, 6), 19);
  });

  it("scores prediction buckets correctly (10 exact, 3 adjacent, 0 miss)", () => {
    assert.deepEqual(calculatePredictionScore("0-5", 3), {
      actualBucket: "0-5",
      points: 10,
      resultType: "exact",
    });
    assert.deepEqual(calculatePredictionScore("0-5", 8), {
      actualBucket: "6-10",
      points: 3,
      resultType: "adjacent",
    });
    assert.deepEqual(calculatePredictionScore("0-5", 14), {
      actualBucket: "11+",
      points: 0,
      resultType: "miss",
    });
  });
});

describe(
  "Krikbuzz Live MongoDB Atlas Integration",
  { skip: !TEST_URI ? "MONGODB_URI not set in server/.env" : false },
  () => {
    let srv;

    before(async () => {
      // Connect to an isolated test database on the same cluster so live demo data is untouched.
      await connectDatabase(TEST_URI, { dbName: TEST_DB_NAME });
      assert.equal(mongoose.connection.name, TEST_DB_NAME);
      await Promise.all([
        User.init(),
        Match.init(),
        Ball.init(),
        Prediction.init(),
        ChatMessage.init(),
        Commentary.init(),
      ]);
    });

    after(async () => {
      if (mongoose.connection.readyState === 1 && mongoose.connection.name === TEST_DB_NAME) {
        try {
          await clearTestCollections();
          await mongoose.connection.dropDatabase();
        } catch (err) {
          // Some Atlas roles allow document deletes but not dropDatabase; documents are already cleared.
          console.warn(`[Test Cleanup] Could not drop test DB: ${err.message}`);
        }
      }
      await disconnectDatabase();
    });

    beforeEach(async () => {
      await clearTestCollections();
      srv = await startTestServer();
    });

    afterEach(async () => {
      if (srv) {
        await srv.close();
        srv = null;
      }
    });

    it("reports mongodb storage connected in /api/health and seeds single demo match", async () => {
      const health = await srv.apiJson("/api/health");
      assert.equal(health.status, 200);
      assert.equal(health.data.status, "ok");
      assert.equal(health.data.storage, "mongodb");
      assert.equal(health.data.database.connected, true);

      const demoMatches = await Match.countDocuments({ id: "demo" });
      assert.equal(demoMatches, 1);
    });

    it("persists users, enforces unique email & hashed passwords, and survives server restarts", async () => {
      const signup = await srv.apiJson("/api/auth/signup", {
        method: "POST",
        body: {
          name: "Persistent Fan",
          email: "persist@example.com",
          password: "Password123!",
          role: "admin",
        },
      });
      assert.equal(signup.status, 201);
      assert.equal(signup.data.user.role, "fan");
      assert.equal(signup.data.user.passwordHash, undefined);

      // Verify password is stored hashed in MongoDB (never plain text)
      const storedUser = await User.findOne({ email: "persist@example.com" }).lean();
      assert.ok(storedUser);
      assert.notEqual(storedUser.passwordHash, "Password123!");
      assert.ok(storedUser.passwordHash.startsWith("$2"));

      // Duplicate email rejected with 409
      const dup = await srv.apiJson("/api/auth/signup", {
        method: "POST",
        body: { name: "Dup", email: "persist@example.com", password: "Password123!" },
      });
      assert.equal(dup.status, 409);

      // Simulate server restart
      await srv.close();
      srv = await startTestServer();

      // Still only 1 demo match after restart
      assert.equal(await Match.countDocuments({ id: "demo" }), 1);

      // User can still log in after restart
      const login = await srv.apiJson("/api/auth/login", {
        method: "POST",
        body: { email: "persist@example.com", password: "Password123!" },
      });
      assert.equal(login.status, 200);
      assert.ok(login.data.token);

      // Admin role enforcement still works
      const fanSim = await srv.apiJson("/api/matches/demo/simulate", {
        method: "POST",
        token: login.data.token,
        body: { action: "next_ball" },
      });
      assert.equal(fanSim.status, 403);
    });

    it("persists balls before WS broadcast, prevents duplicates under concurrency, and replays after restart", async () => {
      const admin = (
        await srv.apiJson("/api/auth/login", {
          method: "POST",
          body: { email: "admin@krikbuzz.live", password: "Admin@123" },
        })
      ).data.token;

      // Fire 3 concurrent simulations to verify per-match mutex + unique seq index
      const concurrentResults = await Promise.all([
        srv.apiJson("/api/matches/demo/simulate", {
          method: "POST",
          token: admin,
          body: { action: "next_ball", outcome: "single" },
        }),
        srv.apiJson("/api/matches/demo/simulate", {
          method: "POST",
          token: admin,
          body: { action: "next_ball", outcome: "four" },
        }),
        srv.apiJson("/api/matches/demo/simulate", {
          method: "POST",
          token: admin,
          body: { action: "next_ball", outcome: "six" },
        }),
      ]);

      concurrentResults.forEach((r) => assert.equal(r.status, 200));
      const seqs = concurrentResults.map((r) => r.data.ball.seq).sort((a, b) => a - b);
      assert.deepEqual(seqs, [1, 2, 3]);

      // Wait for async commentary to persist in MongoDB
      await waitFor(async () => (await Commentary.countDocuments({ matchId: "demo" })) >= 3);

      // Simulate server restart
      await srv.close();
      srv = await startTestServer();

      // Reconnect WebSocket requesting replay since seq=1 after restart
      const { ws, messages } = await connectWs(`${srv.wsBaseUrl}/ws?matchId=demo&since=1`);
      await waitFor(() => messages.some((m) => m.type === "replay_complete"));
      assert.deepEqual(
        messages.filter((m) => m.type === "ball").map((b) => b.seq),
        [2, 3]
      );
      assert.deepEqual(
        messages.filter((m) => m.type === "commentary").map((c) => c.seq),
        [2, 3]
      );

      // Bowl next ball AFTER restart — seq MUST continue at 4!
      const ball4 = await srv.apiJson("/api/matches/demo/simulate", {
        method: "POST",
        token: admin,
        body: { action: "next_ball", outcome: "wicket" },
      });
      assert.equal(ball4.status, 200);
      assert.equal(ball4.data.ball.seq, 4);

      await waitFor(() => messages.some((m) => m.type === "ball" && m.seq === 4));
      assert.deepEqual(
        messages.filter((m) => m.type === "ball").map((b) => b.seq),
        [2, 3, 4]
      );

      ws.close();
    });

    it("persists predictions, blocks duplicates at DB level, scores overs, and computes leaderboard", async () => {
      const admin = (
        await srv.apiJson("/api/auth/login", {
          method: "POST",
          body: { email: "admin@krikbuzz.live", password: "Admin@123" },
        })
      ).data.token;
      const fan1 = (
        await srv.apiJson("/api/auth/signup", {
          method: "POST",
          body: { name: "Fan One", email: "fan1@test.com", password: "Password1" },
        })
      ).data.token;
      const fan2 = (
        await srv.apiJson("/api/auth/signup", {
          method: "POST",
          body: { name: "Fan Two", email: "fan2@test.com", password: "Password1" },
        })
      ).data.token;

      assert.equal(
        (
          await srv.apiJson("/api/matches/demo/predictions", {
            method: "POST",
            token: fan1,
            body: { innings: 1, over: 1, bucket: "6-10" },
          })
        ).status,
        201
      );
      assert.equal(
        (
          await srv.apiJson("/api/matches/demo/predictions", {
            method: "POST",
            token: fan1,
            body: { innings: 1, over: 1, bucket: "11+" },
          })
        ).status,
        409
      );
      assert.equal(
        (
          await srv.apiJson("/api/matches/demo/predictions", {
            method: "POST",
            token: fan2,
            body: { innings: 1, over: 1, bucket: "0-5" },
          })
        ).status,
        201
      );

      // Complete Over 1 with 6 singles (total 6 -> bucket 6-10)
      for (let i = 0; i < 6; i += 1) {
        const res = await srv.apiJson("/api/matches/demo/simulate", {
          method: "POST",
          token: admin,
          body: { action: "next_ball", outcome: "single" },
        });
        assert.equal(res.status, 200);
      }

      const lb = await srv.apiJson("/api/matches/demo/leaderboard");
      assert.equal(lb.status, 200);
      assert.equal(lb.data.leaderboard[0].userName, "Fan One");
      assert.equal(lb.data.leaderboard[0].totalPoints, 10);
      assert.equal(lb.data.leaderboard[1].userName, "Fan Two");
      assert.equal(lb.data.leaderboard[1].totalPoints, 3);
      assert.equal(await Prediction.countDocuments({ matchId: "demo" }), 2);
    });

    it("persists moderated chat, rejects abuse (422), rate limits (429), and grounds Ask Match in DB", async () => {
      const admin = (
        await srv.apiJson("/api/auth/login", {
          method: "POST",
          body: { email: "admin@krikbuzz.live", password: "Admin@123" },
        })
      ).data.token;
      const fan = (
        await srv.apiJson("/api/auth/signup", {
          method: "POST",
          body: { name: "Chat Fan", email: "chatfan@test.com", password: "Password1" },
        })
      ).data.token;

      // Abusive message -> 422, not persisted
      const abusive = await srv.apiJson("/api/matches/demo/chat", {
        method: "POST",
        token: fan,
        body: { text: "You are an idiot!" },
      });
      assert.equal(abusive.status, 422);
      assert.equal(await ChatMessage.countDocuments({ matchId: "demo" }), 0);

      // 5 valid messages succeed, 6th rate-limited (429)
      for (let i = 1; i <= 5; i += 1) {
        assert.equal(
          (
            await srv.apiJson("/api/matches/demo/chat", {
              method: "POST",
              token: fan,
              body: { text: `Great bowling #${i}!` },
            })
          ).status,
          201
        );
      }
      assert.equal(
        (
          await srv.apiJson("/api/matches/demo/chat", {
            method: "POST",
            token: fan,
            body: { text: "Too fast #6" },
          })
        ).status,
        429
      );
      assert.equal(await ChatMessage.countDocuments({ matchId: "demo" }), 5);

      // Bowl a boundary and query Ask Match AI backed by MongoDB
      await srv.apiJson("/api/matches/demo/simulate", {
        method: "POST",
        token: admin,
        body: { action: "next_ball", outcome: "four" },
      });
      const askScore = await srv.apiJson("/api/matches/demo/ask", {
        method: "POST",
        body: { question: "What is the current score?" },
      });
      assert.equal(askScore.status, 200);
      assert.ok(askScore.data.answer.includes("4/0"));

      const askUnavailable = await srv.apiJson("/api/matches/demo/ask", {
        method: "POST",
        body: { question: "What is the weather forecast tomorrow?" },
      });
      assert.equal(askUnavailable.status, 200);
      assert.ok(askUnavailable.data.answer.toLowerCase().includes("unavailable"));
    });

    it("preserves monotonic sequence numbers across match reset", async () => {
      const admin = (
        await srv.apiJson("/api/auth/login", {
          method: "POST",
          body: { email: "admin@krikbuzz.live", password: "Admin@123" },
        })
      ).data.token;

      const b1 = await srv.apiJson("/api/matches/demo/simulate", {
        method: "POST",
        token: admin,
        body: { action: "next_ball", outcome: "single" },
      });
      assert.equal(b1.data.ball.seq, 1);

      const reset = await srv.apiJson("/api/matches/demo/simulate", {
        method: "POST",
        token: admin,
        body: { action: "reset" },
      });
      assert.equal(reset.status, 200);
      assert.equal(reset.data.match.cycle, 2);

      const b2 = await srv.apiJson("/api/matches/demo/simulate", {
        method: "POST",
        token: admin,
        body: { action: "next_ball", outcome: "six" },
      });
      assert.equal(b2.data.ball.seq, 2);
    });
  }
);
