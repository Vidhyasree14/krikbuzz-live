const ROLES = Object.freeze({
  FAN: "fan",
  ADMIN: "admin",
});

const PREDICTION_BUCKETS = Object.freeze(["0-5", "6-10", "11+"]);

const PREDICTION_POINTS = Object.freeze({
  EXACT: 10,
  ADJACENT: 3,
  MISS: 0,
});

const CHAT_RATE_LIMIT = Object.freeze({
  MAX_MESSAGES: 5,
  WINDOW_MS: 10 * 1000,
  MAX_LENGTH: 300,
});

const DEMO_MATCH_ID = "demo";

const DEMO_MATCH_TEAMS = Object.freeze({
  home: {
    id: "ind-xi",
    name: "Mumbai Mavericks",
    shortName: "MMV",
    color: "#22c55e",
    accent: "#15803d",
    players: [
      { id: "mmv-1", name: "Rohan Iyer", role: "Opening Batter" },
      { id: "mmv-2", name: "Kabir Malhotra", role: "Opening Batter" },
      { id: "mmv-3", name: "Vikram Deshmukh", role: "Top-Order Batter" },
      { id: "mmv-4", name: "Aarav Kulkarni", role: "All-Rounder" },
      { id: "mmv-5", name: "Siddharth Rao", role: "Wicketkeeper Batter" },
      { id: "mmv-6", name: "Dev Patel", role: "Middle-Order Batter" },
      { id: "mmv-7", name: "Karan Gill", role: "All-Rounder" },
      { id: "mmv-8", name: "Pranav Joshi", role: "Bowling All-Rounder" },
      { id: "mmv-9", name: "Nikhil Verma", role: "Fast Bowler" },
      { id: "mmv-10", name: "Arjun Nair", role: "Leg Spinner" },
      { id: "mmv-11", name: "Harshvardhan Singh", role: "Fast Bowler" },
    ],
  },
  away: {
    id: "blr-xi",
    name: "Bengaluru Blazers",
    shortName: "BLB",
    color: "#38bdf8",
    accent: "#0369a1",
    players: [
      { id: "blb-1", name: "Ishaan Reddy", role: "Opening Batter" },
      { id: "blb-2", name: "Tanmay Menon", role: "Opening Batter" },
      { id: "blb-3", name: "Raghav Shetty", role: "Top-Order Batter" },
      { id: "blb-4", name: "Aditya Krishnan", role: "All-Rounder" },
      { id: "blb-5", name: "Samarth Bhat", role: "Wicketkeeper Batter" },
      { id: "blb-6", name: "Dhruv Kapoor", role: "Middle-Order Batter" },
      { id: "blb-7", name: "Yashwant Gowda", role: "All-Rounder" },
      { id: "blb-8", name: "Varun Hegde", role: "Off Spinner" },
      { id: "blb-9", name: "Ritesh Kumar", role: "Fast Bowler" },
      { id: "blb-10", name: "Anirudh Pai", role: "Fast Bowler" },
      { id: "blb-11", name: "Shreyas Nayak", role: "Fast Bowler" },
    ],
  },
});

module.exports = {
  ROLES,
  PREDICTION_BUCKETS,
  PREDICTION_POINTS,
  CHAT_RATE_LIMIT,
  DEMO_MATCH_ID,
  DEMO_MATCH_TEAMS,
};
