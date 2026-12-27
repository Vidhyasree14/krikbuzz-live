const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");
const TOKEN_STORAGE_KEY = "krikbuzz_auth_token";

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

export function setStoredToken(token) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage quota errors
  }
}

export class ApiError extends Error {
  constructor(message, status, code, details) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function request(path, options = {}) {
  const token = options.token !== undefined ? options.token : getStoredToken();
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: options.method || "GET",
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    });
  } catch {
    throw new ApiError(
      "Unable to reach the Krikbuzz Live server. Ensure the backend is running.",
      0,
      "NETWORK_ERROR"
    );
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    throw new ApiError(
      data?.error || `Request failed with status ${response.status}`,
      response.status,
      data?.code || "REQUEST_FAILED",
      data?.details
    );
  }

  return data;
}

export const api = {
  health: () => request("/api/health"),

  // Auth
  signup: (payload) => request("/api/auth/signup", { method: "POST", body: payload }),
  login: (payload) => request("/api/auth/login", { method: "POST", body: payload }),
  me: (token) => request("/api/auth/me", { token }),

  // Matches
  listMatches: () => request("/api/matches"),
  getMatch: (matchId) => request(`/api/matches/${encodeURIComponent(matchId)}`),
  getBallsSince: (matchId, since = 0) =>
    request(`/api/matches/${encodeURIComponent(matchId)}/balls?since=${encodeURIComponent(since)}`),
  getCommentarySince: (matchId, since = 0) =>
    request(
      `/api/matches/${encodeURIComponent(matchId)}/commentary?since=${encodeURIComponent(since)}`
    ),

  // Predictions & leaderboard
  submitPrediction: (matchId, payload) =>
    request(`/api/matches/${encodeURIComponent(matchId)}/predictions`, {
      method: "POST",
      body: payload,
    }),
  getMyPredictions: (matchId) =>
    request(`/api/matches/${encodeURIComponent(matchId)}/predictions/me`),
  getLeaderboard: (matchId) =>
    request(`/api/matches/${encodeURIComponent(matchId)}/leaderboard`),

  // Fan chat
  getChatMessages: (matchId) => request(`/api/matches/${encodeURIComponent(matchId)}/chat`),
  sendChatMessage: (matchId, text) =>
    request(`/api/matches/${encodeURIComponent(matchId)}/chat`, {
      method: "POST",
      body: { text },
    }),

  // Ask Match AI
  askMatch: (matchId, question) =>
    request(`/api/matches/${encodeURIComponent(matchId)}/ask`, {
      method: "POST",
      body: { question },
    }),

  // Admin simulation
  simulate: (matchId, payload) =>
    request(`/api/matches/${encodeURIComponent(matchId)}/simulate`, {
      method: "POST",
      body: payload,
    }),
};
