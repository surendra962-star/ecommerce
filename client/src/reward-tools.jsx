import { useEffect, useState } from "react";
import { api, formatPrice } from "./api.js";

export function CustomerRewards() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  function refresh() { return api("/api/customer/rewards").then(setData).catch((e) => setError(e.message)); }
  useEffect(() => { refresh(); }, []);
  async function action(path) {
    setError(""); setMessage("");
    try {
      const { code } = await api(`/api/customer/rewards/${path}`, { method: "POST" });
      setMessage(`Code · ${code}`);
      await refresh();
    } catch (problem) { setError(problem.message); }
  }
  return <section className="reward-panel">
    <h2 className="subheading">Rewards and referrals</h2>
    {error && <p className="error" role="alert">{error}</p>}{message && <p className="notice" role="status">{message}</p>}
    {data && <><p><strong>{data.points} points</strong> · Earn one point per ₹10 collected. Redeem 100 points for a ₹10 voucher.</p>
      <div className="inline-actions"><button className="button button-secondary" disabled={data.points < 100} onClick={() => action("redeem")}>Redeem points</button>
        <button className="button button-secondary" onClick={() => action("referral")}>Get referral code</button></div>
      <p>Share your referral code for 5% off a friend’s first order. You receive 100 points after cash is collected.</p>
      {data.vouchers.map((v) => <div className="order-row" key={v.code}><strong>{v.code}</strong><span>{v.kind} · {v.uses ? "Used" : "Available"}</span></div>)}
      <h3>Points history</h3>{data.history.map((h, index) => <div className="order-row" key={index}><span>{h.description}</span><strong>{h.points > 0 ? "+" : ""}{h.points}</strong></div>)}
    </>}
  </section>;
}

export function AdminGiftCards() {
  const [cards, setCards] = useState([]);
  const [amount, setAmount] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  function refresh() { return api("/api/admin/gift-cards").then(({ cards: rows }) => setCards(rows)).catch((e) => setError(e.message)); }
  useEffect(() => { refresh(); }, []);
  async function issue(event) {
    event.preventDefault(); setError(""); setMessage("");
    try {
      const { code } = await api("/api/admin/gift-cards", { method: "POST", body: JSON.stringify({ valueMinor: Math.round(Number(amount) * 100) }) });
      setMessage(`Gift voucher issued · ${code}`); setAmount(""); await refresh();
    } catch (problem) { setError(problem.message); }
  }
  return <section><h2 className="subheading">Gift vouchers</h2>
    <p>Issue a single-use voucher after receiving payment offline. The basket subtotal must cover its full value.</p>
    <form className="inline-form" onSubmit={issue}><label>Value (₹)<input type="number" min="1" max="100000" step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
      <button className="button button-secondary">Issue voucher</button></form>
    {message && <p className="notice" role="status">{message}</p>}{error && <p className="error" role="alert">{error}</p>}
    {cards.map((card) => <div className="order-row" key={card.code}><strong>{card.code}</strong><span>{formatPrice(card.valueMinor)} · {card.uses ? "Used" : "Available"}</span></div>)}
  </section>;
}
