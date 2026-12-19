import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, formatPrice } from "./api.js";
import { productImages } from "./product-image.js";

export function SavedForLater({ lines, remove, addToCart }) {
  const [products, setProducts] = useState({});
  const [message, setMessage] = useState("");
  useEffect(() => {
    let active = true;
    Promise.all([...new Set(lines.map((line) => line.productId))].map(async (id) => {
      try { return [id, (await api(`/api/catalogue/items/${encodeURIComponent(id)}`)).product]; }
      catch { return [id, null]; }
    })).then((entries) => { if (active) setProducts(Object.fromEntries(entries)); });
    return () => { active = false; };
  }, [lines]);
  async function restore(line) {
    const product = products[line.productId];
    if (!product) return;
    const variant = line.variantId ? product.variants?.find((v) => v.id === line.variantId) : null;
    if ((line.variantId && !variant) || (!line.variantId && product.variants?.length)) {
      setMessage("Product options have changed. Choose an option on the product page."); return;
    }
    const stockQuantity = variant ? variant.stockQuantity : product.stockQuantity;
    const added = await addToCart(product, { variantId: line.variantId, customization: line.customization, quantity: line.quantity, stockQuantity });
    if (added) { remove(line.key); setMessage("Moved to your basket."); }
    else setMessage("Could not move this item. Check available stock.");
  }
  if (!lines.length) return null;
  return <section className="saved-later"><h2 className="subheading">Saved for later</h2>
    {message && <p role="status" className="notice">{message}</p>}
    {lines.map((line) => {
      const product = products[line.productId];
      return <article className="cart-item" key={line.key}>
        <img src={product ? productImages(product)[0].url : "/store/illustrations/snacks.svg"} alt="" />
        <div>{product ? <Link to={`/products/${product.slug}`}><h3>{product.name}</h3></Link> : <h3>{line.name || "Product unavailable"}</h3>}
          <p>Quantity {line.quantity}{line.customization ? ` · ${line.customization}` : ""}</p>
          <div className="inline-actions"><button className="text-link" disabled={!product} onClick={() => restore(line)}>Move to basket</button>
            <button className="text-link" onClick={() => remove(line.key)}>Remove</button></div>
        </div><strong>{product ? formatPrice((product.variants?.find((v) => v.id === line.variantId)?.priceMinor ?? product.priceMinor) * line.quantity) : "Unavailable"}</strong>
      </article>;
    })}
  </section>;
}
