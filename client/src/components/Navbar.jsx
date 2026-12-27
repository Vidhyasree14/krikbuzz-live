import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { Link, useRouter } from "../context/RouterContext";
import { CricketIcon, MenuIcon } from "./Icons";

export default function Navbar() {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const { path, navigate } = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);

  const isActive = (target) => {
    if (target === "/") return path === "/";
    return path.startsWith(target);
  };

  const handleLogout = () => {
    logout();
    setMenuOpen(false);
    navigate("/");
  };

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <Link to="/" className="brand" aria-label="Krikbuzz Live home">
          <span className="brand-mark">
            <CricketIcon size={19} />
          </span>
          <span>
            Krikbuzz <span className="brand-live">Live</span>
          </span>
        </Link>

        <nav className="nav-links" aria-label="Primary navigation">
          <Link to="/matches" className={`nav-link ${isActive("/matches") && path === "/matches" ? "active" : ""}`}>
            Live Matches
          </Link>
          <Link to="/matches/demo" className={`nav-link ${path.startsWith("/matches/demo") ? "active" : ""}`}>
            <span className="pulse-dot" style={{ width: 6, height: 6 }} />
            Match Centre
          </Link>
          <Link to="/leaderboard" className={`nav-link ${isActive("/leaderboard") ? "active" : ""}`}>
            Leaderboard
          </Link>
          {isAdmin && (
            <Link to="/admin" className={`nav-link ${isActive("/admin") ? "active" : ""}`}>
              Admin Controls
            </Link>
          )}
        </nav>

        <div className="nav-actions">
          {isAuthenticated ? (
            <>
              <div className="user-pill">
                <span className="user-avatar" aria-hidden="true">
                  {(user?.name || "U").charAt(0).toUpperCase()}
                </span>
                <span>{user?.name}</span>
                <span className={`role-chip ${isAdmin ? "admin" : ""}`}>{user?.role}</span>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleLogout}>
                Log out
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn btn-ghost btn-sm">
                Log in
              </Link>
              <Link to="/signup" className="btn btn-primary btn-sm">
                Sign up
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="mobile-menu-btn"
          aria-label="Toggle navigation menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          <MenuIcon size={20} />
        </button>
      </div>

      {menuOpen && (
        <nav className="mobile-drawer" aria-label="Mobile navigation">
          <Link to="/matches" className="nav-link" onClick={() => setMenuOpen(false)}>
            Live Matches
          </Link>
          <Link to="/matches/demo" className="nav-link" onClick={() => setMenuOpen(false)}>
            Match Centre (Demo)
          </Link>
          <Link to="/leaderboard" className="nav-link" onClick={() => setMenuOpen(false)}>
            Leaderboard
          </Link>
          {isAdmin && (
            <Link to="/admin" className="nav-link" onClick={() => setMenuOpen(false)}>
              Admin Controls
            </Link>
          )}
          <div style={{ borderTop: "1px solid var(--border-subtle)", paddingTop: 10, display: "flex", gap: 8 }}>
            {isAuthenticated ? (
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleLogout} style={{ width: "100%" }}>
                Log out ({user?.name})
              </button>
            ) : (
              <>
                <Link to="/login" className="btn btn-secondary btn-sm" onClick={() => setMenuOpen(false)} style={{ flex: 1 }}>
                  Log in
                </Link>
                <Link to="/signup" className="btn btn-primary btn-sm" onClick={() => setMenuOpen(false)} style={{ flex: 1 }}>
                  Sign up
                </Link>
              </>
            )}
          </div>
        </nav>
      )}
    </header>
  );
}
