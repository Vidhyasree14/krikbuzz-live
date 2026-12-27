import { useState } from "react";
import { api } from "../services/api";
import { SparkleIcon } from "./Icons";

const QUICK_PROMPTS = [
  "What is the current score?",
  "Who is batting?",
  "What is the current run rate?",
  "How many wickets have fallen?",
  "What happened in the last over?",
  "How many runs are required?",
];

export default function AskMatchPanel({ matchId }) {
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [exchanges, setExchanges] = useState([]);

  const submitQuestion = async (rawQ) => {
    const trimmed = String(rawQ || "").trim();
    if (!trimmed) return;
    setLoading(true);
    setError(null);
    setQuestion("");

    try {
      const res = await api.askMatch(matchId, trimmed);
      setExchanges((prev) => [
        {
          id: `${Date.now()}-${Math.random()}`,
          question: trimmed,
          answer: res.answer,
          provider: res.provider,
          isFallback: res.isFallback,
          matchSeq: res.matchSeq,
        },
        ...prev,
      ]);
    } catch (err) {
      setError(err.message);
      setQuestion(trimmed);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="card" aria-label="Ask Match AI">
      <div className="card-header">
        <div>
          <h2 className="card-title">
            <SparkleIcon size={17} /> Ask Match AI
          </h2>
          <p className="card-subtitle">
            Answers grounded strictly in live match data (no invented stats)
          </p>
        </div>
      </div>

      <div className="card-body">
        <div className="chip-row">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              className="prompt-chip"
              disabled={loading}
              onClick={() => submitQuestion(prompt)}
            >
              {prompt}
            </button>
          ))}
        </div>

        <form
          className="inline-form"
          onSubmit={(e) => {
            e.preventDefault();
            submitQuestion(question);
          }}
        >
          <label htmlFor="ask-match-input" className="sr-only">
            Ask a question about the current match
          </label>
          <input
            id="ask-match-input"
            className="input"
            type="text"
            maxLength={400}
            placeholder="Ask about score, batters, CRR, wickets..."
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            disabled={loading}
          />
          <button
            type="submit"
            className="btn btn-primary"
            disabled={loading || !question.trim()}
          >
            {loading ? "Thinking..." : "Ask"}
          </button>
        </form>

        {error && (
          <div className="alert alert-error" style={{ marginTop: 12, marginBottom: 0 }} role="alert">
            {error}
          </div>
        )}

        <div className="feed-scroll" style={{ marginTop: 14, marginBottom: 0 }}>
          {exchanges.length === 0 ? (
            <p style={{ margin: 0, fontSize: "0.84rem", color: "var(--text-muted)" }}>
              Click a quick prompt above or type any question about this live match.
            </p>
          ) : (
            exchanges.map((item) => (
              <div key={item.id} className="chat-msg">
                <div style={{ fontSize: "0.8rem", fontWeight: 700, color: "var(--accent)", marginBottom: 4 }}>
                  Q: {item.question}
                </div>
                <p className="chat-msg-text" style={{ color: "var(--text-primary)" }}>
                  {item.answer}
                </p>
                <div className="comm-meta">
                  <span className={`tag ${item.isFallback ? "fallback" : "ai"}`}>
                    {item.isFallback ? "Grounded Engine (Fallback)" : `AI • ${item.provider}`}
                  </span>
                  <span className="tabular">Match seq #{item.matchSeq}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
