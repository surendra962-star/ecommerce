import { useEffect, useState } from "react";
import { api } from "./api.js";
import { ProductCard } from "./product-card.jsx";
import { getRecentSlugs } from "./browsing-history.js";

export function RecommendedShelf({ wishlist, choice, addToCart, toggleWishlist }) {
  const [products, setProducts] = useState([]);
  useEffect(() => {
    let active = true;
    const seeds = [...new Set([...wishlist.map((p) => p.slug), ...(choice === "on" ? getRecentSlugs() : [])])].filter(Boolean).slice(0, 4);
    async function load() {
      const lists = await Promise.all(seeds.map((slug) => api(`/api/products/${encodeURIComponent(slug)}/related`)
        .then((r) => r.products || []).catch(() => [])));
      const seen = new Set(seeds);
      const result = lists.flat().filter((p) => {
        if (seen.has(p.slug)) return false;
        seen.add(p.slug); return true;
      }).slice(0, 4);
      if (active) setProducts(result);
    }
    load();
    return () => { active = false; };
  }, [wishlist, choice]);
  if (!products.length) return null;
  return <section className="wrap marketplace-shelf"><div className="section-heading"><div><p className="eyebrow">Based on your interests</p><h2>Recommended for you</h2></div></div>
    <div className="product-grid">{products.map((p) => <ProductCard key={p._id} product={p} addToCart={addToCart}
      toggleWishlist={toggleWishlist} saved={wishlist.some((w) => w._id === p._id)} />)}</div></section>;
}
