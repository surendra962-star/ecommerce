import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, formatPrice } from "../api.js";
import { ProductCard } from "../product-card.jsx";
import { productImages } from "../product-image.js";
import { CompareButton } from "../compare-context.jsx";
import DeliveryCheck from "./delivery-check.jsx";

export default function BakeryProductDetail({ products, addToCart, toggleWishlist, wishlist, user, orders }) {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);
  const product = products.find((item) => item.slug === slug);
  const variants = product?.variants || [];
  const defaultVariant = variants.find((item) => item.isDefault) || variants[0] || null;
  const selectionKey = product ? `${product._id}:${defaultVariant?.id || ""}` : "";
  const [selection, setSelection] = useState({ key: "", variantId: "", customization: "" });
  if (selection.key !== selectionKey) {
    setSelection({
      key: selectionKey,
      variantId: defaultVariant?.id || "",
      customization: "",
    });
  }
  const selectedVariantId = selection.variantId;
  const setSelectedVariantId = (variantId) => setSelection((current) => ({ ...current, variantId }));
  const customization = selection.customization;
  const setCustomization = (value) => setSelection((current) => ({ ...current, customization: value }));
  const [reviews, setReviews] = useState([]);
  const [selectedImage, setSelectedImage] = useState(0);
  const [reviewForm, setReviewForm] = useState({ rating: 5, title: "", body: "" });
  const [reviewMessage, setReviewMessage] = useState("");
  const [reviewError, setReviewError] = useState("");
  const [relatedResult, setRelatedResult] = useState(null);
  const [together, setTogether] = useState([]);
  useEffect(() => {
    let active = true;
    if (!product) return () => { active = false; };
    api(`/api/products/${encodeURIComponent(product.slug)}/reviews`)
      .then(({ reviews: found }) => {
        if (active) {
          setReviews(found);
          setSelectedImage(0);
        }
      })
      .catch((error) => { if (active) setReviewError(error.message); });
    return () => { active = false; };
  }, [product]);
  useEffect(() => {
    let active = true;
    api(`/api/products/${encodeURIComponent(slug)}/related`)
      .then(({ products: found }) => { if (active) setRelatedResult({ slug, products: found }); })
      .catch((error) => { if (active) setRelatedResult({ slug, error: error.message }); });
    return () => { active = false; };
  }, [slug]);
  useEffect(() => {
    let active = true;
    api(`/api/products/${encodeURIComponent(slug)}/also-bought`)
      .then(({ products: found }) => { if (active) setTogether(found); }).catch(() => {});
    return () => { active = false; };
  }, [slug]);
  if (!product) return <main className="wrap section"><h1 className="page-title">Product not found</h1><Link to="/shop">Return to the collection</Link></main>;
  const selectedVariant = variants.find((item) => item.id === selectedVariantId) || defaultVariant;
  const priceMinor = selectedVariant ? selectedVariant.priceMinor : product.priceMinor;
  const compareAt = selectedVariant?.compareAtPriceMinor || product.compareAtPriceMinor;
  const stockQuantity = selectedVariant ? selectedVariant.stockQuantity : product.stockQuantity;
  const maxQuantity = Math.min(99, stockQuantity || 0);
  const selectedQuantity = Math.max(1, Math.min(quantity, maxQuantity || 1));
  async function addSelection(goToCheckout = false) {
    setAdding(true);
    try {
      const added = await addToCart(product, { variantId: selectedVariantId, customization, stockQuantity, quantity: selectedQuantity });
      if (added && goToCheckout) navigate("/checkout");
    } finally { setAdding(false); }
  }
  const currentRelatedResult = relatedResult?.slug === slug ? relatedResult : null;
  const relatedProducts = currentRelatedResult?.products || [];
  const relatedLoading = !currentRelatedResult;
  const relatedError = currentRelatedResult?.error || "";
  const saved = wishlist.some((item) => item._id === product._id);
  const reviewOrder = orders.find((order) => ["paid", "processing", "shipped", "delivered"].includes(order.status)
    && (order.paymentMethod !== "cod" || order.paymentStatus === "paid")
    && order.items?.some((item) => item.product === product._id));
  const reviewCount = reviews.length || product.ratingCount;
  const reviewAverage = reviews.length
    ? Math.round(reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length * 10) / 10
    : product.ratingAverage;
  async function submitReview(event) {
    event.preventDefault();
    setReviewMessage("");
    setReviewError("");
    try {
      await api(`/api/products/${encodeURIComponent(product.slug)}/reviews`, {
        method: "POST",
        body: JSON.stringify({ ...reviewForm, orderId: reviewOrder._id }),
      });
      setReviewForm({ rating: 5, title: "", body: "" });
      setReviewMessage("Thank you. Your verified-purchase review has been submitted for moderation.");
    } catch (error) {
      setReviewError(error.message);
    }
  }
  const images = productImages(product);
  const foodFacts = [
    ["Ingredients", product.ingredients],
    ["Allergens", product.allergens],
    ["Serving size", product.servingSize],
    ["Shelf life", product.shelfLife],
    ["Preparation lead time", product.prepLeadHours ? `${product.prepLeadHours} hours` : ""],
    ["Storage", product.storageInstructions],
  ].filter(([, value]) => value);
  return <>
    <main className="wrap product-detail">
      <div>
        <div className="detail-image"><img src={images[selectedImage]?.url || images[0].url} alt={images[selectedImage]?.alt || product.name} /></div>
        {images.length > 1 && <div className="image-gallery" aria-label="Product image gallery">{images.map((image, index) => <button key={`${image.url}-${index}`} aria-label={`View product image ${index + 1}`} aria-pressed={selectedImage === index} onClick={() => setSelectedImage(index)}><img src={image.url} alt={image.alt || `${product.name}, view ${index + 1}`} /></button>)}</div>}
      </div>
      <div className="detail-copy">
        <p className="eyebrow">{product.brand ? <Link to={`/shop?brand=${encodeURIComponent(product.brand)}`}>{product.brand}</Link> : product.category}{product.subcategory ? ` · ${product.subcategory}` : ""}{product.isBundle ? " · Bundle" : ""}</p>
        <h1>{product.name}</h1>
        <p className="detail-price">{formatPrice(priceMinor)}{compareAt > priceMinor && <del>{formatPrice(compareAt)}</del>}</p>
        {reviewCount > 0 && <p className="rating">★ {reviewAverage} <span>· {reviewCount} reviews</span></p>}
        <p className="lead">{product.description}</p>
        {product.occasionTags?.length > 0 && <p className="occasion-tags">{product.occasionTags.map((tag) => <span key={tag}>{tag}</span>)}</p>}
        {variants.length > 0 && <fieldset className="variant-picker"><legend>Choose size, flavour or weight</legend>{variants.map((variant) => (
          <label key={variant.id} className={selectedVariantId === variant.id ? "selected" : ""}>
            <input type="radio" name="variant" checked={selectedVariantId === variant.id} onChange={() => setSelectedVariantId(variant.id)} />
            <span>{variant.label}{variant.size ? ` · ${variant.size}` : ""}{variant.color ? ` · ${variant.color}` : ""}{variant.flavor ? ` · ${variant.flavor}` : ""}{variant.weightGrams ? ` · ${variant.weightGrams}g` : ""} · {formatPrice(variant.priceMinor)} · {variant.stockQuantity ? `${variant.stockQuantity} left` : "Sold out"}</span>
          </label>
        ))}</fieldset>}
        {(!variants.length || selectedVariant?.customizationAllowed) && <label className="custom-message">Cake message or customisation (optional)<input maxLength={160} value={customization} onChange={(event) => setCustomization(event.target.value)} placeholder="Happy birthday, name on cake…" /></label>}
        <p className="stock-note">{stockQuantity > 0 ? `${stockQuantity} in stock` : "Currently out of stock"}</p>
        {stockQuantity > 0 && <div className="detail-quantity"><span>Quantity</span>
          <div className="quantity-control"><button aria-label="Decrease quantity" disabled={selectedQuantity <= 1} onClick={() => setQuantity(selectedQuantity - 1)}>−</button>
            <span>{selectedQuantity}</span><button aria-label="Increase quantity" disabled={selectedQuantity >= maxQuantity} onClick={() => setQuantity(selectedQuantity + 1)}>+</button></div>
        </div>}
        <div className="detail-actions">
          <button className="button button-dark" disabled={!stockQuantity || adding} onClick={() => addSelection()}>Add to basket <span>→</span></button>
          <button className="button button-secondary" disabled={!stockQuantity || adding} onClick={() => addSelection(true)}>Buy now</button>
          <button className={`button button-secondary ${saved ? "saved" : ""}`} onClick={() => toggleWishlist(product)}>{saved ? "Saved ♥" : "Save ♡"}</button>
          <CompareButton product={product} />
        </div>
        <DeliveryCheck />
        {foodFacts.length > 0 && <section className="product-specifications bakery-facts"><h2>Bakery details</h2>{foodFacts.map(([key, value]) => <p key={key}><strong>{key}</strong><span>{value}</span></p>)}</section>}
        {Object.keys(product.specifications || {}).length > 0 && <section className="product-specifications"><h2>Details</h2>{Object.entries(product.specifications).map(([key, value]) => <p key={key}><strong>{key}</strong><span>{value}</span></p>)}</section>}
        <div className="detail-rule"><p>Baked with care for sharing and everyday treats.</p><p>Shipping and return rules are shown only after the store configures its policy.</p></div>
      </div>
    </main>
    <section className="wrap section reviews-section">
      <p className="eyebrow">From our customers</p>
      <h2>Reviews {reviewCount > 0 && `· ${reviewAverage} / 5`}</h2>
      {reviewError && <p className="error" role="alert">{reviewError}</p>}
      {reviewMessage && <p className="notice" role="status">{reviewMessage}</p>}
      {reviews.length > 0 ? reviews.map((review) => <article className="review-row" key={review.id}><div><strong>{review.user?.name || "Customer"} · {"★".repeat(review.rating)}</strong>{review.verifiedPurchase && <small>Verified purchase</small>}</div>{review.title && <h3>{review.title}</h3>}<p>{review.body}</p></article>) : <p className="empty-state">No reviews yet.</p>}
      {reviewOrder && <form className="auth-card review-form" onSubmit={submitReview}><h3>Write a verified-purchase review</h3><label>Rating<select value={reviewForm.rating} onChange={(event) => setReviewForm({ ...reviewForm, rating: Number(event.target.value) })}>{[5, 4, 3, 2, 1].map((rating) => <option key={rating} value={rating}>{rating} star{rating === 1 ? "" : "s"}</option>)}</select></label><label>Title (optional)<input maxLength={120} value={reviewForm.title} onChange={(event) => setReviewForm({ ...reviewForm, title: event.target.value })} /></label><label>Your review<textarea minLength={5} maxLength={3000} required value={reviewForm.body} onChange={(event) => setReviewForm({ ...reviewForm, body: event.target.value })} /></label><button className="button button-dark">Submit review</button></form>}
      {user && !reviewOrder && <p className="empty-state">Reviews can be submitted after you purchase this product.</p>}
    </section>
    {together.length > 0 && <section className="wrap section related-section">
      <p className="eyebrow">From completed orders</p><h2>Frequently bought together</h2>
      <div className="product-grid">{together.map((item) => <ProductCard key={item._id} product={item} addToCart={addToCart}
        toggleWishlist={toggleWishlist} saved={wishlist.some((entry) => entry._id === item._id)} />)}</div>
    </section>}
    <section className="wrap section related-section">
      <p className="eyebrow">From the same category</p>
      <h2>You may also like</h2>
      {relatedError ? <p className="error" role="alert">{relatedError}</p> : relatedLoading ? <p className="empty-state" role="status">Finding similar treats…</p> : relatedProducts.length ? <div className="product-grid">{relatedProducts.map((item) => <ProductCard key={item._id} product={item} addToCart={addToCart} toggleWishlist={toggleWishlist} saved={wishlist.some((savedItem) => savedItem._id === item._id)} />)}</div> : <p className="empty-state">More treats from this category are coming soon.</p>}
    </section>
  </>;
}
