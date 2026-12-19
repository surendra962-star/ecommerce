import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api.js";

export default function OrderLookup() {
  const [form, setForm] = useState({ orderNumber: "", email: "", phone: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { order } = await api("/api/orders/lookup", { method: "POST", body: JSON.stringify(form) });
      navigate(`/orders/${order._id}`, { state: { message: `Order ${order.orderNumber} found.` } });
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="wrap section">
      <p className="eyebrow">Guest orders</p>
      <h1 className="page-title">Find your order</h1>
      <p className="lead">Enter the order number from your confirmation, the email used at checkout, and the last 4 digits or full phone number from the delivery address.</p>
      <form className="auth-card" onSubmit={submit}>
        {error && <p className="error" role="alert">{error}</p>}
        <label>Order number<input required minLength={6} value={form.orderNumber} onChange={(event) => setForm({ ...form, orderNumber: event.target.value })} autoComplete="off" /></label>
        <label>Email<input type="email" required value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} autoComplete="email" /></label>
        <label>Phone<input required minLength={4} value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} autoComplete="tel" /></label>
        <button className="button button-dark" disabled={busy}>{busy ? "Looking up…" : "View order"}</button>
      </form>
      <p><Link className="text-link" to="/account">Sign in instead</Link></p>
    </main>
  );
}
