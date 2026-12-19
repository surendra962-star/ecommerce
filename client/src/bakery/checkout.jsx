import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api, formatPrice } from "../api.js";
import { DeliveryLocation } from "../delivery-location.jsx";

function dateInputValue(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

export default function BakeryCheckout({ user, items, onOrder, payments }) {
  const [address, setAddress] = useState({
    label: "Home",
    fullName: user?.name || "",
    phone: user?.phone || "",
    addressLine1: "",
    addressLine2: "",
    city: "Cumbum",
    state: "Andhra Pradesh",
    postalCode: "523333",
    country: "India",
    isDefault: false,
  });
  const [guestEmail, setGuestEmail] = useState(user?.email || "");
  const [addresses, setAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState("new");
  const [saveAddress, setSaveAddress] = useState(false);
  const [quoteResult, setQuoteResult] = useState(null);
  const [serviceabilityResult, setServiceabilityResult] = useState(null);
  const [slotResult, setSlotResult] = useState(null);
  const [deliveryDate, setDeliveryDate] = useState("");
  const [deliverySlotId, setDeliverySlotId] = useState("");
  const [currentTime, setCurrentTime] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [couponInput, setCouponInput] = useState(searchParams.get("coupon") || "");
  const couponCode = searchParams.get("coupon") || "";
  const postalCode = address.postalCode?.replace(/\s/g, "") || "";
  const postalCodeValid = /^\d{6}$/.test(postalCode);
  const cartSignature = items
    .map((item) => `${item.product._id}:${item.variantId || ""}:${item.quantity}`)
    .sort()
    .join("|");
  const quoteKey = JSON.stringify([couponCode, postalCode, cartSignature]);
  const slotKey = postalCodeValid && deliveryDate ? `${postalCode}:${deliveryDate}` : "";
  const quote = quoteResult?.key === quoteKey ? quoteResult.quote : null;
  const quoteError = quoteResult?.key === quoteKey ? quoteResult.error : "";
  const serviceability = postalCodeValid && serviceabilityResult?.postalCode === postalCode
    ? serviceabilityResult.result
    : null;
  const slots = slotKey && slotResult?.key === slotKey ? slotResult.slots : [];
  const slotError = slotKey && slotResult?.key === slotKey ? slotResult.error : "";

  useEffect(() => {
    let active = true;
    if (user) {
      api("/api/auth/profile").then(({ user: customer }) => {
        if (!active) return;
        const saved = customer.addresses || [];
        setAddresses(saved);
        const defaultAddress = saved.find((item) => item.isDefault);
        if (defaultAddress) {
          setSelectedAddressId(defaultAddress._id);
          setAddress(defaultAddress);
        }
      }).catch((problem) => { if (active) setError(problem.message); });
    }
    return () => { active = false; };
  }, [user]);

  useEffect(() => {
    let active = true;
    api("/api/checkout/quote", { method: "POST", body: JSON.stringify({ couponCode, postalCode }) })
      .then(({ quote: current }) => {
        if (active) setQuoteResult({ key: quoteKey, quote: current, error: "" });
      })
      .catch((problem) => {
        if (active) setQuoteResult({ key: quoteKey, quote: null, error: problem.message });
      });
    return () => { active = false; };
  }, [couponCode, postalCode, quoteKey]);

  useEffect(() => {
    let active = true;
    if (!postalCodeValid) return () => { active = false; };
    api(`/api/delivery/serviceability?postalCode=${postalCode}`)
      .then((result) => {
        if (active) setServiceabilityResult({ postalCode, result });
      })
      .catch((problem) => {
        if (active) setServiceabilityResult({
          postalCode,
          result: { serviceable: false, message: problem.message },
        });
      });
    return () => { active = false; };
  }, [postalCode, postalCodeValid]);

  useEffect(() => {
    let active = true;
    if (!slotKey) return () => { active = false; };
    api(`/api/delivery/slots?postalCode=${postalCode}&date=${deliveryDate}`)
      .then((result) => {
        if (!active) return;
        const availableSlots = result.slots || [];
        setSlotResult({ key: slotKey, slots: availableSlots, error: "" });
        if (!availableSlots.some((slot) => slot.id === deliverySlotId)) setDeliverySlotId("");
      })
      .catch((problem) => {
        if (active) setSlotResult({ key: slotKey, slots: [], error: problem.message });
      });
    return () => { active = false; };
  }, [postalCode, deliveryDate, deliverySlotId, slotKey]);

  useEffect(() => {
    const timer = window.setTimeout(() => setCurrentTime(Date.now()), 0);
    return () => window.clearTimeout(timer);
  }, []);

  function chooseAddress(id) {
    setSelectedAddressId(id);
    setSaveAddress(false);
    const saved = addresses.find((item) => item._id === id);
    setAddress(saved ? { ...saved } : {
      label: "Home", fullName: user?.name || "", phone: "", addressLine1: "", addressLine2: "",
      city: "Cumbum", state: "Andhra Pradesh", postalCode: "523333", country: "India", isDefault: false,
    });
  }

  const earliestDate = (() => {
    const hours = Math.max(quote?.zone?.leadHours || 0, ...items.map((item) => item.product?.prepLeadHours || 0));
    return currentTime === null ? "" : dateInputValue(new Date(currentTime + hours * 60 * 60 * 1000));
  })();

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (!quote?.configured) throw new Error("Checkout is unavailable until the store configures shipping, tax, and a serviceable PIN code.");
      if (serviceability && serviceability.serviceable === false) throw new Error(serviceability.message || "This PIN code is outside the delivery area.");
      if (slots.length && (!deliveryDate || !deliverySlotId)) throw new Error("Choose a delivery date and time slot.");
      if (!user && !guestEmail) throw new Error("Enter an email so we can send your order confirmation.");
      if (saveAddress && user) {
        const endpoint = selectedAddressId === "new" ? "/api/auth/addresses" : `/api/auth/addresses/${selectedAddressId}`;
        const addressDetails = {
          label: address.label,
          fullName: address.fullName,
          phone: address.phone,
          addressLine1: address.addressLine1,
          addressLine2: address.addressLine2,
          city: address.city,
          state: address.state,
          postalCode: address.postalCode,
          country: address.country,
          isDefault: address.isDefault,
        };
        const { addresses: saved } = await api(endpoint, {
          method: selectedAddressId === "new" ? "POST" : "PATCH", body: JSON.stringify(addressDetails),
        });
        setAddresses(saved);
      }
      if (!payments?.codEnabled) throw new Error("Cash on delivery is currently unavailable.");
      const payload = {
        shippingAddress: address, couponCode, paymentMethod: "cod",
        deliveryDate: deliveryDate || null, deliverySlotId: deliverySlotId || null,
        ...(!user ? { guestEmail, guestName: address.fullName } : {}),
      };
      const { order, lookupToken } = await api("/api/orders", { method: "POST", body: JSON.stringify(payload) });
      onOrder(order, lookupToken);
      navigate(`/orders/${order._id}`, { state: { message: `Order ${order.orderNumber} received. The store will confirm it shortly. Pay cash on delivery.`, lookupToken } });
    } catch (problem) { setError(problem.message); }
    finally { setBusy(false); }
  }

  return (
    <main className="wrap section">
      <p className="eyebrow">Almost yours</p>
      <h1 className="page-title">Delivery details</h1>
      {!user && <p className="lead">Checkout as a guest, or <Link to="/account">sign in</Link> to use saved addresses. Keep your order number, email, and phone to look the order up later.</p>}
      <div className="checkout-layout">
        <form className="auth-card address-form" onSubmit={submit}>
          {error && <p className="error" role="alert">{error}</p>}
          {!user && <label>Email for order updates<input type="email" required value={guestEmail} onChange={(event) => setGuestEmail(event.target.value)} autoComplete="email" /></label>}
          <h2>Delivery address</h2>
          <DeliveryLocation onSelect={(postalCode) => setAddress((current) => ({ ...current, postalCode }))} />
          {user && <label>Choose a saved address
            <select value={selectedAddressId} onChange={(event) => chooseAddress(event.target.value)}>
              <option value="new">Enter a new address</option>
              {addresses.map((saved) => <option key={saved._id} value={saved._id}>{saved.label} · {saved.addressLine1}, {saved.city}</option>)}
            </select>
          </label>}
          {[["fullName", "Full name"], ["phone", "Phone"], ["addressLine1", "Address"], ["addressLine2", "Apartment, suite (optional)"], ["city", "City"], ["state", "State"], ["postalCode", "PIN code"]].map(([key, label]) => (
            <label key={key}>{label}<input required={key !== "addressLine2"} value={address[key]} onChange={(event) => setAddress({ ...address, [key]: event.target.value })} autoComplete={key === "postalCode" ? "postal-code" : "on"} /></label>
          ))}
          {serviceability && <p className={serviceability.serviceable ? "notice" : "error"} role="status">{serviceability.serviceable ? `Delivering to ${serviceability.zone?.name || "your area"}${quote?.zone?.feeMinor != null ? ` · ${formatPrice(quote.zone.feeMinor)} delivery` : ""}.` : serviceability.message}</p>}
          <label>Delivery date<input type="date" min={earliestDate} value={deliveryDate} onChange={(event) => setDeliveryDate(event.target.value)} /></label>
          {slotError && <p className="error" role="alert">{slotError}</p>}
          {slots.length > 0 && <label>Time slot<select required value={deliverySlotId} onChange={(event) => setDeliverySlotId(event.target.value)}>
            <option value="">Choose a slot</option>
            {slots.map((slot) => <option key={slot.id} value={slot.id}>{slot.label} · {slot.remaining} remaining</option>)}
          </select></label>}
          {user && <label className="consent"><input type="checkbox" checked={saveAddress} onChange={(event) => setSaveAddress(event.target.checked)} /> {selectedAddressId === "new" ? "Save this address to my account" : "Save changes to this address"}</label>}
          <section className="delivery-check"><h2>Cash on delivery</h2>
            <p>{payments?.codEnabled ? "Pay the final amount in cash when your order arrives." : "Cash on delivery is currently unavailable."}</p>
          </section>
          <button className="button button-dark full-width" disabled={busy || !items.length || !quote?.configured || !payments?.codEnabled}>
            {busy ? "Placing your order…" : "Confirm COD order"} <span>→</span>
          </button>
        </form>
        <aside className="summary">
          <h2>Order summary</h2>
          <div className="checkout-coupon">
            <label htmlFor="checkout-coupon">Coupon code</label>
            <div><input id="checkout-coupon" value={couponInput} onChange={(event) => setCouponInput(event.target.value)} />
              <button type="button" className="button button-secondary" onClick={() => {
                const next = new URLSearchParams(searchParams);
                if (couponInput.trim()) next.set("coupon", couponInput.trim());
                else next.delete("coupon");
                setSearchParams(next);
              }}>Apply</button></div>
          </div>
          {quoteError && <p className="error" role="alert">{quoteError}</p>}
          {items.map((item) => <p key={`${item.product._id}-${item.variantId || ""}`}><span>{item.product.name}{item.variant?.label ? ` · ${item.variant.label}` : ""} × {item.quantity}</span><strong>{formatPrice(item.product.priceMinor * item.quantity)}</strong></p>)}
          {quote && <>
            <p><span>Subtotal</span><strong>{formatPrice(quote.subtotalMinor)}</strong></p>
            {quote.discountMinor > 0 && <p><span>Coupon {quote.couponCode}</span><strong>−{formatPrice(quote.discountMinor)}</strong></p>}
            <p><span>Delivery</span><strong>{quote.configured ? formatPrice(quote.shippingMinor) : "Not configured"}</strong></p>
            <p><span>Tax</span><strong>{quote.configured ? formatPrice(quote.taxMinor) : "Not configured"}</strong></p>
            {quote.configured && <p className="summary-total"><span>Total</span><strong>{formatPrice(quote.totalMinor)}</strong></p>}
          </>}
          {!quote?.configured && <p className="error">The store must configure delivery charges, tax, and serviceable PIN codes before accepting orders.</p>}
        </aside>
      </div>
    </main>
  );
}
