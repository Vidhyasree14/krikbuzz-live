export function getBallBadgeClass(label) {
  if (!label) return "ball-dot";
  const upper = String(label).toUpperCase();
  if (upper === "W") return "ball-wicket";
  if (upper === "6" || upper.endsWith("+6")) return "ball-six";
  if (upper === "4" || upper.endsWith("+4")) return "ball-four";
  if (upper.includes("WD") || upper.includes("NB")) return "ball-extra";
  if (upper.includes("B")) return "ball-bye";
  if (upper === "0") return "ball-dot";
  return "ball-run";
}

export function formatTimeShort(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return "";
  }
}

export function formatStatusLabel(status) {
  switch (status) {
    case "live":
      return "LIVE";
    case "innings_break":
      return "INNINGS BREAK";
    case "completed":
      return "RESULT";
    default:
      return String(status || "").toUpperCase();
  }
}
