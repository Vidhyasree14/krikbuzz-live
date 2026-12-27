/**
 * Domain model factories mirroring future Mongoose document shapes.
 * No database connection is established in this phase.
 */

function createUserRecord({ id, name, email, passwordHash, role = "fan", createdAt }) {
  return {
    id,
    name,
    email: email.toLowerCase().trim(),
    passwordHash,
    role,
    createdAt: createdAt || new Date().toISOString(),
  };
}

function toPublicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

function createPredictionRecord({
  id,
  matchId,
  userId,
  userName,
  innings,
  over,
  bucket,
  createdAt,
}) {
  return {
    id,
    matchId,
    userId,
    userName,
    innings,
    over,
    bucket,
    status: "locked", // "locked" | "scored"
    actualRuns: null,
    actualBucket: null,
    points: null,
    resultType: null, // "exact" | "adjacent" | "miss"
    createdAt: createdAt || new Date().toISOString(),
    scoredAt: null,
  };
}

function createChatMessageRecord({
  id,
  matchId,
  userId,
  userName,
  userRole,
  text,
  moderation,
  timestamp,
}) {
  return {
    id,
    matchId,
    userId,
    userName,
    userRole,
    text,
    moderation,
    timestamp: timestamp || new Date().toISOString(),
  };
}

module.exports = {
  createUserRecord,
  toPublicUser,
  createPredictionRecord,
  createChatMessageRecord,
};
