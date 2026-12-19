import { useEffect, useState } from "react";
import { api } from "./api.js";

export function BrandManager() {
  const [brands, setBrands] = useState([]);
  const [name, setName] = useState("");
  const [editing, setEditing] = useState("");
  const [error, setError] = useState("");
  function refresh() { return api("/api/admin/brands").then(({ brands: rows }) => setBrands(rows)).catch((e) => setError(e.message)); }
  useEffect(() => { refresh(); }, []);
  async function save(event) {
    event.preventDefault(); setError("");
    try {
      await api(editing ? `/api/admin/brands/${encodeURIComponent(editing)}` : "/api/admin/brands", {
        method: editing ? "PATCH" : "POST", body: JSON.stringify({ name }),
      });
      setName(""); setEditing(""); await refresh();
    } catch (e) { setError(e.message); }
  }
  async function remove(brand) {
    if (!window.confirm(`Delete brand ${brand}?`)) return;
    try { await api(`/api/admin/brands/${encodeURIComponent(brand)}`, { method: "DELETE" }); await refresh(); }
    catch (e) { setError(e.message); }
  }
  return <section><h2 className="subheading">Manage brands</h2>
    <form className="inline-form" onSubmit={save}><label>Brand name<input required value={name} onChange={(e) => setName(e.target.value)} /></label>
      <button className="button button-secondary">{editing ? "Rename brand" : "Add brand"}</button>
      {editing && <button type="button" className="text-link" onClick={() => { setEditing(""); setName(""); }}>Cancel</button>}
    </form>
    {error && <p className="error" role="alert">{error}</p>}
    {brands.map((brand) => <div className="order-row" key={brand.name}><span>{brand.name} · {brand.products} products</span>
      <div className="inline-actions"><button className="text-link" onClick={() => { setEditing(brand.name); setName(brand.name); }}>Edit</button>
        <button className="text-link" disabled={brand.products > 0} onClick={() => remove(brand.name)}>Delete</button></div></div>)}
  </section>;
}

export function CustomerEditor({ customer, onSaved }) {
  const [name, setName] = useState(customer.name);
  const [phone, setPhone] = useState(customer.phone || "");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  async function save(event) {
    event.preventDefault(); setError(""); setMessage("");
    try {
      const { customer: updated } = await api(`/api/admin/customers/${customer.id}/profile`, {
        method: "PATCH", body: JSON.stringify({ name, phone }),
      });
      onSaved(updated); setMessage("Customer details saved.");
    } catch (e) { setError(e.message); }
  }
  return <form className="inline-form" onSubmit={save}>
    <label>Name<input required minLength={2} value={name} onChange={(e) => setName(e.target.value)} /></label>
    <label>Phone<input value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
    <button className="button button-secondary">Save customer details</button>
    {message && <p className="notice" role="status">{message}</p>}{error && <p className="error" role="alert">{error}</p>}
  </form>;
}

export function VariantEditor({ variant, onSaved }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(variant);
  const [error, setError] = useState("");
  function edit() {
    setDraft({ ...variant, price: String(variant.priceMinor / 100), stock: String(variant.stockQuantity) });
    setOpen(true); setError("");
  }
  async function save(event) {
    event.preventDefault();
    try {
      await api(`/api/admin/variants/${variant.id}`, { method: "PATCH", body: JSON.stringify({
        label: draft.label, size: draft.size, color: draft.color, flavor: draft.flavor,
        priceMinor: Math.round(Number(draft.price) * 100), stockQuantity: Number(draft.stock), isDefault: Boolean(draft.isDefault),
      }) });
      setOpen(false); await onSaved();
    } catch (e) { setError(e.message); }
  }
  return <div className="variant-editor">
    <div className="order-row"><span>{variant.label} · ₹{(variant.priceMinor / 100).toFixed(2)} · {variant.stockQuantity} available</span>
      <button type="button" className="text-link" onClick={edit}>Edit option</button></div>
    {open && <form className="inline-form" onSubmit={save}>
      {[["label", "Label"], ["size", "Size"], ["color", "Color"], ["flavor", "Flavor"]].map(([key, label]) => <label key={key}>{label}
        <input required={key === "label"} value={draft[key] || ""} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} /></label>)}
      <label>Price (₹)<input type="number" min="0" step="0.01" required value={draft.price} onChange={(e) => setDraft({ ...draft, price: e.target.value })} /></label>
      <label>Stock<input type="number" min="0" step="1" required value={draft.stock} onChange={(e) => setDraft({ ...draft, stock: e.target.value })} /></label>
      <label className="consent"><input type="checkbox" checked={Boolean(draft.isDefault)} onChange={(e) => setDraft({ ...draft, isDefault: e.target.checked })} /> Default option</label>
      <button className="button button-secondary">Save option</button><button type="button" className="text-link" onClick={() => setOpen(false)}>Cancel</button>
    </form>}
    {error && <p className="error" role="alert">{error}</p>}
  </div>;
}
