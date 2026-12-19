import { formatPrice } from "./api.js";
import { productImages } from "./product-image.js";

export default function AdminOverview({ products, orders, onEdit, onOpenOrder }) {
  const published = products.filter((p) => p.publicationStatus === "published").length;
  const outOfStock = products.filter((p) => p.publicationStatus !== "archived" && p.stockQuantity === 0).length;
  const statuses = ["pending_payment", "paid", "processing", "shipped", "delivered", "cancelled", "refunded"];
  return <section className="operations-overview" aria-label="Product and order overview">
    <div className="overview-heading"><div><p className="eyebrow">At a glance</p><h2>Store activity</h2></div>
      <div className="overview-jumps"><a href="#admin-products">Products ↓</a><a href="#admin-orders">Orders ↓</a></div>
    </div>
    <div className="overview-columns">
      <article className="overview-card">
        <h3>Product catalogue</h3>
        <div className="overview-stats"><span><strong>{published}</strong> Published</span><span><strong>{outOfStock}</strong> Out of stock</span></div>
        <div className="overview-products">{products.slice(0, 5).map((p) => <div className="overview-product" key={p._id}>
          <img src={productImages(p)[0].url} alt="" />
          <div><strong>{p.name}</strong><small>{p.stockQuantity} in stock · {p.publicationStatus}</small></div>
          <button type="button" className="text-link" onClick={() => onEdit(p)}>Edit</button>
        </div>)}</div>
        {!products.length && <p>No products yet.</p>}
      </article>
      <article className="overview-card">
        <h3>Orders by status</h3>
        <div className="overview-statuses">{statuses.map((status) => {
          const count = orders.filter((o) => o.status === status).length;
          return <div className="overview-status" key={status}><span>{status.replaceAll("_", " ")}</span>
            <div className="overview-track"><i style={{ width: `${orders.length ? count / orders.length * 100 : 0}%` }} /></div><strong>{count}</strong></div>;
        })}</div>
        <h4>Recent orders</h4>
        {orders.slice(0, 4).map((o) => <a className="overview-order" href={`#order-${o._id}`} onClick={onOpenOrder} key={o._id}>
          <span>{o.orderNumber} · {o.status.replaceAll("_", " ")}</span><strong>{formatPrice(o.totalMinor)}</strong>
        </a>)}
        {!orders.length && <p>No orders yet.</p>}
      </article>
    </div>
  </section>;
}
