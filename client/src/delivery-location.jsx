import { useState } from "react";
import { api } from "./api.js";

export function distanceKm(lat1, lng1, lat2, lng2) {
  const rad = (n) => n * Math.PI / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2
    + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
}

export function DeliveryLocation({ onSelect }) {
  const [area, setArea] = useState(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function locate() {
    setMessage(""); setArea(null);
    if (!navigator.geolocation) { setMessage("Location is unavailable. Enter your PIN code manually."); return; }
    setBusy(true);
    try {
      const { areas } = await api("/api/delivery/areas");
      if (!areas.length) { setMessage("Location matching is not configured. Enter your PIN code manually."); return; }
      const position = await new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 10000 }));
      const { latitude, longitude } = position.coords;
      const match = areas.map((a) => ({ ...a, distance: distanceKm(latitude, longitude, a.latitude, a.longitude) }))
        .filter((a) => a.distance <= a.radiusKm).sort((a, b) => a.distance - b.distance)[0];
      if (!match) { setMessage("No nearby delivery area found. Enter your PIN code to check manually."); return; }
      setArea(match);
      if (match.postalCodes.length === 1) onSelect(match.postalCodes[0]);
      setMessage(`Nearby area · ${match.name}. Confirm your PIN code below.`);
    } catch { setMessage("Location was unavailable or permission was denied. Enter your PIN code manually."); }
    finally { setBusy(false); }
  }
  return <div className="delivery-location">
    <button type="button" className="button button-secondary" disabled={busy} onClick={locate}>{busy ? "Checking location…" : "Use my location"}</button>
    {message && <p role="status">{message}</p>}
    {area && area.postalCodes.length > 1 && <label>Nearby PIN codes<select defaultValue="" onChange={(e) => onSelect(e.target.value)}>
      <option value="">Choose your PIN</option>{area.postalCodes.map((p) => <option key={p}>{p}</option>)}
    </select></label>}
  </div>;
}

export function ZoneLocationEditor({ zone }) {
  const [latitude, setLatitude] = useState(zone.latitude ?? "");
  const [longitude, setLongitude] = useState(zone.longitude ?? "");
  const [radiusKm, setRadius] = useState(zone.radiusKm ?? "");
  const [message, setMessage] = useState("");
  async function save(event) {
    event.preventDefault();
    try {
      await api(`/api/admin/delivery/areas/${zone.id}`, { method: "PATCH",
        body: JSON.stringify({ latitude: Number(latitude), longitude: Number(longitude), radiusKm: Number(radiusKm) }) });
      setMessage("Location matching saved.");
    } catch (e) { setMessage(e.message); }
  }
  return <details><summary>Location matching</summary><form className="inline-form" onSubmit={save}>
    <label>Latitude<input type="number" min="-90" max="90" step="any" required value={latitude} onChange={(e) => setLatitude(e.target.value)} /></label>
    <label>Longitude<input type="number" min="-180" max="180" step="any" required value={longitude} onChange={(e) => setLongitude(e.target.value)} /></label>
    <label>Radius (km)<input type="number" min="0.1" max="500" step="any" required value={radiusKm} onChange={(e) => setRadius(e.target.value)} /></label>
    <button className="button button-secondary">Save location</button></form>{message && <p role="status">{message}</p>}
  </details>;
}
