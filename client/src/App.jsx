import { AuthProvider } from "./context/AuthContext";
import { RouterProvider, useRouter, Link } from "./context/RouterContext";
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import LandingPage from "./pages/LandingPage";
import LoginPage from "./pages/LoginPage";
import SignupPage from "./pages/SignupPage";
import MatchesPage from "./pages/MatchesPage";
import MatchCentrePage from "./pages/MatchCentrePage";
import LeaderboardPage from "./pages/LeaderboardPage";
import AdminPage from "./pages/AdminPage";

function AppRoutes() {
  const { path } = useRouter();

  const matchCentreMatch = path.match(/^\/matches\/([^/]+)$/);
  let view;

  if (path === "/") {
    view = <LandingPage />;
  } else if (path === "/login") {
    view = <LoginPage />;
  } else if (path === "/signup") {
    view = <SignupPage />;
  } else if (path === "/matches") {
    view = <MatchesPage />;
  } else if (matchCentreMatch) {
    view = <MatchCentrePage matchId={decodeURIComponent(matchCentreMatch[1])} />;
  } else if (path === "/leaderboard") {
    view = <LeaderboardPage />;
  } else if (path === "/admin") {
    view = <AdminPage />;
  } else {
    view = (
      <div className="card state-box" style={{ marginTop: 40 }}>
        <h1 style={{ margin: "0 0 8px", color: "var(--text-primary)" }}>Page not found</h1>
        <p style={{ margin: "0 0 18px" }}>The requested route does not exist.</p>
        <Link to="/" className="btn btn-primary">
          Return home
        </Link>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <Navbar />
      <main className="main-content">{view}</main>
      <Footer />
    </div>
  );
}

export default function App() {
  return (
    <RouterProvider>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </RouterProvider>
  );
}
