import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "./api.js";
import { ProductCard } from "./product-card.jsx";

export function ReorderItem({ item, addToCart }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [productSlug, setProductSlug] = useState("");
  async function reorder() {
    setBusy(true);
    setMessage("");
    try {
      const { product } = await api(`/api/catalogue/items/${encodeURIComponent(item.product)}`);
      setProductSlug(product.slug);
      const variant = item.variantId ? product.variants?.find((option) => option.id === item.variantId) : null;
      if ((item.variantId && !variant) || (!item.variantId && product.variants?.length)) {
        setMessage("The available options have changed. Choose an option on the product page.");
        return;
      }
      const stockQuantity = variant ? variant.stockQuantity : product.stockQuantity;
      if (stockQuantity < item.quantity) {
        setMessage("The previous quantity is unavailable. Check the product for current options.");
        return;
      }
      const added = await addToCart(product, {
        variantId: variant?.id || "", customization: item.customization || "",
        stockQuantity, quantity: item.quantity,
      });
      setMessage(added ? "Added to your basket." : "Could not add the previous quantity. Check your basket and available stock.");
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }
  return <div className="reorder-actions">
    <button className="text-link" disabled={busy || !item.product} onClick={reorder}>{busy ? "Checking…" : "Buy again"}</button>
    {message && <small role="status">{message} {productSlug && <Link to={`/products/${productSlug}`}>View product</Link>}</small>}
  </div>;
}

export function BasketSuggestions({ items, addToCart, toggleWishlist, wishlist }) {
  const [products, setProducts] = useState([]);
  const firstSlug = items[0]?.product?.slug || "";
  const ids = items.map((item) => item.product._id).join("|");
  useEffect(() => {
    let active = true;
    if (!firstSlug) return () => { active = false; };
    async function load() {
      let found = [];
      try {
        const related = await api(`/api/products/${encodeURIComponent(firstSlug)}/related`);
        found = related.products || [];
        if (!found.length) found = (await api("/api/storefront")).featured || [];
      } catch { /* Recommendations are optional. */ }
      if (active) setProducts(found.filter((product) => !ids.split("|").includes(product._id)).slice(0, 4));
    }
    load();
    return () => { active = false; };
  }, [firstSlug, ids]);
  if (!firstSlug || !products.length) return null;
  return <section className="basket-suggestions">
    <div className="section-heading"><div><p className="eyebrow">More from the bakery</p><h2>Complete your basket</h2></div><Link className="text-link" to="/shop">Shop all</Link></div>
    <div className="product-grid">{products.map((product) => <ProductCard key={product._id} product={product} addToCart={addToCart}
      toggleWishlist={toggleWishlist} saved={wishlist.some((item) => item._id === product._id)} />)}</div>
  </section>;
}
