import { Link } from "react-router-dom";
import { formatPrice } from "./api.js";
import { productImages } from "./product-image.js";
import { CompareButton } from "./compare-context.jsx";

export function ProductCard({ product, addToCart, toggleWishlist, saved, moveToBasket }) {
  const image = productImages(product)[0];
  const variants = product.variants || [];
  const available = variants.length ? variants.reduce((sum, option) => sum + option.stockQuantity, 0) : product.stockQuantity;
  const prices = variants.map((option) => option.priceMinor);
  const minPrice = prices.length ? Math.min(...prices) : product.priceMinor;
  const maxPrice = prices.length ? Math.max(...prices) : product.priceMinor;
  return (
    <article className="product-card">
      <Link to={`/products/${product.slug}`} className="product-image">
        <img src={image.url} alt={image.alt || product.name} loading="lazy" width="640" height="480" />
      </Link>
      {product.compareAtPriceMinor > product.priceMinor && <span className="product-badge">Offer</span>}
      <button className={`save-product ${saved ? "saved" : ""}`} onClick={() => toggleWishlist(product)} aria-label={saved ? `Remove ${product.name} from saved products` : `Save ${product.name}`}>{saved ? "♥" : "♡"}</button>
      <div className="product-meta">
        <div><p className="eyebrow">{product.brand || product.category}</p><Link to={`/products/${product.slug}`}><h3>{product.name}</h3></Link>{product.ratingCount > 0 && <small className="rating">★ {product.ratingAverage} <span>({product.ratingCount})</span></small>}</div>
        <div className="product-prices"><strong>{minPrice !== maxPrice ? "From " : ""}{formatPrice(minPrice)}</strong>{!variants.length && product.compareAtPriceMinor > product.priceMinor && <del>{formatPrice(product.compareAtPriceMinor)}</del>}</div>
      </div>
      <p className={`product-availability ${available ? "" : "out-of-stock"}`}>
        {available ? available < 5 ? `Only ${available} left` : "In stock" : "Currently unavailable"}
      </p>
      <CompareButton product={product} />
      {product.variants?.length
        ? <Link className="button button-secondary add-button" to={`/products/${product.slug}`}>Choose options <span>→</span></Link>
        : <button className="button button-secondary add-button" disabled={!product.stockQuantity} onClick={() => moveToBasket ? moveToBasket(product) : addToCart(product)}>{product.stockQuantity ? moveToBasket ? "Move to basket" : "Add to basket" : "Sold out"} <span>{product.stockQuantity ? "+" : "×"}</span></button>}
    </article>
  );
}
