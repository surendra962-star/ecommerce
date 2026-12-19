import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, formatPrice } from "./api.js";
import { useCompare } from "./compare-context.jsx";
import { productImages } from "./product-image.js";

const attributes = [
  ["Price", (p) => formatPrice(p.priceMinor)],
  ["Availability", (p) => (p.variants?.length ? p.variants.some((v) => v.stockQuantity > 0) : p.stockQuantity > 0) ? "In stock" : "Sold out"],
  ["Category", (p) => p.category],
  ["Rating", (p) => p.ratingCount ? `${p.ratingAverage} / 5 (${p.ratingCount})` : "No reviews yet"],
  ["Serving size", (p) => p.servingSize],
  ["Ingredients", (p) => p.ingredients],
  ["Allergens", (p) => p.allergens],
  ["Shelf life", (p) => p.shelfLife],
  ["Preparation", (p) => p.prepLeadHours ? `${p.prepLeadHours} hours` : ""],
];

export default function ComparePage({ addToCart }) {
  const { slugs, toggle, clear } = useCompare();
  const [result, setResult] = useState(null);
  const key = slugs.join("|");
  useEffect(() => {
    let active = true;
    Promise.all(slugs.map((slug) => api(`/api/products/${encodeURIComponent(slug)}`)
      .then(({ product }) => product).catch(() => ({ slug, unavailable: true }))))
      .then((products) => { if (active) setResult({ key, products }); });
    return () => { active = false; };
  }, [slugs, key]);
  const products = result?.key === key ? result.products : [];
  return <main className="wrap section compare-page">
    <p className="eyebrow">Shopping tools</p><h1 className="page-title">Compare treats</h1>
    <p className="lead">Compare up to four products side by side.</p>
    {!slugs.length ? <div className="empty-state"><p>No products selected yet. Use Compare on any product card to add it here.</p><Link className="button button-dark" to="/shop">Browse products →</Link></div> : <>
      <div className="compare-toolbar"><Link className="text-link" to="/shop">Add more products</Link><button className="text-link" onClick={clear}>Clear comparison</button></div>
      {result?.key !== key ? <p role="status">Loading products…</p> : <div className="compare-scroll"><table className="compare-table">
        <thead><tr><th scope="col">Product</th>{products.map((p) => <th scope="col" key={p.slug}>
          {p.unavailable ? <span>Product unavailable</span> : <><Link to={`/products/${p.slug}`}><img src={productImages(p)[0].url} alt="" />{p.name}</Link>
            {p.variants?.length ? <Link className="button button-secondary" to={`/products/${p.slug}`}>Choose options</Link> : <button className="button button-secondary" disabled={!p.stockQuantity} onClick={() => addToCart(p)}>Add to basket</button>}</>}
          <button className="text-link" onClick={() => toggle(p.slug)}>Remove</button>
        </th>)}</tr></thead>
        <tbody>{attributes.map(([label, read]) => <tr key={label}><th scope="row">{label}</th>{products.map((p) => <td key={p.slug}>{p.unavailable ? "—" : read(p) || "—"}</td>)}</tr>)}</tbody>
      </table></div>}
    </>}
  </main>;
}
