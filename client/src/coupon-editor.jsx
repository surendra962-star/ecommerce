import { useState } from "react";
import { api } from "./api.js";

export default function CouponEditor({ coupon, onSaved, onDeleted }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [minimum, setMinimum] = useState("");
  const [expires, setExpires] = useState("");
  const [error, setError] = useState("");
  function edit() {
    setValue(String(coupon.discountType === "percent" ? coupon.discountValue : coupon.discountValue / 100));
    setMinimum(String(coupon.minimumSubtotalMinor / 100));
    setExpires(coupon.expiresAt ? new Date(new Date(coupon.expiresAt).getTime() + 330 * 60000).toISOString().slice(0, 10) : "");
    setOpen(true);
  }
  async function save(event) {
    event.preventDefault();
    try {
      const changes = {
        discountValue: coupon.discountType === "percent" ? Number(value) : Math.round(Number(value) * 100),
        minimumSubtotalMinor: Math.round(Number(minimum) * 100),
        expiresAt: expires ? new Date(`${expires}T23:59:59+05:30`).toISOString() : null,
      };
      await api(`/api/admin/coupons/${coupon.id}`, { method: "PATCH", body: JSON.stringify(changes) });
      onSaved(changes); setOpen(false); setError("");
    } catch (problem) { setError(problem.message); }
  }
  async function remove() {
    if (!window.confirm("Remove this coupon? Previously used coupons will be deactivated.")) return;
    try {
      const result = await api(`/api/admin/coupons/${coupon.id}`, { method: "DELETE" });
      if (result.deleted) onDeleted(); else onSaved({ active: false });
      setOpen(false);
    } catch (problem) { setError(problem.message); }
  }
  return <div className="coupon-editor">
    {!open ? <button className="text-link" onClick={edit}>Edit</button> : <form className="auth-card" onSubmit={save}>
      <label>Discount {coupon.discountType === "percent" ? "(%)" : "(₹)"}<input type="number" min={coupon.discountType === "percent" ? "1" : "0.01"} step={coupon.discountType === "percent" ? "1" : "0.01"} required value={value} onChange={(e) => setValue(e.target.value)} /></label>
      <label>Minimum spend (₹)<input type="number" min="0" step="0.01" value={minimum} onChange={(e) => setMinimum(e.target.value)} /></label>
      <label>Expiry<input type="date" value={expires} onChange={(e) => setExpires(e.target.value)} /></label>
      <button className="button button-secondary">Save</button><button type="button" className="text-link" onClick={() => setOpen(false)}>Cancel</button>
    </form>}
    <button className="text-link" onClick={remove}>Delete</button>
    {error && <p className="error" role="alert">{error}</p>}
  </div>;
}
