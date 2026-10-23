import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="login">
      <div className="login-card">
        <div className="brand"><span className="brand-word">HUSHFLOOR</span><span className="brand-tag">Rules after midnight.</span></div>
        <div className="stack-sm">
          <h1>That page moved</h1>
          <p className="muted">The dashboard was rebuilt, so some old links no longer exist. Everything is still here.</p>
        </div>
        <div className="actions">
          <Link className="btn btn-primary" href="/">Open the dashboard</Link>
          <Link className="btn btn-default" href="/watch">Watch videos</Link>
        </div>
      </div>
    </main>
  );
}
