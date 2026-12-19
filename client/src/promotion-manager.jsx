import { useEffect, useState } from "react";
import { api } from "./api.js";

export default function PromotionManager() {
  const [audience, setAudience] = useState(null);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { api("/api/admin/promotion-audience").then(setAudience).catch((e) => setError(e.message)); }, []);
  async function send(event) {
    event.preventDefault();
    if (!window.confirm(`Send this promotion to ${audience.count} opted-in recipients?`)) return;
    setBusy(true); setError(""); setResult("");
    try {
      const response = await api("/api/admin/promotions/announce", { method: "POST", body: JSON.stringify({ title, message }) });
      setResult(`Sent ${response.sent}; failed ${response.failed}.`); setTitle(""); setMessage("");
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  return <section><h2 className="subheading">Promotional notifications</h2>
    {audience && <p>{audience.count} opted-in recipients · {audience.emailConfigured ? "Email configured" : "Email delivery not configured"}</p>}
    <form className="auth-card" onSubmit={send}>
      <label>Subject<input required minLength={3} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <label>Message<textarea required minLength={5} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} /></label>
      <button className="button button-dark" disabled={busy || !audience?.emailConfigured || !audience.count}>{busy ? "Sending…" : "Send to subscribers"}</button>
    </form>
    {result && <p className="notice" role="status">{result}</p>}{error && <p className="error" role="alert">{error}</p>}
  </section>;
}
