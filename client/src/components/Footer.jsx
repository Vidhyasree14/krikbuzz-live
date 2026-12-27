export default function Footer() {
  return (
    <footer className="footer">
      <div className="footer-inner">
        <span>
          <strong>Krikbuzz Live</strong> — Real-time cricket match centre powered by WebSockets &amp; grounded AI.
        </span>
        <span>
          Storage mode: <strong>MongoDB Atlas</strong> (persistent users, match state, balls, predictions, chat &amp; commentary)
        </span>
      </div>
    </footer>
  );
}
