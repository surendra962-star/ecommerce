import { useState } from "react";
import { api, formatPrice } from "../api.js";

export default function DeliveryCheck() {
  const [pin, setPin] = useState("");
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  async function check(event) {
    event.preventDefault();
    const current = pin.trim();
    if (!/^\d{6}$/.test(current)) return;
    setBusy(true);
    setResult(null);
    try {
      const delivery = await api(`/api/delivery/serviceability?postalCode=${current}`);
      setResult({ pin: current, delivery });
    } catch (error) { setResult({ pin: current, error: error.message }); }
    finally { setBusy(false); }
  }
  const current = result?.pin === pin ? result : null;
  return <section className="delivery-check">
    <h2>Check delivery availability</h2>
    <form onSubmit={check}>
      <label htmlFor="delivery-pin">Delivery PIN code</label>
      <div><input id="delivery-pin" inputMode="numeric" autoComplete="postal-code" pattern="[0-9]{6}" maxLength={6}
        required value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, ""))} placeholder="Enter 6 digits" />
        <button className="button button-secondary" disabled={busy || pin.length !== 6}>{busy ? "Checking…" : "Check"}</button></div>
    </form>
    {current && <p role="status" className={current.error || !current.delivery?.serviceable ? "error" : "notice"}>
      {current.error || (!current.delivery.serviceable ? current.delivery.message
        : current.delivery.zone?.feeMinor == null ? "Delivery details will be confirmed at checkout."
        : `Delivery available · ${formatPrice(current.delivery.zone.feeMinor)} delivery fee${current.delivery.zone.leadHours ? ` · ${current.delivery.zone.leadHours}h lead time` : ""}.`)}
    </p>}
  </section>;
}
