import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, formatPrice } from "./api.js";

export function Newsletter() {
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [unsubscribe, setUnsubscribe] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function submit(event) {
    event.preventDefault();
    setMessage(""); setError("");
    try {
      const result = await api(unsubscribe ? "/api/newsletter/unsubscribe" : "/api/newsletter", { method: "POST", body: JSON.stringify({ email, consent }) });
      setMessage(result.message); setEmail(""); setConsent(false);
    } catch (problem) { setError(problem.message); }
  }
  return <section className="wrap newsletter-panel" id="newsletter">
    <div><p className="eyebrow">Bakery newsletter</p><h2>Get fresh updates</h2><p>Hear about new treats and seasonal offers.</p></div>
    <form onSubmit={submit}>
      <label>Email address<input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
      {!unsubscribe && <label className="consent"><input type="checkbox" required checked={consent} onChange={(event) => setConsent(event.target.checked)} /> I want bakery news and offers by email.</label>}
      <button className="button button-dark">{unsubscribe ? "Unsubscribe" : "Subscribe"}</button>
      <button type="button" className="text-link" onClick={() => { setUnsubscribe(!unsubscribe); setMessage(""); setError(""); }}>{unsubscribe ? "Subscribe instead" : "Unsubscribe"}</button>
      {message && <p className="notice" role="status">{message}</p>}{error && <p className="error" role="alert">{error}</p>}
    </form>
  </section>;
}

export function CustomerActivity() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    api("/api/customer/activity").then((result) => { if (active) setData(result); })
      .catch((problem) => { if (active) setError(problem.message); });
    return () => { active = false; };
  }, []);
  return <section className="customer-activity">
    <h2 className="subheading">Your shopping tools</h2>
    <div className="inline-actions"><Link className="button button-secondary" to="/wishlist">Wishlist</Link>
      <Link className="button button-secondary" to="/cart">Basket</Link><Link className="button button-secondary" to="/compare">Compare</Link></div>
    {error && <p className="error" role="alert">{error}</p>}
    {data && <>
      <h2 className="subheading">Returns, refunds and exchanges</h2>
      {data.requests.length ? data.requests.map((r) => <article className="order-row" key={r.id}>
        <div><Link to={`/orders/${r.orderId}`}><strong>{r.orderNumber}</strong></Link><p>{r.type} · {r.reason}</p></div><span>{r.status.replaceAll("_", " ")}</span>
      </article>) : <p className="empty-state">No requests yet.</p>}
      <h2 className="subheading">My reviews</h2>
      {data.reviews.length ? data.reviews.map((r) => <article className="order-row" key={r.id}><div>
        <Link to={`/products/${r.slug}`}><strong>{r.productName}</strong></Link><p>{r.rating}/5 · {r.status} · {r.body}</p>
      </div></article>) : <p className="empty-state">Your product reviews will appear here.</p>}
      <h2 className="subheading">Notifications</h2>
      {data.notifications.length ? data.notifications.map((n) => <article className="order-row" key={n.id}><div>
        {n.orderId ? <Link to={`/orders/${n.orderId}`}><strong>{n.title}</strong></Link> : <strong>{n.title}</strong>}<p>{n.body}</p>
      </div></article>) : <p className="empty-state">No order notifications yet.</p>}
    </>}
  </section>;
}

export function DeliveryOperations({ order, onUpdate }) {
  const [agent, setAgent] = useState(order.deliveryAgent || "");
  const [phone, setPhone] = useState(order.deliveryPhone || "");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function update(outcome) {
    setBusy(true); setError("");
    try {
      const { order: updated } = await api(`/api/admin/orders/${order.id}/delivery`, {
        method: "PATCH", body: JSON.stringify({ outcome, agent, phone, note }),
      });
      onUpdate(updated);
    } catch (problem) { setError(problem.message); }
    finally { setBusy(false); }
  }
  if (order.status !== "shipped") return null;
  return <section className="delivery-operations">
    <h3>Delivery attempt</h3><p>Current outcome · {(order.deliveryOutcome || "pending").replaceAll("_", " ")}</p>
    <label>Delivery agent<input value={agent} onChange={(event) => setAgent(event.target.value)} /></label>
    <label>Agent phone<input value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
    <label>Attempt note<input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Reason for failed delivery" /></label>
    <div className="inline-actions"><button disabled={busy} className="button button-secondary" onClick={() => update("out_for_delivery")}>Out for delivery</button>
      <button disabled={busy || note.trim().length < 5} className="button button-secondary" onClick={() => update("failed")}>Record failed attempt</button></div>
    {error && <p className="error" role="alert">{error}</p>}
  </section>;
}

export function downloadInvoice(order) {
  const escape = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const rows = order.items.map((item) => `<tr><td>${escape(item.name)}</td><td>${item.quantity}</td><td>${escape(formatPrice(item.unitPriceMinor * item.quantity))}</td></tr>`).join("");
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><title>Invoice ${escape(order.orderNumber)}</title>
    <style>body{font:16px system-ui;max-width:760px;margin:40px auto;padding:20px}td,th{padding:12px;border-bottom:1px solid #ddd;text-align:left}table{width:100%;border-collapse:collapse}</style>
    <h1>Friend’s Bakery</h1><h2>Order invoice ${escape(order.orderNumber)}</h2><p>${escape(new Date(order.createdAt).toLocaleDateString("en-IN"))}</p>
    <p>${escape(order.shippingAddress.fullName)}<br>${escape(order.shippingAddress.addressLine1)}<br>${escape(order.shippingAddress.city)}, ${escape(order.shippingAddress.postalCode)}</p>
    <table><tr><th>Item</th><th>Quantity</th><th>Amount</th></tr>${rows}</table>
    <p>Subtotal ${escape(formatPrice(order.subtotalMinor))}<br>Discount ${escape(formatPrice(order.discountMinor))}<br>Delivery ${escape(formatPrice(order.shippingMinor))}<br>Tax ${escape(formatPrice(order.taxMinor))}</p>
    <h2>Total ${escape(formatPrice(order.totalMinor))}</h2><p>Cash on delivery · ${escape(order.paymentStatus)}</p></html>`;
  const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url; link.download = `invoice-${order.orderNumber}.html`; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ProfilePicture() {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api("/api/auth/profile").then(({ user }) => setUrl(user.avatarUrl || "")).catch((e) => setError(e.message));
  }, []);
  async function upload(event) {
    event.preventDefault(); setError(""); setBusy(true);
    const form = new FormData(event.currentTarget);
    try {
      const result = await api("/api/customer/avatar", { method: "POST", body: form });
      setUrl(result.avatarUrl); event.target.reset();
    } catch (problem) { setError(problem.message); }
    finally { setBusy(false); }
  }
  async function remove() {
    try { await api("/api/customer/avatar", { method: "DELETE" }); setUrl(""); }
    catch (problem) { setError(problem.message); }
  }
  return <section className="auth-card profile-picture"><h2>Profile picture</h2>
    {url && <img src={url} alt="Your profile" />}
    <form onSubmit={upload}><label>Choose image<input type="file" name="image" accept="image/jpeg,image/png,image/webp,image/avif" required /></label>
      <button className="button button-secondary" disabled={busy}>Upload picture</button></form>
    {url && <button className="text-link" onClick={remove}>Remove picture</button>}
    {error && <p className="error" role="alert">{error}</p>}
  </section>;
}
