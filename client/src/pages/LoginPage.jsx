import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { Link, useRouter } from "../context/RouterContext";

export default function LoginPage() {
  const { login } = useAuth();
  const { navigate } = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await login({ email, password });
      navigate("/matches/demo");
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (demoEmail, demoPassword) => {
    setEmail(demoEmail);
    setPassword(demoPassword);
    setError(null);
  };

  return (
    <div className="auth-wrap">
      <div className="card auth-card">
        <h1>Welcome back</h1>
        <p style={{ margin: "0 0 22px", color: "var(--text-muted)", fontSize: "0.9rem" }}>
          Sign in to predict overs, chat live with fans, and access match controls.
        </p>

        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="login-email" className="form-label">
              Email address
            </label>
            <input
              id="login-email"
              className="input"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label htmlFor="login-password" className="form-label">
              Password
            </label>
            <input
              id="login-password"
              className="input"
              type="password"
              required
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <button type="submit" className="btn btn-primary" style={{ width: "100%" }} disabled={submitting}>
            {submitting ? "Signing in..." : "Log in"}
          </button>
        </form>

        <p style={{ margin: "18px 0 0", textAlign: "center", fontSize: "0.86rem", color: "var(--text-muted)" }}>
          New to Krikbuzz Live?{" "}
          <Link to="/signup" style={{ color: "var(--accent)", fontWeight: 600 }}>
            Create an account
          </Link>
        </p>

        <div className="demo-creds-box">
          <div style={{ fontWeight: 700, color: "var(--text-secondary)" }}>
            Seeded Demo Accounts (MongoDB)
          </div>
          <div className="demo-creds-row">
            <span>
              <strong>Fan:</strong> fan@krikbuzz.live / Fan@123
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => fillDemo("fan@krikbuzz.live", "Fan@123")}
            >
              Fill
            </button>
          </div>
          <div className="demo-creds-row">
            <span>
              <strong>Admin:</strong> admin@krikbuzz.live / Admin@123
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => fillDemo("admin@krikbuzz.live", "Admin@123")}
            >
              Fill
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
