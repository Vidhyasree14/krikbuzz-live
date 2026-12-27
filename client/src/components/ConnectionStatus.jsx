export default function ConnectionStatus({ status, meta, replayNotice, onResync }) {
  const label =
    status === "connected"
      ? `Live WS • Seq #${meta?.lastSeq || 0}`
      : status === "reconnecting"
        ? `Reconnecting (attempt ${meta?.attempt || 1})...`
        : status === "connecting"
          ? "Connecting WS..."
          : "Disconnected";

  const dotClass =
    status === "connected"
      ? "pulse-dot green"
      : status === "disconnected"
        ? "pulse-dot"
        : "pulse-dot amber";

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
      <span className={`conn-pill ${status}`} role="status" aria-live="polite">
        <span className={dotClass} style={{ width: 7, height: 7 }} />
        <span className="tabular">{label}</span>
      </span>
      {replayNotice && (
        <span className="tag ai" role="status" aria-live="polite">
          {replayNotice}
        </span>
      )}
      {status !== "connected" && onResync && (
        <button type="button" className="btn btn-secondary btn-sm" onClick={onResync}>
          Retry now
        </button>
      )}
    </div>
  );
}
