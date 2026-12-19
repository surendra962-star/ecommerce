import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, formatPrice } from "./api.js";
import AdminNavigation from "./admin-navigation.jsx";

export default function CommerceReports({ user }) {
  const [period, setPeriod] = useState("month");
  const [reportKind, setReportKind] = useState("sales");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    if (!user) return () => { active = false; };
    api(`/api/admin/commerce-reports?period=${period}`).then((result) => { if (active) { setData(result); setError(""); } })
      .catch((problem) => { if (active) setError(problem.message); });
    return () => { active = false; };
  }, [period, user]);
  async function exchangeStatus(id, status) {
    try {
      await api(`/api/admin/exchanges/${id}`, { method: "PATCH", body: JSON.stringify({ status }) });
      setData((current) => ({ ...current, exchanges: current.exchanges.map((e) => e.id === id ? { ...e, status } : e) }));
    } catch (problem) { setError(problem.message); }
  }
  async function exportCsv() {
    try {
      const response = await fetch(`/api/admin/commerce-reports?period=${period}&format=csv&kind=${reportKind}`, { credentials: "include" });
      if (!response.ok) throw new Error("Could not export the report.");
      const url = URL.createObjectURL(await response.blob());
      const a = document.createElement("a"); a.href = url; a.download = `${reportKind}-${period}.csv`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (problem) { setError(problem.message); }
  }
  if (!user) return <main className="wrap section"><h1 className="page-title">Admin reports</h1><Link to="/admin/login">Sign in to view reports</Link></main>;
  return <main className="wrap section reports-page">
    <p className="eyebrow">Store operations</p><h1 className="page-title">Reports and inventory</h1>
    <AdminNavigation />
    {error && <p className="error" role="alert">{error}</p>}
    <div className="report-controls"><label>Sales period <select value={period} onChange={(event) => setPeriod(event.target.value)}>
      <option value="day">Daily</option><option value="week">Weekly</option><option value="month">Monthly</option><option value="year">Annual</option>
    </select></label><label>Export report <select value={reportKind} onChange={(event) => setReportKind(event.target.value)}>
      {[["sales", "Sales and COD"], ["orders", "Orders"], ["inventory", "Inventory"], ["replenishment", "Replenishment plan"], ["adjustments", "Stock adjustments"], ["customers", "Customer purchases"], ["bestSellers", "Best sellers"], ["exchanges", "Exchanges"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select></label><button className="button button-secondary" onClick={exportCsv}>Export CSV</button></div>
    {data && <>
      <h2 className="subheading">Sales and COD collections</h2>
      <div className="compare-scroll"><table className="compare-table"><thead><tr><th>Period</th><th>Orders</th><th>Delivered</th><th>Cancelled</th><th>Cash collected</th><th>COD pending</th></tr></thead>
        <tbody>{data.rows.map((r) => <tr key={r.period}><td>{r.period}</td><td>{r.orders}</td><td>{r.delivered}</td><td>{r.cancelled}</td><td>{formatPrice(r.collectedMinor)}</td><td>{r.codPending}</td></tr>)}</tbody>
      </table></div>
      <h2 className="subheading">Recent orders and COD status</h2>{data.orders.map((r) => <div className="order-row" key={r.orderNumber}><strong>{r.orderNumber}</strong><span>{r.status} · {r.paymentStatus} · {formatPrice(r.totalMinor)}</span></div>)}
      <h2 className="subheading">Best sellers</h2>{data.bestSellers.map((p) => <div className="order-row" key={p.name}><strong>{p.name}</strong><span>{p.units} units · {formatPrice(p.valueMinor)}</span></div>)}
      <h2 className="subheading">Inventory</h2>{data.inventory.map((p) => <div className="order-row" key={p.id}><strong>{p.name}</strong><span>{p.quantity === 0 ? "Out of stock" : `${p.quantity} available`}</span></div>)}
      <h2 className="subheading">Replenishment suggestions</h2>
      <p>Based on delivered units from orders placed in the last 30 days, a 14-day demand target and the low-stock buffer. Review before ordering stock.</p>
      {data.replenishment.length ? data.replenishment.map((r) => <div className="order-row" key={r.id}>
        <div><strong>{r.name}</strong><p>{r.stock} in stock · {r.units30Days} delivered in 30 days{r.hasVariants ? " · Combined options" : ""}</p></div>
        <span>Suggested: {r.suggested} units</span>
      </div>) : <p>No published products currently need replenishment under this estimate.</p>}
      <h2 className="subheading">Stock adjustment history</h2>{data.adjustments.map((r) => <div className="order-row" key={r.id}><strong>{r.name || "Archived product"}</strong><span>{r.previousQuantity} → {r.newQuantity} · {new Date(r.createdAt).toLocaleString("en-IN")}</span></div>)}
      <h2 className="subheading">Customer purchases</h2>{data.customers.map((r, index) => <div className="order-row" key={index}><strong>{r.name}</strong><span>{r.orders} orders · {formatPrice(r.collectedMinor)}</span></div>)}
      <h2 className="subheading">Exchange requests</h2>{data.exchanges.length ? data.exchanges.map((r) => <div className="order-row" key={r.id}><div><strong>{r.orderNumber}</strong><p>{r.reason}</p></div>
        <select value={r.status} aria-label={`Exchange status for ${r.orderNumber}`} onChange={(event) => exchangeStatus(r.id, event.target.value)}>
          {["submitted", "under_review", "approved", "rejected", "resolved"].map((s) => <option key={s} value={s}>{s.replaceAll("_", " ")}</option>)}
        </select></div>) : <p>No exchange requests.</p>}
    </>}
  </main>;
}
