import { useEffect, useRef, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { Link } from "../context/RouterContext";
import { api } from "../services/api";
import { formatTimeShort } from "../utils/format";
import { ChatIcon } from "./Icons";

export default function LiveChatPanel({ matchId, messages }) {
  const { user, isAuthenticated } = useAuth();
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const feedRef = useRef(null);

  useEffect(() => {
    if (feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight;
    }
  }, [messages.length]);

  const handleSend = async (e) => {
    e.preventDefault();
    const cleaned = text.trim();
    if (!cleaned) return;
    setSending(true);
    setFeedback(null);
    try {
      await api.sendChatMessage(matchId, cleaned);
      setText("");
    } catch (err) {
      if (err.status === 422) {
        setFeedback({
          type: "error",
          text: `Rejected by moderation (HTTP 422): ${err.message}`,
        });
      } else if (err.status === 429) {
        setFeedback({
          type: "warning",
          text: `Rate limited (HTTP 429): ${err.message}`,
        });
      } else {
        setFeedback({ type: "error", text: err.message });
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="card" aria-label="Live fan chat">
      <div className="card-header">
        <div>
          <h2 className="card-title">
            <ChatIcon size={17} /> Live Fan Chat
          </h2>
          <p className="card-subtitle">Moderated &bull; Max 5 messages / 10 seconds</p>
        </div>
        <span className="tag tabular">{messages.length}</span>
      </div>

      <div className="card-body">
        <div className="feed-scroll" ref={feedRef} role="log" aria-live="polite">
          {messages.length === 0 ? (
            <div className="state-box" style={{ padding: "20px 8px" }}>
              No messages yet. Say hello to fellow fans!
            </div>
          ) : (
            messages.map((msg) => {
              const isMine = user && msg.userId === user.id;
              return (
                <div key={msg.id} className={`chat-msg ${isMine ? "mine" : ""}`}>
                  <div className="chat-msg-head">
                    <span className="chat-msg-author">
                      {msg.userName}{" "}
                      {msg.userRole === "admin" && (
                        <span className="role-chip admin" style={{ marginLeft: 4 }}>
                          admin
                        </span>
                      )}
                    </span>
                    <span className="chat-msg-time tabular">{formatTimeShort(msg.timestamp)}</span>
                  </div>
                  <p className="chat-msg-text">{msg.text}</p>
                </div>
              );
            })
          )}
        </div>

        {feedback && (
          <div className={`alert alert-${feedback.type}`} role="alert">
            {feedback.text}
          </div>
        )}

        {isAuthenticated ? (
          <form onSubmit={handleSend} className="inline-form">
            <label htmlFor="fan-chat-input" className="sr-only">
              Write a fan chat message
            </label>
            <input
              id="fan-chat-input"
              className="input"
              type="text"
              maxLength={300}
              placeholder="Share your reaction..."
              value={text}
              onChange={(e) => setText(e.target.value)}
              disabled={sending}
            />
            <button type="submit" className="btn btn-primary" disabled={sending || !text.trim()}>
              {sending ? "..." : "Send"}
            </button>
          </form>
        ) : (
          <div style={{ fontSize: "0.84rem", color: "var(--text-muted)", textAlign: "center" }}>
            <Link to="/login" style={{ color: "var(--accent)", fontWeight: 600 }}>
              Log in
            </Link>{" "}
            to join the live fan chat.
          </div>
        )}
      </div>
    </section>
  );
}
