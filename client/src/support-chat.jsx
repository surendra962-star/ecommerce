import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "./api.js";

export default function SupportChat({ user, admin = false }) {
  const [messages, setMessages] = useState([]);
  const [selected, setSelected] = useState("");
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const endpoint = admin ? "/api/admin/support-chat" : "/api/customer/chat";
  async function refresh() {
    try { const result = await api(endpoint); setMessages(result.messages); setError(""); }
    catch (e) { setError(e.message); }
  }
  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    const load = () => api(endpoint).then((result) => {
      if (active) { setMessages(result.messages); setError(""); }
    }).catch((e) => { if (active) setError(e.message); });
    load();
    const timer = setInterval(load, 15000);
    return () => { active = false; clearInterval(timer); };
  }, [user, endpoint]);
  async function send(event) {
    event.preventDefault();
    try {
      await api(admin ? `${endpoint}/${selected}` : endpoint, { method: "POST", body: JSON.stringify({ message: draft }) });
      setDraft(""); await refresh();
    } catch (e) { setError(e.message); }
  }
  if (!user) return <section><h2>Support chat</h2><p><Link to="/account">Sign in</Link> to chat with the store team, or use the contact form.</p></section>;
  const threads = admin ? [...new Map(messages.map((m) => [m.userId, m.name])).entries()] : [];
  const visible = admin ? messages.filter((m) => m.userId === selected) : messages;
  return <section className="support-chat"><h2 className={admin ? "subheading" : ""}>Support chat</h2>
    <p>Messages refresh every 15 seconds.</p>
    {admin && <label>Conversation<select value={selected} onChange={(e) => setSelected(e.target.value)}>
      <option value="">Choose customer</option>{threads.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>}
    <div className="chat-messages">{visible.length ? visible.map((m) => <p className={m.sender} key={m.id}>
      <strong>{m.sender === "admin" ? "Bakery team" : "Customer"}</strong><span>{m.message}</span>
      <small>{new Date(m.createdAt).toLocaleString("en-IN")}</small></p>) : <p>No messages yet.</p>}</div>
    {error && <p className="error" role="alert">{error}</p>}
    {(!admin || selected) && <form onSubmit={send}><label>Message<textarea required maxLength={2000} value={draft} onChange={(e) => setDraft(e.target.value)} /></label>
      <button className="button button-secondary" disabled={!draft.trim()}>Send</button></form>}
  </section>;
}
