import { useCallback, useEffect, useState } from "react";
import { api, formatPrice } from "../api.js";
import { ZoneLocationEditor } from "../delivery-location.jsx";

const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export default function AdminBakeryOps({ user }) {
  const [zones, setZones] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [backups, setBackups] = useState([]);
  const [audit, setAudit] = useState([]);
  const [searchQueries, setSearchQueries] = useState([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [zoneForm, setZoneForm] = useState({ name: "Cumbum town", postalCodes: "523333", fee: "0", minimum: "0", leadHours: "2" });
  const [slotForm, setSlotForm] = useState({ zoneId: "", weekday: "0", startTime: "10:00", endTime: "12:00", capacity: "20" });

  const refresh = useCallback(async () => {
    const [zoneResult, noteResult, backupResult, auditResult, searchResult] = await Promise.all([
      api("/api/admin/delivery/zones"),
      api("/api/admin/notifications"),
      api("/api/admin/backups"),
      api("/api/admin/audit"),
      api("/api/search/analytics"),
    ]);
    setZones(zoneResult.zones);
    setNotifications(noteResult.notifications);
    setBackups(backupResult.backups);
    setAudit(auditResult.events);
    setSearchQueries(searchResult.queries);
    if (zoneResult.zones[0] && !slotForm.zoneId) setSlotForm((current) => ({ ...current, zoneId: zoneResult.zones[0].id }));
  }, [slotForm.zoneId]);

  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    Promise.resolve()
      .then(refresh)
      .catch((problem) => { if (active) setError(problem.message); });
    const interval = window.setInterval(() => {
      api("/api/admin/notifications?unread=true").then(({ notifications: found }) => {
        if (active && found.length) setNotifications((current) => {
          const map = new Map(current.map((item) => [item.id, item]));
          found.forEach((item) => map.set(item.id, item));
          return Array.from(map.values());
        });
      }).catch((problem) => { if (active) setError(problem.message); });
    }, 10_000);
    return () => { active = false; window.clearInterval(interval); };
  }, [user, refresh]);

  async function createZone(event) {
    event.preventDefault();
    setError("");
    try {
      await api("/api/admin/delivery/zones", {
        method: "POST",
        body: JSON.stringify({
          name: zoneForm.name,
          postalCodes: zoneForm.postalCodes.split(",").map((code) => code.trim()).filter(Boolean),
          feeMinor: Math.round(Number(zoneForm.fee) * 100),
          minimumSubtotalMinor: Math.round(Number(zoneForm.minimum || 0) * 100),
          leadHours: Number(zoneForm.leadHours),
        }),
      });
      setNotice("Delivery zone saved.");
      await refresh();
    } catch (problem) { setError(problem.message); }
  }

  async function createSlot(event) {
    event.preventDefault();
    setError("");
    try {
      await api("/api/admin/delivery/slots", {
        method: "POST",
        body: JSON.stringify({
          zoneId: slotForm.zoneId,
          weekday: Number(slotForm.weekday),
          startTime: slotForm.startTime,
          endTime: slotForm.endTime,
          capacity: Number(slotForm.capacity),
        }),
      });
      setNotice("Delivery slot saved.");
      await refresh();
    } catch (problem) { setError(problem.message); }
  }

  async function markRead(id) {
    setError("");
    try {
      await api(`/api/admin/notifications/${id}/read`, { method: "PATCH" });
      setNotifications((current) => current.map((item) => item.id === id ? { ...item, status: "read" } : item));
    } catch (problem) { setError(problem.message); }
  }

  async function createBackup() {
    setError("");
    try {
      await api("/api/admin/backups", { method: "POST" });
      setNotice("Database backup created. Test a restore before you rely on it.");
      await refresh();
    } catch (problem) { setError(problem.message); }
  }

  async function restoreBackup(name) {
    if (!window.confirm(`Restore ${name}? The app should be restarted after a restore.`)) return;
    setError("");
    try {
      const result = await api("/api/admin/backups/restore", { method: "POST", body: JSON.stringify({ name }) });
      setNotice(result.note || "Backup restored. Restart the desktop app.");
    } catch (problem) { setError(problem.message); }
  }

  return (
    <section className="bakery-ops">
      <h2 className="subheading">Bakery operations</h2>
      {error && <p className="error" role="alert">{error}</p>}
      {notice && <p className="notice" role="status">{notice}</p>}
      <div className="admin-notifications persistent-alerts">
        <h3>Persistent order alerts</h3>
        <p>These stay in the database. The desktop app also shows macOS notifications even if this page is closed.</p>
        {notifications.length === 0 && <p>No stored alerts yet.</p>}
        {notifications.map((item) => (
          <article className="order-row" key={item.id}>
            <div><strong>{item.title}</strong><p>{item.body} · {new Date(item.createdAt).toLocaleString("en-IN")} · {item.status}</p></div>
            {item.status !== "read" && <button className="button button-secondary" onClick={() => markRead(item.id)}>Mark read</button>}
          </article>
        ))}
      </div>
      <form className="auth-card" onSubmit={createZone}>
        <h3>Delivery zone</h3>
        <label>Name<input required value={zoneForm.name} onChange={(event) => setZoneForm({ ...zoneForm, name: event.target.value })} /></label>
        <label>PIN codes (comma separated)<input required value={zoneForm.postalCodes} onChange={(event) => setZoneForm({ ...zoneForm, postalCodes: event.target.value })} /></label>
        <label>Fee (₹)<input type="number" min="0" step="0.01" value={zoneForm.fee} onChange={(event) => setZoneForm({ ...zoneForm, fee: event.target.value })} /></label>
        <label>Minimum order (₹)<input type="number" min="0" step="0.01" value={zoneForm.minimum} onChange={(event) => setZoneForm({ ...zoneForm, minimum: event.target.value })} /></label>
        <label>Lead hours<input type="number" min="0" value={zoneForm.leadHours} onChange={(event) => setZoneForm({ ...zoneForm, leadHours: event.target.value })} /></label>
        <button className="button button-dark">Save zone</button>
      </form>
      <form className="auth-card" onSubmit={createSlot}>
        <h3>Delivery time slot</h3>
        <label>Zone<select required value={slotForm.zoneId} onChange={(event) => setSlotForm({ ...slotForm, zoneId: event.target.value })}>
          <option value="">Select zone</option>
          {zones.map((zone) => <option key={zone.id} value={zone.id}>{zone.name}</option>)}
        </select></label>
        <label>Weekday<select value={slotForm.weekday} onChange={(event) => setSlotForm({ ...slotForm, weekday: event.target.value })}>
          {weekdays.map((day, index) => <option key={day} value={index}>{day}</option>)}
        </select></label>
        <label>Start<input type="time" required value={slotForm.startTime} onChange={(event) => setSlotForm({ ...slotForm, startTime: event.target.value })} /></label>
        <label>End<input type="time" required value={slotForm.endTime} onChange={(event) => setSlotForm({ ...slotForm, endTime: event.target.value })} /></label>
        <label>Capacity<input type="number" min="1" value={slotForm.capacity} onChange={(event) => setSlotForm({ ...slotForm, capacity: event.target.value })} /></label>
        <button className="button button-dark">Save slot</button>
      </form>
      {zones.map((zone) => (
        <article key={zone.id} className="admin-order">
          <strong>{zone.name}</strong>
          <p>{zone.postalCodes.join(", ")} · {formatPrice(zone.feeMinor)} · {zone.leadHours}h lead</p>
          <ZoneLocationEditor zone={zone} />
          {(zone.slots || []).map((slot) => <p key={slot.id}>{weekdays[slot.weekday]} {slot.label} · cap {slot.capacity}</p>)}
        </article>
      ))}
      <section>
        <h3>Backups</h3>
        <button className="button button-secondary" onClick={createBackup}>Create SQLite backup</button>
        {backups.map((backup) => (
          <article className="order-row" key={backup.name}>
            <div><strong>{backup.name}</strong><p>{Math.round(backup.bytes / 1024)} KB · {new Date(backup.createdAt).toLocaleString("en-IN")}</p></div>
            <button className="button button-secondary" onClick={() => restoreBackup(backup.name)}>Restore</button>
          </article>
        ))}
      </section>
      <section>
        <h3>Search analytics</h3>
        {searchQueries.length === 0 && <p>No search queries recorded yet.</p>}
        {searchQueries.map((row) => <p key={row.query}>{row.query} · {row.searches} searches · avg {Math.round(row.averageResults || 0)} results</p>)}
      </section>
      <section>
        <h3>Admin audit</h3>
        {audit.slice(0, 12).map((event) => <p key={event.id}>{event.action} · {event.entityType} {event.entityId} · {new Date(event.createdAt).toLocaleString("en-IN")}</p>)}
      </section>
      <p className="empty-state">Add cake size, flavour and weight options from each product editor. Razorpay refunds can only be started from an approved cancellation or return on a captured payment.</p>
    </section>
  );
}
