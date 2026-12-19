import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "./api.js";
import { ProductCard } from "./product-card.jsx";
import { getRecentSlugs } from "./browsing-history.js";

export function BrowsingPreferences({ choice, onChoice, open, onOpen, onClose }) {
  return <>
    {!choice && <aside className="cookie-prompt" aria-label="Browsing preferences">
      <div><strong>Your browsing preferences</strong><p>Essential cookies keep your basket and sign-in working. You can also allow a 14-day recently viewed list on this browser.</p></div>
      <div className="cookie-actions"><button onClick={() => onChoice("off")}>Essential only</button><button className="cookie-accept" onClick={() => onChoice("on")}>Allow history</button></div>
    </aside>}
    {open && <div className="preference-backdrop" onClick={onClose}>
      <section className="preference-dialog" role="dialog" aria-modal="true" aria-labelledby="preferences-title" onClick={(event) => event.stopPropagation()}>
        <h2 id="preferences-title">Browsing preferences</h2>
        <p>Essential cookies support your basket and sign-in. Optional browsing history remembers up to eight product pages for 14 days on this browser.</p>
        <p>History is currently <strong>{choice === "on" ? "enabled" : "disabled"}</strong>.</p>
        <div className="cookie-actions"><button onClick={() => onChoice("off")}>Essential only</button><button className="cookie-accept" onClick={() => onChoice("on")}>Allow history</button><button onClick={onClose}>Close</button></div>
      </section>
    </div>}
    <button className="preference-trigger" onClick={onOpen}>Cookie preferences</button>
  </>;
}

export function RecentShelf({ choice, addToCart, toggleWishlist, wishlist }) {
  const [products, setProducts] = useState([]);
  useEffect(() => {
    let active = true;
    const slugs = choice === "on" ? getRecentSlugs() : [];
    Promise.all(slugs.map((slug) => api("/api/products/" + encodeURIComponent(slug)).then(({ product }) => product).catch(() => null)))
      .then((found) => { if (active) setProducts(found.filter(Boolean)); });
    return () => { active = false; };
  }, [choice]);
  if (choice !== "on" || !products.length) return null;
  return <section className="wrap section marketplace-shelf">
    <div className="section-heading"><div><p className="eyebrow">Your browsing history</p><h2>Recently viewed</h2></div><Link className="text-link" to="/shop">Browse all</Link></div>
    <div className="product-grid">{products.slice(0, 4).map((product) => <ProductCard key={product._id} product={product} addToCart={addToCart} toggleWishlist={toggleWishlist} saved={wishlist.some((item) => item._id === product._id)} />)}</div>
  </section>;
}
