import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api, formatPrice, isDesktopApp } from "./api.js";
import { ProductCard } from "./product-card.jsx";
import BakeryProductDetail from "./bakery/product-detail.jsx";
import BakeryCheckout from "./bakery/checkout.jsx";
import OrderLookup from "./bakery/order-lookup.jsx";
import AdminBakeryOps from "./bakery/admin-ops.jsx";
import { BrowsingPreferences, RecentShelf } from "./browsing-preferences.jsx";
import { getBrowsingChoice, rememberProduct, setBrowsingChoice } from "./browsing-history.js";
import { productImages } from "./product-image.js";
import { useCompare } from "./compare-context.jsx";
import ComparePage from "./compare-page.jsx";
import MarketplaceSearch from "./marketplace-search.jsx";
import { BasketSuggestions, ReorderItem } from "./shopping-extras.jsx";
import { CustomerActivity, DeliveryOperations, Newsletter, ProfilePicture, downloadInvoice } from "./commerce-tools.jsx";
import CommerceReports from "./commerce-reports.jsx";
import Faq from "./faq.jsx";
import { SavedForLater } from "./saved-for-later.jsx";
import { CustomerRewards } from "./reward-tools.jsx";
import { BrandManager, CustomerEditor, VariantEditor } from "./admin-catalogue-tools.jsx";
import CouponEditor from "./coupon-editor.jsx";
import { AdminGiftCards } from "./reward-tools.jsx";
import PromotionManager from "./promotion-manager.jsx";
import AdminNavigation from "./admin-navigation.jsx";
import { RecommendedShelf } from "./recommended-shelf.jsx";
import SupportChat from "./support-chat.jsx";
import ThemeToggle from "./theme-toggle.jsx";
import ThemeStudio from "./theme-studio.jsx";
import AdminOverview from "./admin-overview.jsx";
import StoreIcon from "./store-icon.jsx";
const nextOrderStatuses = {
  paid: ["processing"],
  processing: ["shipped"],
  shipped: ["delivered"],
};
const isAdminRole = (role) => role === "admin" || role === "super_admin";
const isOrderAcknowledgable = (order) => (
  ["paid", "processing", "shipped", "delivered"].includes(order.status)
  && order.paymentStatus !== "refunded"
  && (order.paymentMethod === "cod" || order.paymentStatus === "paid")
);
const slugify = (value) => value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

function Header({ user, cartCount, logout, query, setQuery, search, suggestions }) {
  const { slugs, message } = useCompare();
  const [menuOpen, setMenuOpen] = useState(false);
  const adminLink = isAdminRole(user?.role) ? "/admin" : "/admin/login";
  const adminLabel = isAdminRole(user?.role) ? "Admin dashboard" : "Admin sign in";
  return <>
    <div className="announcement"><span>Freshly baked in Cumbum</span><span className="announcement-extra"> · Wholesale and retail · Bulk orders welcome</span>{isDesktopApp() ? " · Desktop app" : ""}</div>
    <header className="site-header marketplace-header">
      <Link className="wordmark" to="/"><span className="brand-name">FRIEND’S BAKERY</span><span className="brand-subtitle">SNACKS · BISCUITS · CHOCOLATES & MORE</span></Link>
      <MarketplaceSearch query={query} setQuery={setQuery} search={(event) => { setMenuOpen(false); search(event); }} suggestions={suggestions} />
      <div className="header-actions">
        <ThemeToggle />
        <Link className="header-link admin-entry" to={adminLink}>{adminLabel}</Link>
        <Link className="header-link account-link" to="/account"><StoreIcon name="user" /><span><span className="header-caption">{user ? "Welcome back" : "Hello, sign in"}</span><strong>Account</strong></span></Link>
        {user && <button className="header-link signout-link" onClick={logout}>Sign out</button>}
        <Link className="header-link order-entry" to="/order-lookup">Find order</Link>
        <Link className="header-link bag-link" to="/cart"><StoreIcon name="basket" /> <span>Basket</span><b>{cartCount}</b></Link>
        <button className="mobile-menu-button" type="button" aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen} aria-controls="store-navigation" onClick={() => setMenuOpen(!menuOpen)}>
          <StoreIcon name={menuOpen ? "close" : "menu"} />
        </button>
      </div>
      <nav id="store-navigation" className={`main-nav ${menuOpen ? "menu-open" : ""}`} aria-label="Main navigation" onClick={() => setMenuOpen(false)}>
        <Link to="/shop">Shop all</Link><Link to="/#collections">Categories</Link><Link to="/about">Our bakery</Link>
        <Link to="/shop?category=Gift%20Packs">Gift packs</Link><Link to="/wishlist">Saved treats</Link>
        <Link to="/compare">Compare ({slugs.length})</Link><Link to="/faq">Help</Link>
        <ThemeStudio />
        <Link className="mobile-nav-extra" to="/order-lookup">Find order</Link>
        <Link className="mobile-nav-extra" to={adminLink}>{adminLabel}</Link>
        {user && <button className="mobile-nav-extra" onClick={() => { setMenuOpen(false); logout(); }}>Sign out</button>}
      </nav>
      <span className="sr-only" role="status">{message}</span>
    </header>
  </>;
}

function categoryArt(category) {
  const name = category.toLowerCase();
  if (/biscuit|cookie/.test(name)) return "biscuits";
  if (/cake|pastry|pastries/.test(name)) return "cakes";
  if (/chocolat/.test(name)) return "chocolates";
  if (/bread|bun|loaf/.test(name)) return "breads";
  if (/gift|bundle|hamp/.test(name)) return "gifts";
  return "snacks";
}

function Home({ products, addToCart, toggleWishlist, wishlist, merchandising, contactDetails, browsingChoice }) {
  const sections = merchandising || { categories: [], featured: products, bestSellers: [], newArrivals: [], offers: [], banners: [] };
  const categories = sections.categories || [];
  const saved = (product) => wishlist.some((item) => item._id === product._id);
  const shown = new Set();
  const unique = (items) => (items || []).filter((item) => {
    if (shown.has(item._id)) return false;
    shown.add(item._id);
    return true;
  });
  const featured = unique(sections.featured);
  const offers = unique(sections.offers);
  const favourites = unique(sections.bestSellers);
  const arrivals = unique(sections.newArrivals);
  const bundles = unique(sections.bundles);
  const trending = unique(sections.trending);
  const productSection = (title, items, eyebrow) => items?.length > 0 && <section className="wrap marketplace-shelf" key={title}>
    <div className="section-heading"><div><p className="eyebrow">{eyebrow}</p><h2>{title}</h2></div><Link to="/shop" className="text-link">Shop all ↗</Link></div>
    <div className="product-grid">{items.slice(0, 8).map((product) => <ProductCard key={product._id} product={product} addToCart={addToCart} toggleWishlist={toggleWishlist} saved={saved(product)} />)}</div>
  </section>;
  return <main className="marketplace-landing">
    <section className="wrap storefront-hero" aria-label="Welcome to Friend’s Bakery">
      <div className="hero-text"><p className="eyebrow"><span className="hero-dot" /> FRIEND’S BAKERY · CUMBUM</p>
        <h1>Fresh treats,<br /><em>delivered.</em></h1>
        <p>Explore baked favourites, chocolates and gift packs for every day and every celebration.</p>
        <div className="hero-actions"><Link className="button button-dark" to="/shop">Shop the collection <span>→</span></Link><Link className="hero-secondary" to="/#collections">Browse categories</Link></div>
      </div>
      <div className="hero-art"><img src="/store/illustrations/hero.svg" alt="Illustration of freshly baked bread, cookies, cake and chocolate" />
        <span className="hero-medallion" aria-hidden="true"><b>✦</b> Bakery favourites</span>
      </div>
    </section>
    <div className="wrap service-strip"><span><b>01</b> Freshly baked</span><span><b>02</b> Wholesale & retail</span><span><b>03</b> Order tracking</span><span><b>04</b> Gift packs</span></div>
    <section className="wrap category-showcase" id="collections">
      <div className="section-heading"><div><p className="eyebrow">Explore the store</p><h2>Shop by category</h2></div><Link to="/shop" className="text-link">View all products ↗</Link></div>
      <div className="category-tiles">{categories.map((category) => <Link className="category-tile" key={category} to={`/shop?category=${encodeURIComponent(category)}`}>
        <img src={`/store/illustrations/${categoryArt(category)}.svg`} alt="" />
        <span className="category-name">{category}<b aria-hidden="true">↗</b></span>
      </Link>)}</div>
      {!categories.length && <p className="empty-state">Categories will appear when the store adds its catalogue.</p>}
    </section>
    {productSection("Featured treats", featured, "Handpicked for you")}
    {productSection("Current offers", offers, "On offer")}
    {productSection("Customer favourites", favourites, "Popular at the bakery")}
    {productSection("Fresh arrivals", arrivals, "Just added")}
    {productSection("Bakery bundles", bundles, "Ready to share")}
    {productSection("Trending now", trending, "Popular in the last 30 days")}
    <RecommendedShelf wishlist={wishlist} choice={browsingChoice} addToCart={addToCart} toggleWishlist={toggleWishlist} />
    <RecentShelf choice={browsingChoice} addToCart={addToCart} toggleWishlist={toggleWishlist} wishlist={wishlist} />
    {(sections.banners || []).length > 0 && <section className="wrap managed-banners">{sections.banners.map((banner) => <a className="managed-banner" href={banner.href || undefined} key={banner.id}><img src={banner.imageUrl} alt={banner.alt} /></a>)}</section>}
    <Newsletter />
    <section className="story bakery-story"><div><p className="eyebrow">From our bakery to your table</p><h2>Freshly baked happiness.</h2></div><p>Visit Friend’s Bakery in Cumbum or call <a href={`tel:${contactDetails.phone}`}>{contactDetails.phone}</a> for retail and bulk orders.</p></section>
  </main>;
}

function Shop({ products, addToCart, query, setQuery, toggleWishlist, wishlist, categories, subcategories, brands, sizes, colors, setNotice }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [filtered, setFiltered] = useState(products);
  const [total, setTotal] = useState(products.length);
  const [pages, setPages] = useState(1);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const priceRange = { min: searchParams.get("min") || "", max: searchParams.get("max") || "" };
  const category = searchParams.get("category") || "";
  const routeQuery = searchParams.get("q") || "";
  const brand = searchParams.get("brand") || "";
  const sort = searchParams.get("sort") || "newest";
  const page = Math.max(1, Number(searchParams.get("page")) || 1);
  const rating = searchParams.get("rating") || "";
  const size = searchParams.get("size") || "";
  const color = searchParams.get("color") || "";
  const available = searchParams.get("available") === "true";
  const offersOnly = searchParams.get("offers") === "true";
  const subcategory = searchParams.get("subcategory") || "";
  const occasion = searchParams.get("occasion") || "";
  const bundlesOnly = searchParams.get("bundles") === "true";
  useEffect(() => {
    setQuery(routeQuery);
  }, [routeQuery, setQuery]);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      const params = new URLSearchParams({ limit: "48", sort, page: String(page) });
      if (query.trim()) params.set("q", query.trim());
      if (category) params.set("category", category);
      if (subcategory) params.set("subcategory", subcategory);
      if (brand) params.set("brand", brand);
      if (occasion) params.set("occasion", occasion);
      if (rating) params.set("minRating", rating);
      if (size) params.set("size", size);
      if (color) params.set("color", color);
      if (available) params.set("available", "true");
      if (priceRange.min) params.set("minPrice", String(Math.round(Number(priceRange.min) * 100)));
      if (priceRange.max) params.set("maxPrice", String(Math.round(Number(priceRange.max) * 100)));
      if (offersOnly) params.set("offers", "true");
      if (bundlesOnly) params.set("bundles", "true");
      try {
        const result = await api(`/api/products?${params}`);
        if (active) {
          setFiltered(result.products);
          setTotal(result.total);
          setPages(result.pages);
        }
      } catch (error) {
        if (active) {
          setFiltered(products);
          setNotice(error.message);
        }
      }
    }, 180);
    return () => { active = false; clearTimeout(timer); };
  }, [query, category, subcategory, brand, occasion, sort, rating, size, color, available, priceRange.min, priceRange.max, offersOnly, bundlesOnly, products, page, setNotice]);
  function updateParam(key, value) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== "page") next.delete("page");
    if (key === "category") next.delete("subcategory");
    setSearchParams(next);
  }
  function updateSearch(value) {
    setQuery(value);
    const next = new URLSearchParams(searchParams);
    if (value) next.set("q", value);
    else next.delete("q");
    next.delete("page");
    setSearchParams(next, { replace: true });
  }
  function clearFilters() {
    setQuery("");
    setSearchParams({});
  }
  return (
    <main className="wrap section">
      <p className="eyebrow">Friend’s Bakery menu</p>
      <h1 className="page-title">Shop bakery treats</h1>
      <div className="shop-tools">
        <p>{total} treats</p>
        <label>Search<input aria-label="Search bakery products" placeholder="Search treats" value={query} onChange={(event) => updateSearch(event.target.value)} /></label>
        <label>Sort<select value={sort} onChange={(event) => updateParam("sort", event.target.value)}><option value="newest">Newest</option><option value="popularity">Popularity</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option><option value="rating">Top rated</option></select></label>
      </div>
      <div className="catalog-layout">
        <button type="button" className="mobile-filter-toggle button button-secondary" aria-expanded={filtersOpen}
          aria-controls="catalogue-filters" onClick={() => setFiltersOpen(!filtersOpen)}>{filtersOpen ? "Hide filters" : "Show filters"}</button>
        <aside id="catalogue-filters" className={`filters ${filtersOpen ? "filters-open" : ""}`} aria-label="Bakery product filters">
          <div className="filter-heading"><h2>Filter by</h2><button type="button" className="text-link" onClick={clearFilters}>Clear all</button></div>
          <label>Category<select value={category} onChange={(event) => updateParam("category", event.target.value)}><option value="">All categories</option>{categories.map((item) => <option key={item}>{item}</option>)}</select></label>
          <label>Subcategory<select value={subcategory} onChange={(event) => updateParam("subcategory", event.target.value)}><option value="">All subcategories</option>{subcategories.map((item) => <option key={item}>{item}</option>)}</select></label>
          <label>Brand<select value={brand} onChange={(event) => updateParam("brand", event.target.value)}><option value="">All brands</option>{brands.map((item) => <option key={item}>{item}</option>)}</select></label>
          <label>Size<select value={size} onChange={(event) => updateParam("size", event.target.value)}><option value="">All sizes</option>{sizes.map((item) => <option key={item}>{item}</option>)}</select></label>
          <label>Color<select value={color} onChange={(event) => updateParam("color", event.target.value)}><option value="">All colors</option>{colors.map((item) => <option key={item}>{item}</option>)}</select></label>
          <label className="consent"><input type="checkbox" checked={available} onChange={(event) => updateParam("available", event.target.checked ? "true" : "")} /> In stock only</label>
          <label>Minimum rating<select value={rating} onChange={(event) => updateParam("rating", event.target.value)}><option value="">Any rating</option><option value="4">4 stars & up</option><option value="3">3 stars & up</option><option value="2">2 stars & up</option></select></label>
          <fieldset><legend>Price range (₹)</legend><input type="number" min="0" step="0.01" aria-label="Minimum price in rupees" placeholder="Min" value={priceRange.min} onChange={(event) => updateParam("min", event.target.value)} /><input type="number" min="0" step="0.01" aria-label="Maximum price in rupees" placeholder="Max" value={priceRange.max} onChange={(event) => updateParam("max", event.target.value)} /></fieldset>
          {offersOnly && <button className="text-link" onClick={() => updateParam("offers", "")}>Clear offer filter</button>}
          {occasion && <button className="text-link" onClick={() => updateParam("occasion", "")}>Clear occasion: {occasion}</button>}
          {bundlesOnly && <button className="text-link" onClick={() => updateParam("bundles", "")}>Clear bundle filter</button>}
        </aside>
        <div>
          {(category || subcategory || brand || rating || size || color || available || offersOnly || occasion || bundlesOnly || priceRange.min || priceRange.max) && <div className="active-filters" aria-label="Active filters">
            {[[ "category", category ], [ "subcategory", subcategory ], [ "brand", brand ], [ "rating", rating && `${rating} stars & up` ],
              [ "size", size ], [ "color", color ], [ "available", available && "In stock" ], [ "offers", offersOnly && "Offers" ], [ "occasion", occasion ], [ "bundles", bundlesOnly && "Bundles" ],
              [ "min", priceRange.min && `Min ₹${priceRange.min}` ], [ "max", priceRange.max && `Max ₹${priceRange.max}` ]].filter(([, label]) => label)
              .map(([key, label]) => <button key={key} onClick={() => updateParam(key, "")} aria-label={`Remove filter ${label}`}>{label} ×</button>)}
          </div>}
          <div className="product-grid">{filtered.map((product) => <ProductCard key={product._id} product={product} addToCart={addToCart} toggleWishlist={toggleWishlist} saved={wishlist.some((item) => item._id === product._id)} />)}</div>
          {filtered.length === 0 && <p className="empty-state">{category || routeQuery || query || brand || subcategory || rating || size || color || available || offersOnly || occasion || bundlesOnly || priceRange.min || priceRange.max ? "No treats match those filters. Try clearing a filter or browsing all products." : "The bakery menu is being prepared. Please check back soon or call us for today’s selection."}</p>}
          {pages > 1 && <nav className="pagination" aria-label="Product pages"><button className="button button-secondary" disabled={page <= 1} onClick={() => updateParam("page", String(page - 1))}>Previous</button><span>Page {page} of {pages}</span><button className="button button-secondary" disabled={page >= pages} onClick={() => updateParam("page", String(page + 1))}>Next</button></nav>}
        </div>
      </div>
    </main>
  );
}

function ProductDetail(props) {
  const { slug } = useParams();
  const [result, setResult] = useState(null);
  useEffect(() => {
    let active = true;
    api(`/api/products/${encodeURIComponent(slug)}`)
      .then(({ product }) => { if (active) setResult({ slug, product }); })
      .catch((error) => { if (active) setResult({ slug, error: error.message }); });
    return () => { active = false; };
  }, [slug]);
  if (result?.slug !== slug) return <main className="wrap section" role="status">Loading product…</main>;
  if (!result.product) return <main className="wrap section"><h1 className="page-title">Product unavailable</h1><p>{result.error}</p><Link to="/shop">Browse the collection</Link></main>;
  return <BakeryProductDetail key={slug} {...props} products={[result.product, ...props.products.filter((product) => product.slug !== slug)]} />;
}

function WishlistPage({ wishlist, products, addToCart, toggleWishlist, moveToBasket }) {
  const savedProducts = wishlist.map((saved) => products.find((product) => product._id === saved._id || product.slug === saved.slug) || saved);
  return <main className="wrap section"><p className="eyebrow">Keep what you love</p><h1 className="page-title">Saved treats</h1>{savedProducts.length ? <div className="product-grid">{savedProducts.map((product) => <ProductCard key={product._id} product={product} addToCart={addToCart} toggleWishlist={toggleWishlist} moveToBasket={moveToBasket} saved />)}</div> : <div className="empty-state"><p>Your saved bakery treats will show up here.</p><Link className="button button-dark" to="/shop">Browse the bakery <span>→</span></Link></div>}</main>;
}

function About() {
  return <main className="wrap section"><p className="eyebrow">Our bakery</p><h1 className="page-title">Freshly baked<br />happiness, every day.</h1><p className="lead">Friend’s Bakery brings together snacks, biscuits, chocolates and more for everyday enjoyment, celebrations and gifting. Visit us at the RTC Bus Stand in Cumbum.</p></main>;
}

function AuthPage({ onLogin, message }) {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  async function submit(event) {
    event.preventDefault();
    setError(""); setFeedback(""); setBusy(true);
    try {
      const result = await api(`/api/auth/${mode}`, { method: "POST", body: JSON.stringify({ name, email, password }) });
      if (mode === "register") setFeedback(result.message);
      else {
        await onLogin(result.user);
        navigate(isAdminRole(result.user.role) ? "/admin" : "/account");
      }
    } catch (problem) { setError(problem.message); }
    finally { setBusy(false); }
  }
  function switchMode(next) {
    setMode(next); setError(""); setFeedback("");
  }
  return <main className="customer-auth-layout">
    <aside className="customer-auth-intro">
      <p className="eyebrow">Friend’s Bakery account</p>
      <h1>Your bakery account</h1>
      <p>Keep your orders, delivery addresses and saved treats in one place.</p>
      <img className="auth-illustration" src="/store/illustrations/hero.svg" alt="" />
      <ul className="auth-benefits">
        <li><span aria-hidden="true">✓</span> Track your orders</li>
        <li><span aria-hidden="true">✓</span> Manage delivery addresses</li>
        <li><span aria-hidden="true">✓</span> Save your favourite treats</li>
      </ul>
      <Link className="text-link" to="/admin/login">Administrator sign in</Link>
    </aside>
    <form className="auth-card customer-auth-card" onSubmit={submit}>
      <div className="tabs">
        <button type="button" aria-pressed={mode === "login"} className={mode === "login" ? "active" : ""} onClick={() => switchMode("login")}>Sign in</button>
        <button type="button" aria-pressed={mode === "register"} className={mode === "register" ? "active" : ""} onClick={() => switchMode("register")}>Create account</button>
      </div>
      <div className="auth-form-heading"><h2>{mode === "login" ? "Welcome back" : "Create your account"}</h2>
        <p>{mode === "login" ? "Sign in to view your bakery orders." : "Enter your details to get started."}</p>
      </div>
      {message && <p className="notice">{message}</p>}
      {feedback && <p className="notice" role="status">{feedback}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {mode === "register" && <label>Your name<input value={name} onChange={(event) => setName(event.target.value)} required autoComplete="name" placeholder="Enter your name" /></label>}
      <label>Email address<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required autoComplete="email" placeholder="you@example.com" /></label>
      <label>Password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={mode === "register" ? 12 : 8} autoComplete={mode === "login" ? "current-password" : "new-password"} placeholder="Enter your password" />
        {mode === "register" && <small>Use at least 12 characters.</small>}
      </label>
      <button className="button button-dark full-width" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"} <span>→</span></button>
      {mode === "login" && <Link className="text-link" to="/forgot-password">Forgot password?</Link>}
    </form>
  </main>;
}

function CustomerForgotPassword() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function submit(event) {
    event.preventDefault();
    setError(""); setMessage("");
    try {
      const result = await api("/api/auth/forgot-password", { method: "POST", body: JSON.stringify({ email }) });
      setMessage(result.message);
    } catch (problem) { setError(problem.message); }
  }
  return <main className="wrap auth-layout"><div><p className="eyebrow">Customer account</p><h1 className="page-title">Forgot password</h1><p>We’ll send a one-time reset link if there is a verified account for that email.</p></div><form className="auth-card" onSubmit={submit}><label>Email address<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required autoComplete="email" /></label>{error && <p className="error" role="alert">{error}</p>}{message && <p className="notice" role="status">{message}</p>}<button className="button button-dark">Send reset link</button><Link to="/account">Back to sign in</Link></form></main>;
}

function CustomerResetPassword() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") || "";
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function submit(event) {
    event.preventDefault();
    setError(""); setMessage("");
    try {
      const result = await api("/api/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token, password, confirmPassword }),
      });
      setMessage(result.message);
    } catch (problem) { setError(problem.message); }
  }
  return <main className="wrap auth-layout"><div><p className="eyebrow">Customer account</p><h1 className="page-title">Choose a new password</h1></div><form className="auth-card" onSubmit={submit}>{error && <p className="error" role="alert">{error}</p>}{message && <p className="notice" role="status">{message}</p>}<label>New password<input type="password" minLength={12} maxLength={128} required value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" /></label><label>Confirm password<input type="password" minLength={12} maxLength={128} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" /></label><button className="button button-dark" disabled={!token}>Reset password</button><Link to="/account">Back to sign in</Link></form></main>;
}

function VerifyCustomerEmail() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") || "";
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function verify(event) {
    event.preventDefault();
    setBusy(true); setError(""); setMessage("");
    try {
      const result = await api("/api/auth/verify-email", { method: "POST", body: JSON.stringify({ token }) });
      setMessage(result.message);
    } catch (problem) { setError(problem.message); }
    finally { setBusy(false); }
  }
  return <main className="wrap section"><p className="eyebrow">Customer account</p><h1 className="page-title">Email verification</h1>{error && <p className="error" role="alert">{error}</p>}{message && <p className="notice" role="status">{message}</p>}{message ? <Link className="button button-dark" to="/account">Sign in</Link> : <form onSubmit={verify}>{!token && <p className="error">This verification link is missing or invalid.</p>}<button className="button button-dark" disabled={!token || busy}>{busy ? "Verifying…" : "Verify email address"}</button></form>}</main>;
}

function CustomerChangePassword() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  async function submit(event) {
    event.preventDefault(); setError(""); setFeedback("");
    try {
      const result = await api("/api/auth/password", { method: "PATCH", body: JSON.stringify({ currentPassword, newPassword, confirmPassword }) });
      setFeedback(result.message);
      setCurrentPassword(""); setNewPassword(""); setConfirmPassword("");
    } catch (problem) { setError(problem.message); }
  }
  return <form className="auth-card" onSubmit={submit}><h2>Change password</h2>{error && <p className="error" role="alert">{error}</p>}{feedback && <p className="notice" role="status">{feedback}</p>}<label>Current password<input type="password" required value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} autoComplete="current-password" /></label><label>New password<input type="password" minLength={12} maxLength={128} required value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" /></label><label>Confirm password<input type="password" minLength={12} maxLength={128} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" /></label><button className="button button-secondary">Update password</button></form>;
}

function AdminLogin({ user, onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  if (isAdminRole(user?.role)) return <Navigate to="/admin" replace />;
  async function submit(event) {
    event.preventDefault();
    setError(""); setBusy(true);
    try {
      const { user: admin } = await api("/api/admin/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
      await onLogin(admin);
      navigate("/admin");
    } catch (problem) { setError(problem.message); }
    finally { setBusy(false); }
  }
  return <main className="wrap auth-layout"><div><p className="eyebrow">Admin portal</p><h1 className="page-title">Secure administrator access</h1><p>Sign in to manage your e-commerce store.</p></div><form className="auth-card" onSubmit={submit}><h2>Admin sign in</h2>{error && <p className="error" role="alert">{error}</p>}<label>Admin email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required autoComplete="username" /></label><label>Password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required autoComplete="current-password" /></label><Link className="text-link" to="/admin/forgot-password">Forgot password?</Link><button className="button button-dark full-width" disabled={busy}>{busy ? "Signing in…" : "Login"} <span>→</span></button><p><Link to="/account">Customer account sign in</Link></p></form></main>;
}

function AdminForgotPassword() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [resetUrl, setResetUrl] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setError(""); setMessage(""); setResetUrl(""); setBusy(true);
    try {
      const result = await api("/api/admin/auth/forgot-password", { method: "POST", body: JSON.stringify({ email }) });
      setMessage(result.message);
      setResetUrl(result.resetUrl || "");
    } catch (problem) { setError(problem.message); }
    finally { setBusy(false); }
  }
  return <main className="wrap auth-layout"><div><p className="eyebrow">Admin portal</p><h1 className="page-title">Forgot password</h1><p>Enter your registered admin email. Without an email provider, the reset link appears on this page.</p></div><form className="auth-card" onSubmit={submit}><h2>Send reset link</h2>{message && <p className="notice" role="status">{message}</p>}{resetUrl && <p><Link to={resetUrl.replace(/^https?:\/\/[^/]+/, "")}>Open the password reset page</Link></p>}{error && <p className="error" role="alert">{error}</p>}<label>Admin email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required autoComplete="email" /></label><button className="button button-dark full-width" disabled={busy}>{busy ? "Preparing…" : "Create reset link"} <span>→</span></button><Link to="/admin/login">Back to admin sign in</Link></form></main>;
}

function AdminResetPassword() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") || "";
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setError(""); setMessage(""); setBusy(true);
    try {
      const result = await api("/api/admin/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token, password, confirmPassword }),
      });
      setMessage(result.message);
    } catch (problem) { setError(problem.message); }
    finally { setBusy(false); }
  }
  return <main className="wrap auth-layout"><div><p className="eyebrow">Admin portal</p><h1 className="page-title">Reset password</h1><p>Choose a new password for your administrator account.</p></div><form className="auth-card" onSubmit={submit}><h2>New password</h2>{message && <p className="notice" role="status">{message}</p>}{error && <p className="error" role="alert">{error}</p>}{!token && <p className="error">This reset link is invalid or missing.</p>}<label>New password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={12} autoComplete="new-password" /></label><label>Confirm new password<input type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required minLength={12} autoComplete="new-password" /></label><button className="button button-dark full-width" disabled={busy || !token}>{busy ? "Updating…" : "Reset password"} <span>→</span></button>{message && <Link className="button button-secondary full-width" to="/admin/login">Return to admin sign in</Link>}</form></main>;
}

function AdminChangePassword({ user }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (!isAdminRole(user?.role)) return <Navigate to="/admin/login" replace />;
  async function submit(event) {
    event.preventDefault();
    setError(""); setMessage(""); setBusy(true);
    try {
      const result = await api("/api/admin/auth/password", {
        method: "PATCH",
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      setMessage(result.message);
      setCurrentPassword(""); setNewPassword(""); setConfirmPassword("");
    } catch (problem) { setError(problem.message); }
    finally { setBusy(false); }
  }
  return <main className="wrap auth-layout"><div><p className="eyebrow">Admin portal</p><h1 className="page-title">Change password</h1><p>Verify your current password before choosing a new one.</p></div><form className="auth-card" onSubmit={submit}><h2>Update password</h2>{message && <p className="notice" role="status">{message}</p>}{error && <p className="error" role="alert">{error}</p>}<label>Current password<input type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required autoComplete="current-password" /></label><label>New password<input type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required minLength={12} autoComplete="new-password" /></label><label>Confirm new password<input type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required minLength={12} autoComplete="new-password" /></label><button className="button button-dark full-width" disabled={busy}>{busy ? "Updating…" : "Update password"} <span>→</span></button><Link to="/admin">Back to dashboard</Link></form></main>;
}

function CartPage({ items, removeFromCart, updateCartQuantity, user, syncCart, setNotice, addToCart, toggleWishlist, wishlist, savedForLater, saveForLater, removeSaved }) {
  const subtotal = items.reduce((sum, item) => sum + item.product.priceMinor * item.quantity, 0);
  const [couponInput, setCouponInput] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [couponMessage, setCouponMessage] = useState("");
  const navigate = useNavigate();
  useEffect(() => {
    if (!couponCode) return;
    let active = true;
    api("/api/promotions/apply", { method: "POST", body: JSON.stringify({ code: couponCode, subtotalMinor: subtotal }) })
      .then((result) => {
        if (active) {
          setCouponDiscount(result.discountMinor);
          setCouponMessage(`Coupon applied: ${formatPrice(result.discountMinor)} off.`);
        }
      })
      .catch((error) => {
        if (active) {
          setCouponCode("");
          setCouponDiscount(0);
          setCouponMessage(error.message);
        }
      });
    return () => { active = false; };
  }, [couponCode, subtotal]);
  async function applyCoupon(event) {
    event.preventDefault();
    setCouponMessage("");
    try {
      const result = await api("/api/promotions/apply", { method: "POST", body: JSON.stringify({ code: couponInput, subtotalMinor: subtotal }) });
      setCouponCode(result.code);
      setCouponDiscount(result.discountMinor);
      setCouponMessage(`Coupon applied: ${formatPrice(result.discountMinor)} off.`);
    } catch (error) {
      setCouponCode("");
      setCouponDiscount(0);
      setCouponMessage(error.message);
    }
  }
  return (
    <main className="wrap section">
      <p className="eyebrow">Your selection</p>
      <h1 className="page-title">Your basket</h1>
      <p className="cart-persistence">{user ? "Your basket is saved to your account." : "Your basket is saved in this browser for up to 30 days."}</p>
      {!items.length ? (
        <div className="empty-state"><p>Your basket is waiting for something delicious.</p><Link className="button button-dark" to="/shop">Explore the bakery <span>→</span></Link></div>
      ) : (
        <div className="cart-layout">
          <div className="cart-list">{items.map((item) => {
            const { product, quantity, variant, variantId, customization } = item;
            return <article className="cart-item" key={`${product._id}-${variantId || ""}`}><img src={productImages(product)[0].url} alt="" /><div><Link to={`/products/${product.slug}`}><h3>{product.name}</h3></Link><p>{formatPrice(product.priceMinor)} each{variant?.label ? ` · ${variant.label}` : ""}{customization ? ` · “${customization}”` : ""}</p><div className="quantity-control"><button aria-label={`Decrease ${product.name} quantity`} disabled={quantity <= 1} onClick={() => updateCartQuantity(item, quantity - 1)}>−</button><span>{quantity}</span><button aria-label={`Increase ${product.name} quantity`} disabled={quantity >= 99 || quantity >= product.stockQuantity} onClick={() => updateCartQuantity(item, quantity + 1)}>+</button></div><div className="inline-actions"><button className="text-link" onClick={() => removeFromCart(item)}>Remove</button><button className="text-link" onClick={() => saveForLater(item)}>Save for later</button></div></div><strong>{formatPrice(product.priceMinor * quantity)}</strong></article>;
          })}</div>
          <aside className="summary">
            <h2>Order summary</h2>
            <p><span>Subtotal</span><strong>{formatPrice(subtotal)}</strong></p>
            {couponCode && <p><span>Coupon · {couponCode}</span><strong>−{formatPrice(couponDiscount)}</strong></p>}
            <p><span>Delivery</span><span>Set by the bakery</span></p>
            <p><span>Tax</span><span>Set by the bakery</span></p>
            <form className="coupon-form" onSubmit={applyCoupon}><label htmlFor="coupon-code">Coupon code</label><div><input id="coupon-code" value={couponInput} onChange={(event) => setCouponInput(event.target.value)} maxLength={40} /><button className="button button-secondary">Apply</button></div>{couponMessage && <small role="status">{couponMessage}</small>}</form>
            <p className="summary-total"><span>Estimated total</span><strong>{formatPrice(Math.max(0, subtotal - couponDiscount))} + delivery/tax</strong></p>
            <button className="button button-dark full-width" onClick={async () => { try { await syncCart(); navigate(`/checkout${couponCode ? `?coupon=${encodeURIComponent(couponCode)}` : ""}`); } catch (error) { setNotice(error.message); } }}>Continue to checkout <span>→</span></button>
            {!user && <small>Guest checkout is available. You can also <Link to="/account">sign in</Link> or <Link to="/order-lookup">find a previous order</Link>.</small>}
          </aside>
        </div>
      )}
      <SavedForLater lines={savedForLater} remove={removeSaved} addToCart={addToCart} />
      <BasketSuggestions items={items} addToCart={addToCart} toggleWishlist={toggleWishlist} wishlist={wishlist} />
    </main>
  );
}

function Checkout(props) {
  return <BakeryCheckout {...props} />;
}

function Account({ user, orders, message }) {
  const [profile, setProfile] = useState({ name: user?.name || "", phone: "", marketingConsent: false });
  const [addresses, setAddresses] = useState([]);
  const [editingAddressId, setEditingAddressId] = useState("");
  const [address, setAddress] = useState({ label: "Home", fullName: user?.name || "", phone: "", addressLine1: "", addressLine2: "", city: "", state: "", postalCode: "", country: "India", isDefault: true });
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    api("/api/auth/profile").then(({ user: data }) => {
      setProfile({ name: data.name || "", phone: data.phone || "", marketingConsent: Boolean(data.marketingConsent) });
      setAddresses(data.addresses || []);
    }).catch((problem) => setError(problem.message));
  }, []);
  async function saveProfile(event) {
    event.preventDefault();
    setFeedback(""); setError("");
    try {
      await api("/api/auth/profile", { method: "PATCH", body: JSON.stringify(profile) });
      setFeedback("Profile saved.");
    } catch (problem) { setError(problem.message); }
  }
  async function saveAddress(event) {
    event.preventDefault();
    setFeedback(""); setError("");
    try {
      const endpoint = editingAddressId ? `/api/auth/addresses/${editingAddressId}` : "/api/auth/addresses";
      const { addresses: saved } = await api(endpoint, { method: editingAddressId ? "PATCH" : "POST", body: JSON.stringify(address) });
      setAddresses(saved);
      setAddress({ label: "Home", fullName: profile.name || user.name || "", phone: "", addressLine1: "", addressLine2: "", city: "", state: "", postalCode: "", country: "India", isDefault: false });
      setEditingAddressId("");
      setFeedback(editingAddressId ? "Address updated." : "Address saved.");
    } catch (problem) { setError(problem.message); }
  }
  async function deleteAddress(id) {
    setError(""); setFeedback("");
    try {
      const { addresses: saved } = await api(`/api/auth/addresses/${id}`, { method: "DELETE" });
      setAddresses(saved);
      setFeedback("Address removed.");
    } catch (problem) { setError(problem.message); }
  }
  return <main className="wrap section"><p className="eyebrow">Your account</p><h1 className="page-title">Welcome, {user?.name || user?.email}</h1>{message && <p className="notice" role="status">{message}</p>}{feedback && <p className="notice" role="status">{feedback}</p>}{error && <p className="error" role="alert">{error}</p>}<div className="account-grid"><div><form className="auth-card" onSubmit={saveProfile}><h2>Your profile</h2><label>Name<input value={profile.name} onChange={(event) => setProfile({ ...profile, name: event.target.value })} required /></label><label>Phone<input value={profile.phone} onChange={(event) => setProfile({ ...profile, phone: event.target.value })} /></label><label className="consent"><input type="checkbox" checked={profile.marketingConsent} onChange={(event) => setProfile({ ...profile, marketingConsent: event.target.checked })} /> I agree to receive optional marketing emails.</label><button className="button button-dark full-width">Save profile</button></form><ProfilePicture /><CustomerChangePassword /></div><section><h2 className="subheading">Saved addresses</h2>{addresses.map((saved) => <article key={saved._id} className="order-row"><div><strong>{saved.label}{saved.isDefault ? " · Default" : ""}</strong><p>{saved.fullName}, {saved.addressLine1}{saved.addressLine2 ? `, ${saved.addressLine2}` : ""}, {saved.city}, {saved.state} {saved.postalCode}</p></div><div className="inline-actions"><button className="text-link" onClick={() => { setEditingAddressId(saved._id); setAddress({ ...saved }); }}>Edit</button><button className="text-link" onClick={() => deleteAddress(saved._id)}>Remove</button></div></article>)}<form className="auth-card address-form" onSubmit={saveAddress}><h2>{editingAddressId ? "Edit address" : "Add address"}</h2><label>Label<input value={address.label} onChange={(event) => setAddress({ ...address, label: event.target.value })} required /></label>{[["fullName","Full name"],["phone","Phone"],["addressLine1","Address"],["addressLine2","Address line 2"],["city","City"],["state","State"],["postalCode","PIN code"]].map(([key,label]) => <label key={key}>{label}<input required={key !== "addressLine2"} value={address[key]} onChange={(event) => setAddress({ ...address, [key]: event.target.value })} /></label>)}<label className="consent"><input type="checkbox" checked={address.isDefault} onChange={(event) => setAddress({ ...address, isDefault: event.target.checked })} /> Make default</label><button className="button button-secondary full-width">{editingAddressId ? "Update address" : "Save address"}</button>{editingAddressId && <button type="button" className="text-link" onClick={() => { setEditingAddressId(""); setAddress({ label: "Home", fullName: profile.name || user.name || "", phone: "", addressLine1: "", addressLine2: "", city: "", state: "", postalCode: "", country: "India", isDefault: false }); }}>Cancel editing</button>}</form></section></div><h2 className="subheading">Your orders</h2>{orders.length ? orders.map((order) => <article className="order-row" key={order._id}><div><Link to={`/orders/${order._id}`}><strong>{order.orderNumber}</strong></Link><p>{new Date(order.createdAt).toLocaleDateString("en-IN")} · {order.status.replaceAll("_", " ")}</p></div><strong>{formatPrice(order.totalMinor)}</strong></article>) : <p className="empty-state">Orders you place will appear here.</p>}<CustomerActivity /><CustomerRewards /></main>;
}

function CustomerOrderDetail({ message, addToCart, user }) {
  const { orderId } = useParams();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState("");
  const [requestReason, setRequestReason] = useState("");
  const [requestType, setRequestType] = useState("return");
  const [feedback, setFeedback] = useState(message || "");
  const [busy, setBusy] = useState(false);
  const [contact, setContact] = useState(null);
  useEffect(() => {
    let active = true;
    api(`/api/orders/${encodeURIComponent(orderId)}`)
      .then(({ order: found }) => { if (active) setOrder(found); })
      .catch((problem) => { if (active) setError(problem.message); });
    return () => { active = false; };
  }, [orderId]);
  async function refreshOrder() {
    const { order: found } = await api(`/api/orders/${encodeURIComponent(orderId)}`);
    setOrder(found);
  }
  async function requestAction(path, body) {
    setBusy(true); setError(""); setFeedback("");
    try {
      const result = await api(`/api/orders/${encodeURIComponent(orderId)}/${path}`, { method: "POST", body: JSON.stringify(body) });
      if (result.order) setOrder({ ...result.order, requests: order.requests || [] });
      setFeedback(result.request || path === "exchange" ? "Your request was submitted for store review." : "Order cancelled.");
      setRequestReason("");
      await refreshOrder();
    } catch (problem) { setError(problem.message); }
    finally { setBusy(false); }
  }
  useEffect(() => {
    api("/api/store-settings").then(setContact).catch(() => {});
  }, []);
  if (!order) return <main className="wrap section"><h1 className="page-title">{error ? "Order unavailable" : "Loading order…"}</h1>{error && <p className="error" role="alert">{error}</p>}<Link to="/account">Back to account</Link></main>;
  const steps = ["paid", "processing", "shipped", "delivered"];
  const currentStep = steps.indexOf(order.status);
  const mayCancel = ["pending_payment", "paid", "processing"].includes(order.status);
  const hasOpenRequest = (order.requests || []).some((item) => ["submitted", "under_review", "approved"].includes(item.status));
  return (
    <main className="wrap section">
      <p className="eyebrow">Order details</p>
      <h1 className="page-title">{order.orderNumber}</h1>
      {feedback && <p className="notice" role="status">{feedback}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="order-detail-layout">
        <section>
          <div className="order-timeline">
            <h2>Order status</h2>
            <p className="status-label">{order.paymentMethod === "cod" && !order.adminAcknowledgedAt && order.status === "processing" ? "Awaiting store confirmation" : order.status === "shipped" ? "Out for delivery" : order.status.replaceAll("_", " ")}</p>
            {order.deliveryOutcome === "failed" && <p className="error">Delivery attempt failed · {order.deliveryNote}</p>}
            {order.deliveryAgent && <p>Delivery agent: {order.deliveryAgent} {order.deliveryPhone && <>· <a href={`tel:${order.deliveryPhone}`}>{order.deliveryPhone}</a></>}</p>}
            {currentStep >= 0 && <ol>{steps.map((step, index) => <li className={index <= currentStep ? "complete" : ""} key={step}>{step}</li>)}</ol>}
            {order.status === "pending_payment" && <p>Payment is pending. This order will be cancelled and reserved stock released if payment is not completed before the reservation expires.</p>}
          </div>
          <h2 className="subheading">Items</h2>
          {order.items.map((item) => <article className="cart-item" key={item._id}><img src={item.image || "/store/hero.svg"} alt="" /><div><h3>{item.name}</h3><p>Qty {item.quantity} · {formatPrice(item.unitPriceMinor)} each{item.variantLabel ? ` · ${item.variantLabel}` : ""}{item.customization ? ` · “${item.customization}”` : ""}</p><ReorderItem item={item} addToCart={addToCart} /></div><strong>{formatPrice(item.unitPriceMinor * item.quantity)}</strong></article>)}
          <h2 className="subheading">Delivery address</h2>
          <p>{order.shippingAddress.fullName}, {order.shippingAddress.addressLine1}, {order.shippingAddress.city}, {order.shippingAddress.state} {order.shippingAddress.postalCode}</p>
          {(order.deliveryDate || order.deliverySlotLabel) && <p>Slot: {order.deliveryDate} {order.deliverySlotLabel}</p>}
          {order.trackingNumber && <p>Courier: {order.courierName} · {order.trackingUrl ? <a href={order.trackingUrl} target="_blank" rel="noreferrer">{order.trackingNumber}</a> : order.trackingNumber}</p>}
          <button className="button button-secondary" onClick={() => downloadInvoice(order)}>Download invoice</button>
          {user && order.status === "delivered" && !hasOpenRequest && <form className="auth-card request-form" onSubmit={(event) => { event.preventDefault(); requestAction(requestType === "exchange" ? "exchange" : "returns", { type: requestType, reason: requestReason }); }}>
            <h2>Request a return or refund</h2>
            <p>The store team will review your request; no refund is issued automatically.</p>
            <label>Request type<select value={requestType} onChange={(event) => setRequestType(event.target.value)}><option value="return">Return</option><option value="refund">Refund review</option><option value="exchange">Exchange</option></select></label>
            <label>Reason<textarea minLength={5} maxLength={1000} required value={requestReason} onChange={(event) => setRequestReason(event.target.value)} /></label>
            <button className="button button-secondary" disabled={busy}>Submit request</button>
          </form>}
          {user && mayCancel && !hasOpenRequest && <form className="auth-card request-form" onSubmit={(event) => { event.preventDefault(); requestAction("cancellation", { reason: requestReason }); }}>
            <h2>{order.status === "pending_payment" && !order.paymentOrderId ? "Cancel order" : "Request cancellation"}</h2>
            <label>Reason (optional)<textarea maxLength={1000} value={requestReason} onChange={(event) => setRequestReason(event.target.value)} /></label>
            <button className="button button-secondary" disabled={busy}>{order.status === "pending_payment" && !order.paymentOrderId ? "Cancel this order" : "Submit cancellation request"}</button>
          </form>}
          {(order.requests || []).map((item) => <article className="order-row" key={item.id}><div><strong>{item.type} request · {item.status.replaceAll("_", " ")}</strong><p>{item.reason || "No reason provided"}</p></div></article>)}
        </section>
        <aside className="summary">
          <h2>Summary</h2>
          <p><span>Payment method</span><strong>{order.paymentMethod === "cod" ? "Cash on delivery" : "Razorpay"}</strong></p>
          <p><span>Payment status</span><strong>{order.paymentStatus === "paid" ? "Paid" : order.paymentMethod === "cod" ? "Due on delivery" : "Pending"}</strong></p>
          <p><span>Subtotal</span><strong>{formatPrice(order.subtotalMinor)}</strong></p>
          {order.discountMinor > 0 && <p><span>Discount{order.couponCode ? ` · ${order.couponCode}` : ""}</span><strong>−{formatPrice(order.discountMinor)}</strong></p>}
          <p><span>Delivery</span><strong>{formatPrice(order.shippingMinor)}</strong></p>
          <p><span>Tax</span><strong>{formatPrice(order.taxMinor)}</strong></p>
          <p className="summary-total"><span>Total</span><strong>{formatPrice(order.totalMinor)}</strong></p>
          <small>Placed {new Date(order.createdAt).toLocaleString("en-IN")}</small>
          {contact?.contact?.email && <p>Questions? <a href={`mailto:${contact.contact.email}`}>{contact.contact.email}</a></p>}
        </aside>
      </div>
      <p><Link className="text-link" to="/account">Back to your account</Link></p>
    </main>
  );
}

function ContactPage({ contact, user }) {
  const [form, setForm] = useState({ name: "", email: "", message: "" });
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  async function submit(event) {
    event.preventDefault(); setError(""); setFeedback("");
    try {
      const result = await api("/api/contact", { method: "POST", body: JSON.stringify(form) });
      setFeedback(result.message);
      setForm({ name: "", email: "", message: "" });
    } catch (problem) { setError(problem.message); }
  }
  const phoneDigits = (contact?.phone || "").replace(/\D/g, "");
  const whatsappNumber = phoneDigits.length === 10 ? `91${phoneDigits}` : phoneDigits;
  return <main className="wrap auth-layout"><div><p className="eyebrow">Friend’s Bakery · Cumbum</p><h1 className="page-title">Visit or get in touch.</h1><p>{contact?.address}</p>{contact?.phone && <p><a href={`tel:${contact.phone}`}>Call: {contact.phone}</a></p>}{whatsappNumber && <p><a href={`https://wa.me/${whatsappNumber}`} target="_blank" rel="noreferrer">Message us on WhatsApp</a></p>}{contact?.instagram && <p><a href={contact.instagram} target="_blank" rel="noreferrer">Follow us on Instagram</a></p>}<p>For wholesale, retail and bulk orders, send us a message.</p><SupportChat user={user} /></div><form className="auth-card" onSubmit={submit}><h2>Send us a message</h2>{error && <p className="error" role="alert">{error}</p>}{feedback && <p className="notice" role="status">{feedback}</p>}<label>Your name<input required minLength={2} maxLength={120} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label><label>Email<input type="email" required value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label><label>Message<textarea required minLength={10} maxLength={5000} value={form.message} onChange={(event) => setForm({ ...form, message: event.target.value })} /></label><button className="button button-dark">Send message</button></form></main>;
}

function PolicyPage({ title, content }) {
  return <main className="wrap section"><p className="eyebrow">Store information</p><h1 className="page-title">{title}</h1>{content ? <div className="policy-copy">{content}</div> : <p className="lead">This information is being finalized by the store. Please contact the store team before relying on shipping, privacy, returns, or legal terms.</p>}{title === "Privacy information" && <section className="cookie-information"><h2>Essential cookies</h2><p>Essential cookies support sign-in, guest baskets and order lookup. If you choose Allow history, this browser also remembers up to eight recently viewed product links for 14 days.</p><p>You can change your choice using Cookie preferences below the footer. Turning history off clears the saved list. Saved treats also use browser storage.</p></section>}<Link className="button button-dark" to="/contact">Contact the bakery <span>→</span></Link></main>;
}

function Admin({ user, onCatalogChanged }) {
  const location = useLocation();
  const navigate = useNavigate();
  const activeSection = location.pathname === "/admin"
    ? "overview"
    : location.pathname === "/admin/products/new"
      ? "product-new"
      : location.pathname.split("/")[2] || "overview";
  const sectionTitles = {
    overview: "Admin overview",
    products: "Products",
    "product-new": "Add product",
    orders: "Orders",
    customers: "Customers",
    support: "Customer support",
    promotions: "Promotions",
    settings: "Store settings",
    operations: "Bakery operations",
  };
  const [dashboard, setDashboard] = useState(null);
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [newOrderNotifications, setNewOrderNotifications] = useState([]);
  const [acknowledgingOrderIds, setAcknowledgingOrderIds] = useState([]);
  const [orderRefreshError, setOrderRefreshError] = useState("");
  const seenOrderIds = useRef(null);
  const [admins, setAdmins] = useState([]);
  const [categories, setCategories] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [customerSearch, setCustomerSearch] = useState("");
  const [productQuery, setProductQuery] = useState("");
  const [productStatus, setProductStatusFilter] = useState("all");
  const [stockFilter, setStockFilter] = useState("all");
  const [productSort, setProductSort] = useState("name");
  const [orderQuery, setOrderQuery] = useState("");
  const [orderStatus, setOrderStatus] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const filteredProducts = products.filter((p) =>
    [p.name, p.brand, p.category, p.subcategory].some((v) => String(v || "").toLowerCase().includes(productQuery.trim().toLowerCase()))
    && (productStatus === "all" || p.publicationStatus === productStatus)
    && (stockFilter === "all" || (stockFilter === "out" ? p.stockQuantity === 0 : p.stockQuantity > 0 && p.stockQuantity <= (dashboard?.lowStockThreshold ?? 5)))
  ).sort((a, b) => productSort === "stock" ? a.stockQuantity - b.stockQuantity
    : productSort === "price" ? a.priceMinor - b.priceMinor : a.name.localeCompare(b.name));
  const filteredOrders = orders.filter((o) =>
    [o.orderNumber, o.user?.name, o.user?.email].some((v) => String(v || "").toLowerCase().includes(orderQuery.trim().toLowerCase()))
    && (orderStatus === "all" || o.status === orderStatus)
    && (paymentFilter === "all" || o.paymentStatus === paymentFilter)
  );
  function resetProductFilters() { setProductQuery(""); setProductStatusFilter("all"); setStockFilter("all"); setProductSort("name"); }
  function resetOrderFilters() { setOrderQuery(""); setOrderStatus("all"); setPaymentFilter("all"); }

  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [banners, setBanners] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [customerRequests, setCustomerRequests] = useState([]);
  const [contactMessages, setContactMessages] = useState([]);
  const [settingsForm, setSettingsForm] = useState({
    flatShipping: "", freeThreshold: "", taxPercent: "", codEnabled: false, lowStockThreshold: "5",
    email: "", phone: "", address: "", instagram: "", facebook: "",
    shippingPolicy: "", returnsPolicy: "", privacyPolicy: "", termsPolicy: "",
  });
  const [settingsConfigured, setSettingsConfigured] = useState({ shipping: false, tax: false });
  const [couponForm, setCouponForm] = useState({ code: "", discountType: "percent", discountValue: "", minimumSpend: "", maxDiscount: "", maxRedemptions: "" });
  const [error, setError] = useState("");
  const [productError, setProductError] = useState("");
  const [savingProduct, setSavingProduct] = useState(false);
  const [form, setForm] = useState({ name: "", slug: "", description: "", category: "", subcategory: "", brand: "Friend’s Bakery", price: "", compareAtPrice: "", stock: "", ingredients: "", allergens: "", servingSize: "", shelfLife: "", storageInstructions: "", occasionTags: "", prepLeadHours: "0" });
  const [variantDraft, setVariantDraft] = useState({ label: "", size: "", color: "", flavor: "", weightGrams: "", price: "", stock: "" });
  const [trackingDraft, setTrackingDraft] = useState({});
  const [editingProduct, setEditingProduct] = useState(null);
  const [slugEdited, setSlugEdited] = useState(false);
  const [adminForm, setAdminForm] = useState({ name: "", email: "", password: "", confirmPassword: "" });
  const [imageFiles, setImageFiles] = useState([]);
  const [editImageFiles, setEditImageFiles] = useState([]);
  const [categoryForm, setCategoryForm] = useState("");
  const [subcategoryForm, setSubcategoryForm] = useState({});
  const [bannerForm, setBannerForm] = useState({ alt: "", href: "", position: "0" });
  const [bannerFile, setBannerFile] = useState(null);
  useEffect(() => {
    if (!isAdminRole(user?.role)) return undefined;
    let active = true;
    const requests = [
      api("/api/admin/products"),
      api("/api/admin/orders"),
      api("/api/admin/store-settings"),
      api("/api/admin/coupons"),
      api("/api/admin/customer-requests"),
      api("/api/admin/contact-messages"),
      api("/api/admin/dashboard"),
      api("/api/admin/categories"),
      api("/api/admin/customers"),
      api("/api/admin/reviews"),
      api("/api/admin/banners"),
    ];
    if (user.role === "super_admin") requests.push(api("/api/admin/users"));
    Promise.all(requests)
      .then(([productResult, orderResult, storeSettings, couponResult, requestResult, messageResult, dashboardResult, categoryResult, customerResult, reviewResult, bannerResult, adminResult]) => {
        if (active) {
          setProducts(productResult.products);
          setOrders(orderResult.orders);
          seenOrderIds.current = new Set(orderResult.orders.map((order) => order._id));
          setDashboard(dashboardResult);
          setCategories(categoryResult.categories);
          setCustomers(customerResult.customers);
          setReviews(reviewResult.reviews);
          setBanners(bannerResult.banners);
          setCoupons(couponResult.coupons);
          setCustomerRequests(requestResult.requests);
          setContactMessages(messageResult.messages);
          setSettingsConfigured({ shipping: Boolean(storeSettings.shipping.configured), tax: Boolean(storeSettings.tax.configured) });
          setSettingsForm({
            flatShipping: (storeSettings.shipping.flatMinor / 100).toString(),
            freeThreshold: storeSettings.shipping.freeThresholdMinor === null ? "" : (storeSettings.shipping.freeThresholdMinor / 100).toString(),
            taxPercent: (storeSettings.tax.rateBps / 100).toString(),
            codEnabled: Boolean(storeSettings.payments?.codEnabled),
            lowStockThreshold: String(storeSettings.inventory?.lowStockThreshold ?? 5),
            email: storeSettings.website?.email || "",
            phone: storeSettings.website?.phone || "",
            address: storeSettings.website?.address || "",
            instagram: storeSettings.website?.instagram || "",
            facebook: storeSettings.website?.facebook || "",
            shippingPolicy: storeSettings.policies?.shipping || "",
            returnsPolicy: storeSettings.policies?.returns || "",
            privacyPolicy: storeSettings.policies?.privacy || "",
            termsPolicy: storeSettings.policies?.terms || "",
          });
          setAdmins(adminResult?.admins || []);
        }
      })
      .catch((problem) => { if (active) setError(problem.message); });
    return () => { active = false; };
  }, [user]);
  useEffect(() => {
    if (!location.hash) return;
    const target = decodeURIComponent(location.hash.slice(1));
    requestAnimationFrame(() => document.getElementById(target)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }, [location.pathname, location.hash]);
  useEffect(() => {
    if (!isAdminRole(user?.role)) return undefined;
    let active = true;
    let refreshing = false;
    const refresh = async () => {
      if (refreshing) return;
      refreshing = true;
      try {
        const [{ orders: found }, freshDashboard] = await Promise.all([
          api("/api/admin/orders"),
          api("/api/admin/dashboard"),
        ]);
        if (!active) return;
        const previouslySeen = seenOrderIds.current;
        if (previouslySeen) {
          const newlyBooked = found.filter((order) => (
            !previouslySeen.has(order._id)
            && (order.paymentMethod === "cod" || order.paymentStatus === "paid")
          ));
          if (newlyBooked.length) {
            setNewOrderNotifications((current) => {
              const notifications = new Map(current.map((order) => [order._id, order]));
              newlyBooked.forEach((order) => notifications.set(order._id, order));
              return Array.from(notifications.values()).slice(-5);
            });
          }
        }
        seenOrderIds.current = new Set(found.map((order) => order._id));
        setOrders(found);
        setDashboard(freshDashboard);
        setOrderRefreshError("");
      } catch (problem) {
        if (active) setOrderRefreshError(problem.message);
      } finally {
        refreshing = false;
      }
    };
    const interval = window.setInterval(refresh, 15_000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [user]);
  function updateProductField(key, value) {
    if (key === "slug") setSlugEdited(true);
    setForm((current) => ({
      ...current,
      [key]: key === "slug" ? slugify(value) : value,
      ...(key === "name" && !slugEdited ? { slug: slugify(value) } : {}),
    }));
  }
  async function refreshProducts() {
    const { products: found } = await api("/api/admin/products");
    setProducts(found);
    await onCatalogChanged();
  }
  async function refreshCategories() {
    const { categories: found } = await api("/api/admin/categories");
    setCategories(found);
  }
  async function refreshOrders() {
    const [{ orders: found }, freshDashboard] = await Promise.all([
      api("/api/admin/orders"),
      api("/api/admin/dashboard"),
    ]);
    setOrders(found);
    setDashboard(freshDashboard);
  }
  function beginEditProduct(product) {
    setProductError("");
    setEditingProduct({
      ...product,
      price: (product.priceMinor / 100).toString(),
      compareAtPrice: product.compareAtPriceMinor ? (product.compareAtPriceMinor / 100).toString() : "",
      stock: String(product.stockQuantity),
      occasionTags: Array.isArray(product.occasionTags) ? product.occasionTags.join(", ") : (product.occasionTags || ""),
      prepLeadHours: String(product.prepLeadHours || 0),
      isBundle: Boolean(product.isBundle),
    });
    setEditImageFiles([]);
  }
  async function saveProductEdits(event) {
    event.preventDefault();
    setProductError("");
    setSavingProduct(true);
    try {
      const newImages = [];
      for (const imageFile of editImageFiles) {
        const upload = new FormData();
        upload.append("image", imageFile);
        const result = await api("/api/admin/media", { method: "POST", body: upload });
        newImages.push({ url: result.url, publicId: result.publicId, alt: editingProduct.name });
      }
      const { product } = await api(`/api/admin/products/${editingProduct._id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: editingProduct.name,
          slug: editingProduct.slug,
          description: editingProduct.description,
          category: editingProduct.category,
          subcategory: editingProduct.subcategory,
          brand: editingProduct.brand,
          priceMinor: Math.round(Number(editingProduct.price) * 100),
          compareAtPriceMinor: editingProduct.compareAtPrice ? Math.round(Number(editingProduct.compareAtPrice) * 100) : null,
          stockQuantity: Number(editingProduct.stock),
          images: [...editingProduct.images, ...newImages],
          publicationStatus: editingProduct.publicationStatus,
          ingredients: editingProduct.ingredients || "",
          allergens: editingProduct.allergens || "",
          servingSize: editingProduct.servingSize || "",
          shelfLife: editingProduct.shelfLife || "",
          storageInstructions: editingProduct.storageInstructions || "",
          occasionTags: String(editingProduct.occasionTags || "").split(",").map((tag) => tag.trim()).filter(Boolean),
          prepLeadHours: Number(editingProduct.prepLeadHours || 0),
          isBundle: Boolean(editingProduct.isBundle),
        }),
      });
      setProducts((current) => current.map((item) => item._id === product._id ? product : item));
      setEditingProduct(null);
      setEditImageFiles([]);
      await onCatalogChanged();
    } catch (problem) { setProductError(problem.message); }
    finally { setSavingProduct(false); }
  }
  async function addVariant(event, productId) {
    event.preventDefault();
    setProductError("");
    try {
      const product = products.find((item) => item._id === productId);
      await api(`/api/admin/products/${productId}/variants`, {
        method: "POST",
        body: JSON.stringify({
          label: variantDraft.label,
          size: variantDraft.size,
          color: variantDraft.color,
          flavor: variantDraft.flavor,
          weightGrams: variantDraft.weightGrams ? Number(variantDraft.weightGrams) : null,
          priceMinor: Math.round(Number(variantDraft.price) * 100),
          stockQuantity: Number(variantDraft.stock || 0),
          isDefault: !(product?.variants || []).length,
        }),
      });
      setVariantDraft({ label: "", size: "", color: "", flavor: "", weightGrams: "", price: "", stock: "" });
      await refreshProducts();
    } catch (problem) { setProductError(problem.message); }
  }
  async function saveTracking(order) {
    const draft = trackingDraft[order._id] || {};
    setError("");
    try {
      const { order: updated } = await api(`/api/admin/orders/${order._id}/tracking`, {
        method: "PATCH",
        body: JSON.stringify({
          trackingNumber: draft.trackingNumber ?? order.trackingNumber ?? "",
          courierName: draft.courierName ?? order.courierName ?? "",
          trackingUrl: draft.trackingUrl ?? order.trackingUrl ?? "",
        }),
      });
      setOrders((current) => current.map((item) => item._id === updated._id ? updated : item));
    } catch (problem) { setError(problem.message); }
  }
  async function setProductStatus(product, publicationStatus) {
    setError("");
    try {
      const result = publicationStatus === "archived"
        ? await api(`/api/admin/products/${product._id}`, { method: "DELETE" })
        : await api(`/api/admin/products/${product._id}`, { method: "PATCH", body: JSON.stringify({ publicationStatus }) });
      setProducts((current) => current.map((item) => item._id === result.product._id ? result.product : item));
      await onCatalogChanged();
    } catch (problem) { setError(problem.message); }
  }
  async function createCategory(event) {
    event.preventDefault();
    setError("");
    try {
      await api("/api/admin/categories", { method: "POST", body: JSON.stringify({ name: categoryForm }) });
      setCategoryForm("");
      await refreshCategories();
      await onCatalogChanged();
    } catch (problem) { setError(problem.message); }
  }
  async function renameCategory(event, category) {
    event.preventDefault();
    setError("");
    try {
      const name = new FormData(event.currentTarget).get("name");
      await api(`/api/admin/categories/${category.id}`, { method: "PATCH", body: JSON.stringify({ name }) });
      await Promise.all([refreshCategories(), refreshProducts()]);
      await onCatalogChanged();
    } catch (problem) { setError(problem.message); }
  }
  async function removeCategory(category) {
    setError("");
    try {
      await api(`/api/admin/categories/${category.id}`, { method: "DELETE" });
      await refreshCategories();
      await onCatalogChanged();
    } catch (problem) { setError(problem.message); }
  }
  async function createSubcategory(event, category) {
    event.preventDefault();
    setError("");
    try {
      await api(`/api/admin/categories/${category.id}/subcategories`, {
        method: "POST",
        body: JSON.stringify({ name: subcategoryForm[category.id] || "" }),
      });
      setSubcategoryForm((current) => ({ ...current, [category.id]: "" }));
      await refreshCategories();
      await onCatalogChanged();
    } catch (problem) { setError(problem.message); }
  }
  async function renameSubcategory(event, subcategory) {
    event.preventDefault();
    setError("");
    try {
      const name = new FormData(event.currentTarget).get("name");
      await api(`/api/admin/subcategories/${subcategory.id}`, { method: "PATCH", body: JSON.stringify({ name }) });
      await Promise.all([refreshCategories(), refreshProducts()]);
      await onCatalogChanged();
    } catch (problem) { setError(problem.message); }
  }
  async function removeSubcategory(subcategory) {
    setError("");
    try {
      await api(`/api/admin/subcategories/${subcategory.id}`, { method: "DELETE" });
      await refreshCategories();
      await onCatalogChanged();
    } catch (problem) { setError(problem.message); }
  }
  async function toggleCustomer(customer, active) {
    setError("");
    try {
      const { customer: updated } = await api(`/api/admin/customers/${customer.id}`, { method: "PATCH", body: JSON.stringify({ active }) });
      setCustomers((current) => current.map((item) => item.id === updated.id ? { ...item, ...updated } : item));
      if (selectedCustomer?.id === customer.id) setSelectedCustomer((current) => ({ ...current, active }));
    } catch (problem) { setError(problem.message); }
  }
  async function viewCustomer(customer) {
    setError("");
    try {
      const { customer: details } = await api(`/api/admin/customers/${customer.id}`);
      setSelectedCustomer(details);
    } catch (problem) { setError(problem.message); }
  }
  async function moderateReview(review, status) {
    setError("");
    try {
      const result = await api(`/api/admin/reviews/${review.id}`, { method: "PATCH", body: JSON.stringify({ status }) });
      setReviews((current) => current.map((item) => item.id === review.id ? { ...item, status: result.status } : item));
    } catch (problem) { setError(problem.message); }
  }
  async function createBanner(event) {
    event.preventDefault();
    setError("");
    const formElement = event.currentTarget;
    try {
      if (!bannerFile) throw new Error("Choose an image for this banner.");
      const upload = new FormData();
      upload.append("image", bannerFile);
      const result = await api("/api/admin/media", { method: "POST", body: upload });
      const created = await api("/api/admin/banners", {
        method: "POST",
        body: JSON.stringify({
          imageUrl: result.url,
          publicId: result.publicId,
          alt: bannerForm.alt,
          href: bannerForm.href,
          position: Number(bannerForm.position),
        }),
      });
      setBanners((current) => [...current, created.banner].sort((a, b) => a.position - b.position));
      setBannerForm({ alt: "", href: "", position: "0" });
      setBannerFile(null);
      formElement.reset();
      await onCatalogChanged();
    } catch (problem) { setError(problem.message); }
  }
  async function updateBanner(banner, changes) {
    setError("");
    try {
      const { banner: updated } = await api(`/api/admin/banners/${banner.id}`, { method: "PATCH", body: JSON.stringify(changes) });
      setBanners((current) => current.map((item) => item.id === updated.id ? { ...item, ...updated } : item).sort((a, b) => a.position - b.position));
      await onCatalogChanged();
    } catch (problem) { setError(problem.message); }
  }
  async function deleteBanner(banner) {
    setError("");
    try {
      await api(`/api/admin/banners/${banner.id}`, { method: "DELETE" });
      setBanners((current) => current.filter((item) => item.id !== banner.id));
      await onCatalogChanged();
    } catch (problem) { setError(problem.message); }
  }
  async function submit(event) {
    event.preventDefault();
    setProductError("");
    setSavingProduct(true);
    try {
      let images = [];
      for (const imageFile of imageFiles) {
        const upload = new FormData();
        upload.append("image", imageFile);
        const result = await api("/api/admin/media", { method: "POST", body: upload });
        images.push({ url: result.url, publicId: result.publicId, alt: form.name });
      }
      const { product } = await api("/api/admin/products", { method: "POST", body: JSON.stringify({
        name: form.name,
        slug: form.slug,
        description: form.description,
        category: form.category,
        subcategory: form.subcategory,
        brand: form.brand,
        priceMinor: Math.round(Number(form.price) * 100),
        compareAtPriceMinor: form.compareAtPrice ? Math.round(Number(form.compareAtPrice) * 100) : null,
        stockQuantity: Number(form.stock),
        images,
        publicationStatus: "published",
        ingredients: form.ingredients || "",
        allergens: form.allergens || "",
        servingSize: form.servingSize || "",
        shelfLife: form.shelfLife || "",
        storageInstructions: form.storageInstructions || "",
        occasionTags: String(form.occasionTags || "").split(",").map((tag) => tag.trim()).filter(Boolean),
        prepLeadHours: Number(form.prepLeadHours || 0),
        isBundle: Boolean(form.isBundle),
      }) });
      setProducts((current) => [product, ...current]);
      setForm({ name: "", slug: "", description: "", category: "", subcategory: "", brand: "Friend’s Bakery", price: "", compareAtPrice: "", stock: "", ingredients: "", allergens: "", servingSize: "", shelfLife: "", storageInstructions: "", occasionTags: "", prepLeadHours: "0" });
      setSlugEdited(false);
      setImageFiles([]);
      await onCatalogChanged();
    } catch (problem) { setProductError(problem.message); }
    finally { setSavingProduct(false); }
  }
  async function createAdmin(event) {
    event.preventDefault(); setError("");
    try {
      await api("/api/admin/users", { method: "POST", body: JSON.stringify(adminForm) });
      setAdminForm({ name: "", email: "", password: "", confirmPassword: "" });
      const { admins: refreshed } = await api("/api/admin/users");
      setAdmins(refreshed);
    } catch (problem) { setError(problem.message); }
  }
  async function setAdminActive(admin, active) {
    setError("");
    try {
      const { admin: updated } = await api(`/api/admin/users/${admin.id}`, { method: "PATCH", body: JSON.stringify({ active }) });
      setAdmins((current) => current.map((item) => item.id === updated.id ? updated : item));
    } catch (problem) { setError(problem.message); }
  }
  if (!user) return <Navigate to="/admin/login" replace />;
  if (!isAdminRole(user.role)) return <main className="wrap section"><h1 className="page-title">Admin access required</h1><Link to="/admin/login">Sign in as an administrator</Link></main>;
  if (!sectionTitles[activeSection]) return <Navigate to="/admin" replace />;
  async function changeOrderStatus(orderId, status) {
    try {
      const { order } = await api(`/api/admin/orders/${orderId}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
      setOrders((current) => current.map((item) => item._id === order._id ? order : item));
      setDashboard(await api("/api/admin/dashboard"));
    } catch (problem) { setError(problem.message); }
  }
  async function acknowledgeOrder(orderId) {
    setError("");
    setAcknowledgingOrderIds((current) => [...current, orderId]);
    try {
      const { order } = await api(`/api/admin/orders/${orderId}/acknowledge`, { method: "PATCH" });
      setOrders((current) => current.map((item) => item._id === order._id ? order : item));
      setDashboard((current) => current
        ? {
          ...current,
          totals: {
            ...current.totals,
            awaitingAcknowledgementOrders: Math.max(0, (current.totals.awaitingAcknowledgementOrders || 0) - 1),
          },
          recentOrders: current.recentOrders.map((item) => item._id === order._id ? order : item),
        }
        : current);
    } catch (problem) {
      setError(problem.message);
    } finally {
      setAcknowledgingOrderIds((current) => current.filter((id) => id !== orderId));
    }
  }
  async function markCodPaid(orderId) {
    try {
      const { order } = await api(`/api/admin/orders/${orderId}/payment-status`, {
        method: "PATCH",
        body: JSON.stringify({ status: "paid" }),
      });
      setOrders((current) => current.map((item) => item._id === order._id ? order : item));
      setDashboard(await api("/api/admin/dashboard"));
    } catch (problem) { setError(problem.message); }
  }
  async function saveStoreSettings(event) {
    event.preventDefault(); setError("");
    const flatShipping = Number(settingsForm.flatShipping);
    const freeThreshold = settingsForm.freeThreshold === "" ? null : Number(settingsForm.freeThreshold);
    const taxPercent = Number(settingsForm.taxPercent);
    const lowStockThreshold = Number(settingsForm.lowStockThreshold);
    if (!Number.isFinite(flatShipping) || flatShipping < 0 || (freeThreshold !== null && (!Number.isFinite(freeThreshold) || freeThreshold < 0))
      || !Number.isFinite(taxPercent) || taxPercent < 0 || taxPercent > 100
      || !Number.isInteger(lowStockThreshold) || lowStockThreshold < 0 || lowStockThreshold > 100_000) {
      setError("Enter valid delivery amounts, a tax rate from 0 to 100%, and a whole-number stock threshold.");
      return;
    }
    try {
      const result = await api("/api/admin/store-settings", {
        method: "PATCH",
        body: JSON.stringify({
          shipping: { flatMinor: Math.round(flatShipping * 100), freeThresholdMinor: freeThreshold === null ? null : Math.round(freeThreshold * 100) },
          tax: { rateBps: Math.round(taxPercent * 100) },
          payments: { codEnabled: settingsForm.codEnabled },
          inventory: { lowStockThreshold },
          website: {
            email: settingsForm.email.trim(),
            phone: settingsForm.phone.trim(),
            address: settingsForm.address.trim(),
            instagram: settingsForm.instagram.trim(),
            facebook: settingsForm.facebook.trim(),
          },
          policies: {
            shipping: settingsForm.shippingPolicy.trim(),
            returns: settingsForm.returnsPolicy.trim(),
            privacy: settingsForm.privacyPolicy.trim(),
            terms: settingsForm.termsPolicy.trim(),
          },
        }),
      });
      setSettingsConfigured({ shipping: result.shipping.configured, tax: result.tax.configured });
      setSettingsForm((current) => ({ ...current, lowStockThreshold: String(result.inventory.lowStockThreshold) }));
      setDashboard(await api("/api/admin/dashboard"));
      await onCatalogChanged();
      setError("");
    } catch (problem) { setError(problem.message); }
  }
  async function createCoupon(event) {
    event.preventDefault(); setError("");
    try {
      const created = await api("/api/admin/coupons", {
        method: "POST",
        body: JSON.stringify({
          code: couponForm.code,
          discountType: couponForm.discountType,
          discountValue: couponForm.discountType === "percent" ? Number(couponForm.discountValue) : Math.round(Number(couponForm.discountValue) * 100),
          minimumSubtotalMinor: Math.round(Number(couponForm.minimumSpend || 0) * 100),
          maximumDiscountMinor: couponForm.maxDiscount ? Math.round(Number(couponForm.maxDiscount) * 100) : null,
          maxRedemptions: couponForm.maxRedemptions ? Number(couponForm.maxRedemptions) : null,
          expiresAt: couponForm.expires ? new Date(`${couponForm.expires}T23:59:59+05:30`).toISOString() : null,
        }),
      });
      setCoupons((current) => [created, ...current]);
      setCouponForm({ code: "", discountType: "percent", discountValue: "", minimumSpend: "", maxDiscount: "", maxRedemptions: "" });
    } catch (problem) { setError(problem.message); }
  }
  async function toggleCoupon(coupon) {
    try {
      const result = await api(`/api/admin/coupons/${coupon.id}`, { method: "PATCH", body: JSON.stringify({ active: !coupon.active }) });
      setCoupons((current) => current.map((item) => item.id === coupon.id ? { ...item, active: result.active } : item));
    } catch (problem) { setError(problem.message); }
  }
  async function updateCustomerRequest(request, status) {
    try {
      const result = await api(`/api/admin/customer-requests/${request.id}`, { method: "PATCH", body: JSON.stringify({ status }) });
      setCustomerRequests((current) => current.map((item) => item.id === request.id ? { ...item, status: result.status } : item));
      if (request.type === "cancellation" && status === "approved") {
        await Promise.all([refreshOrders(), refreshProducts()]);
      }
    } catch (problem) { setError(problem.message); }
  }
  async function recordRequestRefund(request) {
    setError("");
    try {
      await api(`/api/admin/orders/${request.orderId}/payment-status`, {
        method: "PATCH",
        body: JSON.stringify({ status: "refunded" }),
      });
      const result = await api(`/api/admin/customer-requests/${request.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "resolved" }),
      });
      setCustomerRequests((current) => current.map((item) => item.id === request.id ? { ...item, status: result.status, paymentStatus: "refunded" } : item));
      await refreshOrders();
    } catch (problem) { setError(problem.message); }
  }
  async function updateContactMessage(message, status) {
    try {
      const result = await api(`/api/admin/contact-messages/${message.id}`, { method: "PATCH", body: JSON.stringify({ status }) });
      setContactMessages((current) => current.map((item) => item.id === message.id ? { ...item, status: result.status } : item));
    } catch (problem) { setError(problem.message); }
  }
  return (
    <main className="wrap section">
      <p className="eyebrow">Store operations</p>
      <h1 className="page-title">{sectionTitles[activeSection] || "Admin dashboard"}</h1>
      <AdminNavigation />
      {error && <p className="error">{error}</p>}
      {orderRefreshError && <p className="error" role="alert">Order updates are temporarily unavailable: {orderRefreshError}</p>}
      <p><Link className="text-link" to="/admin/change-password">Change your password</Link></p>
      {activeSection === "operations" && <AdminBakeryOps user={user} />}
      {["overview", "orders"].includes(activeSection) && newOrderNotifications.length > 0 && <section className="notice admin-order-notice" role="status" aria-live="polite">
        <div>
          <strong>{newOrderNotifications.length === 1 ? "New order received" : `${newOrderNotifications.length} new orders received`}</strong>
          <ul>{newOrderNotifications.map((order) => <li key={order._id}>{order.orderNumber} · {formatPrice(order.totalMinor)}</li>)}</ul>
        </div>
        <button className="text-link" onClick={() => setNewOrderNotifications([])}>Dismiss</button>
      </section>}
      {activeSection === "overview" && dashboard && <>
        <section className="admin-metrics" aria-label="Store performance">
          {[
            ["Total sales", formatPrice(dashboard.totals.salesMinor)],
            ["Total orders", dashboard.totals.orders],
            ["Customers", dashboard.totals.customers],
            ["Products", dashboard.totals.products],
            ["Pending orders", dashboard.totals.pendingOrders],
            ["Awaiting acknowledgement", dashboard.totals.awaitingAcknowledgementOrders],
          ].map(([label, value]) => <article className="admin-metric" key={label}><span>{label}</span><strong>{value}</strong></article>)}
        </section>
        <div className="admin-dashboard-grid">
          <section className="admin-panel">
            <h2 className="subheading">Revenue · last 14 days</h2>
            <div className="sales-chart" aria-label="Daily paid sales for the last 14 days">
              {dashboard.sales.map((day) => {
                const peak = Math.max(1, ...dashboard.sales.map((item) => item.revenueMinor));
                return <div className="sales-day" key={day.day} title={`${day.day}: ${formatPrice(day.revenueMinor)}`}>
                  <span className="sales-bar" style={{ height: `${Math.max(3, day.revenueMinor / peak * 100)}%` }} />
                  <small>{new Date(`${day.day}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</small>
                </div>;
              })}
            </div>
          </section>
          <section className="admin-panel">
            <h2 className="subheading">Low stock · {dashboard.lowStockThreshold} or fewer</h2>
            {dashboard.lowStockProducts.length ? dashboard.lowStockProducts.map((product) => <article className="order-row" key={product._id}><div><strong>{product.name}</strong><p>{product.stockQuantity} in stock</p></div><button className="text-link" onClick={() => { resetProductFilters(); beginEditProduct(product); navigate(`/admin/products#product-${product._id}`); }}>Update stock</button></article>) : <p className="empty-state">No products currently meet the low-stock threshold.</p>}
          </section>
          <section className="admin-panel">
            <h2 className="subheading">Recent orders</h2>
            <p>New orders refresh automatically every 15 seconds while this dashboard is open.</p>
            {dashboard.recentOrders.map((order) => <article className="order-row" key={order._id}><div><strong>{order.orderNumber}</strong><p>{order.user?.name || order.user?.email} · {order.status.replaceAll("_", " ")}</p></div><strong>{formatPrice(order.totalMinor)}</strong></article>)}
          </section>
        </div>
      </>}
      {activeSection === "overview" && <AdminOverview products={products} orders={orders} onOpenOrder={(event) => {
        event.preventDefault();
        const target = event.currentTarget.getAttribute("href");
        resetOrderFilters();
        navigate(`/admin/orders#${target.slice(1)}`);
      }} onEdit={(product) => {
        resetProductFilters();
        beginEditProduct(product);
        navigate(`/admin/products#product-${product._id}`);
      }} />}
      {activeSection === "settings" && <section className="admin-settings">
        <h2 className="subheading">Website, delivery and tax settings</h2>
        <p>These are store business rules. Checkout stays unavailable until both are configured.</p>
        <p>Shipping: {settingsConfigured.shipping ? "Configured" : "Not configured"} · Tax: {settingsConfigured.tax ? "Configured" : "Not configured"}</p>
        <form className="auth-card settings-form" onSubmit={saveStoreSettings}>
          <label>Contact email<input type="email" value={settingsForm.email} onChange={(event) => setSettingsForm({ ...settingsForm, email: event.target.value })} /></label>
          <label>Contact phone<input value={settingsForm.phone} onChange={(event) => setSettingsForm({ ...settingsForm, phone: event.target.value })} /></label>
          <label>Store address<input value={settingsForm.address} onChange={(event) => setSettingsForm({ ...settingsForm, address: event.target.value })} /></label>
          <label>Instagram URL<input type="url" value={settingsForm.instagram} onChange={(event) => setSettingsForm({ ...settingsForm, instagram: event.target.value })} /></label>
          <label>Facebook URL<input type="url" value={settingsForm.facebook} onChange={(event) => setSettingsForm({ ...settingsForm, facebook: event.target.value })} /></label>
          <label>Flat delivery charge (₹)<input type="number" min="0" step="0.01" value={settingsForm.flatShipping} onChange={(event) => setSettingsForm({ ...settingsForm, flatShipping: event.target.value })} required /></label>
          <label>Free delivery threshold (₹, optional)<input type="number" min="0" step="0.01" value={settingsForm.freeThreshold} onChange={(event) => setSettingsForm({ ...settingsForm, freeThreshold: event.target.value })} /></label>
          <label>Tax/GST rate (%)<input type="number" min="0" max="100" step="0.01" value={settingsForm.taxPercent} onChange={(event) => setSettingsForm({ ...settingsForm, taxPercent: event.target.value })} required /></label>
          <label>Low-stock alert threshold<input type="number" min="0" max="100000" step="1" value={settingsForm.lowStockThreshold} onChange={(event) => setSettingsForm({ ...settingsForm, lowStockThreshold: event.target.value })} required /></label>
          <label className="consent"><input type="checkbox" checked={settingsForm.codEnabled} onChange={(event) => setSettingsForm({ ...settingsForm, codEnabled: event.target.checked })} /> Accept cash-on-delivery orders</label>
          <h3 className="admin-form-heading">Approved policy-page content</h3>
          <label>Shipping policy<textarea maxLength={10000} value={settingsForm.shippingPolicy} onChange={(event) => setSettingsForm({ ...settingsForm, shippingPolicy: event.target.value })} /></label>
          <label>Returns and refunds policy<textarea maxLength={10000} value={settingsForm.returnsPolicy} onChange={(event) => setSettingsForm({ ...settingsForm, returnsPolicy: event.target.value })} /></label>
          <label>Privacy policy<textarea maxLength={10000} value={settingsForm.privacyPolicy} onChange={(event) => setSettingsForm({ ...settingsForm, privacyPolicy: event.target.value })} /></label>
          <label>Terms of service<textarea maxLength={10000} value={settingsForm.termsPolicy} onChange={(event) => setSettingsForm({ ...settingsForm, termsPolicy: event.target.value })} /></label>
          <button className="button button-dark">Save website and checkout settings</button>
        </form>
      </section>}
      {activeSection === "promotions" && <section className="admin-panel">
        <h2 className="subheading">Homepage banners</h2>
        <p>Upload promotional images, add an optional link, and control visibility and ordering.</p>
        <form className="auth-card settings-form" onSubmit={createBanner}>
          <label>Banner image<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => setBannerFile(event.target.files?.[0] || null)} required /></label>
          <label>Accessible image description<input value={bannerForm.alt} onChange={(event) => setBannerForm({ ...bannerForm, alt: event.target.value })} required minLength={2} maxLength={250} /></label>
          <label>Link URL (optional)<input type="url" value={bannerForm.href} onChange={(event) => setBannerForm({ ...bannerForm, href: event.target.value })} /></label>
          <label>Display order<input type="number" min="0" max="1000" value={bannerForm.position} onChange={(event) => setBannerForm({ ...bannerForm, position: event.target.value })} /></label>
          <button className="button button-dark">Add banner</button>
        </form>
        {banners.length === 0 && <p className="empty-state">No promotional banners have been added. The bakery’s default banner remains on the homepage.</p>}
        <div className="admin-banner-list">{banners.map((banner) => <article className="admin-banner-row" key={banner.id}>
          <img src={banner.imageUrl} alt={banner.alt} />
          <div><strong>{banner.alt}</strong><p>{banner.href || "No destination link"} · Order {banner.position}</p></div>
          <label className="consent"><input type="checkbox" checked={banner.active} onChange={(event) => updateBanner(banner, { active: event.target.checked })} /> Active</label>
          <button className="button button-secondary" onClick={() => deleteBanner(banner)}>Remove</button>
        </article>)}</div>
      </section>}
      {activeSection === "promotions" && <section>
        <h2 className="subheading">Coupons and discounts</h2>
        <form className="auth-card settings-form" onSubmit={createCoupon}>
          <label>Coupon code<input value={couponForm.code} onChange={(event) => setCouponForm({ ...couponForm, code: event.target.value.toUpperCase() })} required maxLength={40} /></label>
          <label>Discount type<select value={couponForm.discountType} onChange={(event) => setCouponForm({ ...couponForm, discountType: event.target.value })}><option value="percent">Percentage</option><option value="fixed">Fixed amount</option></select></label>
          <label>{couponForm.discountType === "percent" ? "Discount (%)" : "Discount (₹)"}<input type="number" min="1" step={couponForm.discountType === "percent" ? "1" : "0.01"} value={couponForm.discountValue} onChange={(event) => setCouponForm({ ...couponForm, discountValue: event.target.value })} required /></label>
          <label>Minimum spend (₹)<input type="number" min="0" step="0.01" value={couponForm.minimumSpend} onChange={(event) => setCouponForm({ ...couponForm, minimumSpend: event.target.value })} /></label>
          <label>Maximum discount (₹, optional)<input type="number" min="0.01" step="0.01" value={couponForm.maxDiscount} onChange={(event) => setCouponForm({ ...couponForm, maxDiscount: event.target.value })} /></label>
          <label>Maximum redemptions (optional)<input type="number" min="1" step="1" value={couponForm.maxRedemptions} onChange={(event) => setCouponForm({ ...couponForm, maxRedemptions: event.target.value })} /></label>
          <label>Expires on (optional)<input type="date" value={couponForm.expires || ""} onChange={(event) => setCouponForm({ ...couponForm, expires: event.target.value })} /></label>
          <button className="button button-dark">Create coupon</button>
        </form>
        {coupons.map((coupon) => <article className="order-row" key={coupon.id}><div><strong>{coupon.code} · {coupon.discountType === "percent" ? `${coupon.discountValue}% off` : formatPrice(coupon.discountValue)}</strong><p>{coupon.redemptionCount} used · {coupon.active ? "Active" : "Inactive"}</p></div><div className="inline-actions"><button className="button button-secondary" onClick={() => toggleCoupon(coupon)}>{coupon.active ? "Deactivate" : "Activate"}</button>
          <CouponEditor coupon={coupon} onSaved={(changes) => setCoupons((current) => current.map((c) => c.id === coupon.id ? { ...c, ...changes } : c))}
            onDeleted={() => setCoupons((current) => current.filter((c) => c.id !== coupon.id))} /></div></article>)}
      </section>}
      {activeSection === "promotions" && <><AdminGiftCards /><PromotionManager /></>}
      {activeSection === "settings" && user.role === "super_admin" && (
        <section>
          <h2 className="subheading">Manage admin accounts</h2>
          <form className="auth-card admin-user-form" onSubmit={createAdmin}>
            <h3>Create admin account</h3>
            <label>Name<input value={adminForm.name} onChange={(event) => setAdminForm({ ...adminForm, name: event.target.value })} required minLength={2} /></label>
            <label>Email<input type="email" value={adminForm.email} onChange={(event) => setAdminForm({ ...adminForm, email: event.target.value })} required /></label>
            <label>Temporary password<input type="password" value={adminForm.password} onChange={(event) => setAdminForm({ ...adminForm, password: event.target.value })} required minLength={12} autoComplete="new-password" /></label>
            <label>Confirm password<input type="password" value={adminForm.confirmPassword} onChange={(event) => setAdminForm({ ...adminForm, confirmPassword: event.target.value })} required minLength={12} autoComplete="new-password" /></label>
            <button className="button button-dark full-width">Create admin</button>
          </form>
          {admins.map((admin) => (
            <article className="order-row" key={admin.id}>
              <div><strong>{admin.name} {admin.role === "super_admin" ? "· Owner" : ""}</strong><p>{admin.email} · {admin.active ? "Active" : "Disabled"}</p></div>
              {admin.role !== "super_admin" && <button className="button button-secondary" onClick={() => setAdminActive(admin, !admin.active)}>{admin.active ? "Disable" : "Enable"}</button>}
            </article>
          ))}
        </section>
      )}
      {activeSection === "products" && <p><Link className="button button-dark" to="/admin/products/new">Add a product <span>→</span></Link></p>}
      {activeSection === "products" && <section className="admin-panel">
        <h2 className="subheading">Categories and subcategories</h2>
        <form className="inline-form" onSubmit={createCategory}>
          <label>New category<input value={categoryForm} onChange={(event) => setCategoryForm(event.target.value)} required minLength={2} maxLength={80} /></label>
          <button className="button button-dark">Add category</button>
        </form>
        {categories.map((category) => <details className="admin-category" key={category.id}>
          <summary>{category.name} · {category.productCount} products · {category.subcategories.length} subcategories</summary>
          <form className="inline-form" onSubmit={(event) => renameCategory(event, category)}>
            <label>Rename category<input name="name" defaultValue={category.name} required minLength={2} maxLength={80} /></label>
            <button className="button button-secondary">Save category</button>
            <button type="button" className="button button-secondary" disabled={category.productCount > 0} onClick={() => removeCategory(category)}>Delete category</button>
          </form>
          {category.subcategories.map((subcategory) => <form className="inline-form" key={subcategory.id} onSubmit={(event) => renameSubcategory(event, subcategory)}>
            <label>Subcategory · {subcategory.productCount} products<input name="name" defaultValue={subcategory.name} required minLength={2} maxLength={80} /></label>
            <button className="button button-secondary">Save</button>
            <button type="button" className="button button-secondary" disabled={subcategory.productCount > 0} onClick={() => removeSubcategory(subcategory)}>Delete</button>
          </form>)}
          <form className="inline-form" onSubmit={(event) => createSubcategory(event, category)}>
            <label>Add subcategory<input value={subcategoryForm[category.id] || ""} onChange={(event) => setSubcategoryForm((current) => ({ ...current, [category.id]: event.target.value }))} required minLength={2} maxLength={80} /></label>
            <button className="button button-dark">Add subcategory</button>
          </form>
          {category.productCount > 0 && <small>Reassign or archive products before deleting this category.</small>}
        </details>)}
      </section>}
      {activeSection === "product-new" && <div className="admin-layout admin-product-create">
        <form className="auth-card" onSubmit={submit}>
          <h2>Add a product</h2>
          {productError && <p className="error" role="alert">{productError}</p>}
          {[["name", "Product name"], ["slug", "URL slug"], ["category", "Category"], ["subcategory", "Subcategory"], ["brand", "Brand"], ["price", "Selling price (₹)"], ["compareAtPrice", "Compare-at price (₹, optional)"], ["stock", "Stock quantity"], ["ingredients", "Ingredients"], ["allergens", "Allergens"], ["servingSize", "Serving size"], ["shelfLife", "Shelf life"], ["storageInstructions", "Storage"], ["occasionTags", "Occasion tags (comma separated)"], ["prepLeadHours", "Prep lead hours"]].map(([key, label]) => (
            <label key={key}>
              {label}
              <input
                required={!["subcategory", "brand", "compareAtPrice", "ingredients", "allergens", "servingSize", "shelfLife", "storageInstructions", "occasionTags", "prepLeadHours"].includes(key)}
                type={["price", "compareAtPrice", "stock", "prepLeadHours"].includes(key) ? "number" : "text"}
                min={["price", "compareAtPrice", "stock", "prepLeadHours"].includes(key) ? "0" : undefined}
                step={["price", "compareAtPrice"].includes(key) ? "0.01" : "1"}
                value={form[key]}
                onChange={(event) => updateProductField(key, event.target.value)}
              />
              {key === "slug" && <small>Generated from the product name. You can edit it.</small>}
            </label>
          ))}
          <label>Description<textarea required minLength={5} value={form.description} onChange={(event) => updateProductField("description", event.target.value)} /></label>
          <label className="consent"><input type="checkbox" checked={Boolean(form.isBundle)} onChange={(event) => updateProductField("isBundle", event.target.checked)} /> This is a bakery bundle</label>
          <label>Product images (JPEG, PNG, WebP or AVIF)<input type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => setImageFiles(Array.from(event.target.files || []).slice(0, 12))} /></label>
          <button type="submit" className="button button-dark full-width" disabled={savingProduct}>{savingProduct ? "Saving product…" : "Save product"}</button>
        </form>
      </div>}
      {activeSection === "products" && <BrandManager />}
      {activeSection === "products" && <section>
          <h2 id="admin-products" className="subheading">Products ({filteredProducts.length} of {products.length})</h2>
          <div className="admin-filter-bar">
            <label>Search products<input type="search" value={productQuery} onChange={(e) => setProductQuery(e.target.value)} placeholder="Name, brand or category" /></label>
            <label>Publication<select value={productStatus} onChange={(e) => setProductStatusFilter(e.target.value)}>
              <option value="all">All statuses</option>{["published", "draft", "archived"].map((v) => <option key={v} value={v}>{v}</option>)}
            </select></label>
            <label>Stock<select value={stockFilter} onChange={(e) => setStockFilter(e.target.value)}>
              <option value="all">All stock</option><option value="low">Low stock</option><option value="out">Out of stock</option>
            </select></label>
            <label>Sort<select value={productSort} onChange={(e) => setProductSort(e.target.value)}>
              <option value="name">Name</option><option value="stock">Stock ascending</option><option value="price">Price ascending</option>
            </select></label>
            <button type="button" className="text-link" onClick={resetProductFilters}>Clear filters</button>
          </div>
          {!filteredProducts.length && <p className="empty-state">No products match these filters.</p>}
          {filteredProducts.map((product) => (
            <article id={`product-${product._id}`} className="admin-product" key={product._id}>
              <div className="order-row">
                <div><strong>{product.name}</strong><p>{product.publicationStatus} · {product.stockQuantity} in stock · {product.category}{product.subcategory ? ` / ${product.subcategory}` : ""}</p></div>
                <strong>{formatPrice(product.priceMinor)}</strong>
                <div className="inline-actions">
                  <button className="button button-secondary" onClick={() => editingProduct?._id === product._id ? setEditingProduct(null) : beginEditProduct(product)}>{editingProduct?._id === product._id ? "Close editor" : "Edit"}</button>
                  {product.publicationStatus === "published"
                    ? <button className="button button-secondary" onClick={() => setProductStatus(product, "draft")}>Deactivate</button>
                    : <button className="button button-secondary" onClick={() => setProductStatus(product, "published")}>Activate</button>}
                  {product.publicationStatus !== "archived" && <button className="text-link" onClick={() => setProductStatus(product, "archived")}>Archive</button>}
                </div>
              </div>
              <form className="inline-form" onSubmit={(event) => addVariant(event, product._id)}>
                <label>Option<input aria-label={`Option label for ${product.name}`} placeholder="½ kg chocolate" required value={variantDraft.label} onChange={(event) => setVariantDraft({ ...variantDraft, label: event.target.value })} /></label>
                <label>Size<input value={variantDraft.size} onChange={(event) => setVariantDraft({ ...variantDraft, size: event.target.value })} /></label>
                <label>Color<input value={variantDraft.color} onChange={(event) => setVariantDraft({ ...variantDraft, color: event.target.value })} /></label>
                <label>Price ₹<input aria-label={`Option price for ${product.name}`} type="number" min="0" step="0.01" required value={variantDraft.price} onChange={(event) => setVariantDraft({ ...variantDraft, price: event.target.value })} /></label>
                <label>Stock<input aria-label={`Option stock for ${product.name}`} type="number" min="0" required value={variantDraft.stock} onChange={(event) => setVariantDraft({ ...variantDraft, stock: event.target.value })} /></label>
                <button className="button button-secondary">Add option</button>
              </form>
              {(product.variants || []).map((variant) => <VariantEditor key={variant.id} variant={variant} onSaved={refreshProducts} />)}
              <details className="admin-product-details">
                <summary>Full product details</summary>
                <dl className="admin-product-detail-grid">
                  <div><dt>Product name</dt><dd>{product.name}</dd></div>
                  <div><dt>URL slug</dt><dd>{product.slug}</dd></div>
                  <div><dt>Brand</dt><dd>{product.brand || "Not set"}</dd></div>
                  <div><dt>Category</dt><dd>{product.category}{product.subcategory ? ` / ${product.subcategory}` : ""}</dd></div>
                  <div><dt>Selling price</dt><dd>{formatPrice(product.priceMinor)}</dd></div>
                  <div><dt>Compare-at price</dt><dd>{product.compareAtPriceMinor ? formatPrice(product.compareAtPriceMinor) : "Not set"}</dd></div>
                  <div><dt>Stock</dt><dd>{product.stockQuantity} units · {product.publicationStatus}</dd></div>
                  <div><dt>Customer rating</dt><dd>{product.ratingCount ? `${product.ratingAverage} / 5 (${product.ratingCount} reviews)` : "No reviews yet"}</dd></div>
                  <div className="admin-product-description"><dt>Description</dt><dd>{product.description}</dd></div>
                  <div className="admin-product-gallery">
                    <dt>Product images</dt>
                    {product.images.length
                      ? <div className="admin-product-image-list">{product.images.map((image, index) => <figure key={`${image.url}-${index}`}><img src={image.url} alt={image.alt || product.name} /><figcaption>{image.alt || product.name}</figcaption></figure>)}</div>
                      : <dd>No product images.</dd>}
                  </div>
                  <div><dt>Created</dt><dd>{new Date(product.createdAt).toLocaleString("en-IN")}</dd></div>
                  <div><dt>Last updated</dt><dd>{new Date(product.updatedAt).toLocaleString("en-IN")}</dd></div>
                </dl>
              </details>
              {editingProduct?._id === product._id && <form className="auth-card product-edit-form" onSubmit={saveProductEdits}>
                {productError && <p className="error" role="alert">{productError}</p>}
                {[
                  ["name", "Product name"], ["slug", "URL slug"], ["category", "Category"], ["subcategory", "Subcategory"],
                  ["brand", "Brand"], ["price", "Selling price (₹)"], ["compareAtPrice", "Compare-at price (₹, optional)"], ["stock", "Stock quantity"],
                  ["ingredients", "Ingredients"], ["allergens", "Allergens"], ["servingSize", "Serving size"], ["shelfLife", "Shelf life"],
                  ["storageInstructions", "Storage"], ["occasionTags", "Occasion tags (comma separated)"], ["prepLeadHours", "Prep lead hours"],
                ].map(([key, label]) => <label key={key}>{label}<input
                  type={["price", "compareAtPrice", "stock", "prepLeadHours"].includes(key) ? "number" : "text"}
                  min={["price", "compareAtPrice", "stock", "prepLeadHours"].includes(key) ? "0" : undefined}
                  step={["price", "compareAtPrice"].includes(key) ? "0.01" : "1"}
                  required={!["subcategory", "brand", "compareAtPrice", "ingredients", "allergens", "servingSize", "shelfLife", "storageInstructions", "occasionTags", "prepLeadHours"].includes(key)}
                  value={editingProduct[key]}
                  onChange={(event) => setEditingProduct({ ...editingProduct, [key]: event.target.value })}
                /></label>)}
                <label>Description<textarea value={editingProduct.description} onChange={(event) => setEditingProduct({ ...editingProduct, description: event.target.value })} required minLength={5} /></label>
                <label className="consent"><input type="checkbox" checked={Boolean(editingProduct.isBundle)} onChange={(event) => setEditingProduct({ ...editingProduct, isBundle: event.target.checked })} /> Bakery bundle</label>
                <label>Publication status<select value={editingProduct.publicationStatus} onChange={(event) => setEditingProduct({ ...editingProduct, publicationStatus: event.target.value })}><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select></label>
                <div className="edit-image-list">{editingProduct.images.map((image, index) => <div key={`${image.url}-${index}`}><img src={image.url} alt={image.alt || ""} /><button type="button" className="text-link" onClick={() => setEditingProduct({ ...editingProduct, images: editingProduct.images.filter((_, imageIndex) => imageIndex !== index) })}>Remove image</button></div>)}</div>
                <label>Add product images<input type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => setEditImageFiles(Array.from(event.target.files || []).slice(0, Math.max(0, 12 - editingProduct.images.length)))} /></label>
                <button type="submit" className="button button-dark" disabled={savingProduct}>{savingProduct ? "Saving product…" : "Save product"}</button>
              </form>}
            </article>
          ))}
        </section>}
      {activeSection === "orders" && <section>
      <h2 id="admin-orders" className="subheading">Orders ({filteredOrders.length} of {orders.length})</h2>
      <div className="admin-filter-bar">
        <label>Search orders<input type="search" value={orderQuery} onChange={(e) => setOrderQuery(e.target.value)} placeholder="Order number or customer" /></label>
        <label>Order status<select value={orderStatus} onChange={(e) => setOrderStatus(e.target.value)}>
          <option value="all">All statuses</option>{["pending_payment", "paid", "processing", "shipped", "delivered", "cancelled", "refunded"].map((v) => <option key={v} value={v}>{v.replaceAll("_", " ")}</option>)}
        </select></label>
        <label>Payment status<select value={paymentFilter} onChange={(e) => setPaymentFilter(e.target.value)}>
          <option value="all">All payments</option>{["pending", "paid", "refunded"].map((v) => <option key={v} value={v}>{v}</option>)}
        </select></label>
        <button type="button" className="text-link" onClick={resetOrderFilters}>Clear filters</button>
      </div>
      {!filteredOrders.length && <p className="empty-state">No orders match these filters.</p>}
      {filteredOrders.map((order) => {
        const next = nextOrderStatuses[order.status] || [];
        const options = [order.status, ...next];
        const canAcknowledge = isOrderAcknowledgable(order);
        return (
          <article id={`order-${order._id}`} className="admin-order" key={order._id}>
            <div className="order-row">
              <div><strong>{order.orderNumber}</strong><p>{order.user?.name} · {order.user?.email} · {formatPrice(order.totalMinor)} · {order.paymentMethod === "cod" ? "Cash on delivery" : "Razorpay"} · {order.paymentStatus} · {order.adminAcknowledgedAt ? "Acknowledged" : canAcknowledge ? "Awaiting acknowledgement" : "Awaiting payment"}</p></div>
              {!order.adminAcknowledgedAt && canAcknowledge && <button className="button button-secondary" disabled={acknowledgingOrderIds.includes(order._id)} onClick={() => acknowledgeOrder(order._id)}>{acknowledgingOrderIds.includes(order._id) ? "Acknowledging…" : "Acknowledge order"}</button>}
              {order.paymentMethod === "cod" && order.paymentStatus === "pending" && order.status === "delivered" && <button className="button button-secondary" onClick={() => markCodPaid(order._id)}>Mark COD collected</button>}
              <select aria-label={`Update status for ${order.orderNumber}`} value={order.status} disabled={!next.length || (order.paymentMethod === "cod" && !order.adminAcknowledgedAt)} onChange={(event) => changeOrderStatus(order._id, event.target.value)}>
                {options.map((status) => <option key={status} value={status}>{status.replaceAll("_", " ")}</option>)}
              </select>
            </div>
            <details className="admin-order-details">
              <summary>Customer and order details</summary>
              <p>Order acknowledgement: {order.adminAcknowledgedAt ? `Acknowledged ${new Date(order.adminAcknowledgedAt).toLocaleString("en-IN")}` : canAcknowledge ? "Not acknowledged yet" : "Awaiting payment"}</p>
              <p>Placed {new Date(order.createdAt).toLocaleString("en-IN")} · Last updated {new Date(order.updatedAt).toLocaleString("en-IN")}</p>
              <p>{order.user?.phone || "No phone on file"} · {order.shippingAddress.fullName}, {order.shippingAddress.phone}</p>
              <p>{order.shippingAddress.addressLine1}{order.shippingAddress.addressLine2 ? `, ${order.shippingAddress.addressLine2}` : ""}, {order.shippingAddress.city}, {order.shippingAddress.state} {order.shippingAddress.postalCode}, {order.shippingAddress.country || "India"}</p>
              <p>Payment method: {order.paymentMethod === "cod" ? "Cash on delivery" : "Legacy online payment"} · Payment status: {order.paymentStatus}</p>
              {order.codCollectedAt && <p>Cash collected {new Date(order.codCollectedAt).toLocaleString("en-IN")}</p>}
              <DeliveryOperations order={order} onUpdate={(updated) => setOrders((current) => current.map((item) => item.id === updated.id ? { ...item, ...updated } : item))} />
              {(order.deliveryDate || order.deliverySlotLabel) && <p>Delivery: {order.deliveryDate} {order.deliverySlotLabel}</p>}
              <form className="inline-form" onSubmit={(event) => { event.preventDefault(); saveTracking(order); }}>
                <label>Courier<input aria-label={`Courier for ${order.orderNumber}`} value={trackingDraft[order._id]?.courierName ?? order.courierName ?? ""} onChange={(event) => setTrackingDraft((current) => ({ ...current, [order._id]: { ...order, ...current[order._id], courierName: event.target.value } }))} /></label>
                <label>Tracking number<input aria-label={`Tracking number for ${order.orderNumber}`} value={trackingDraft[order._id]?.trackingNumber ?? order.trackingNumber ?? ""} onChange={(event) => setTrackingDraft((current) => ({ ...current, [order._id]: { ...current[order._id], trackingNumber: event.target.value } }))} /></label>
                <label>Tracking URL<input aria-label={`Tracking URL for ${order.orderNumber}`} value={trackingDraft[order._id]?.trackingUrl ?? order.trackingUrl ?? ""} onChange={(event) => setTrackingDraft((current) => ({ ...current, [order._id]: { ...current[order._id], trackingUrl: event.target.value } }))} /></label>
                <button className="button button-secondary">Save tracking</button>
              </form>
              {order.paymentOrderId && <p>Payment order ID: {order.paymentOrderId}</p>}
              {order.paymentId && <p>Payment ID: {order.paymentId}</p>}
              <div className="admin-order-items">{order.items.map((item) => <article className="admin-order-item" key={item._id}>
                <img src={item.image || "/store/hero.svg"} alt="" />
                <div><strong>{item.name}</strong><p>{item.quantity} × {formatPrice(item.unitPriceMinor)}</p></div>
                <strong>{formatPrice(item.unitPriceMinor * item.quantity)}</strong>
              </article>)}</div>
              <dl className="admin-order-totals">
                <div><dt>Subtotal</dt><dd>{formatPrice(order.subtotalMinor)}</dd></div>
                {order.discountMinor > 0 && <div><dt>Discount{order.couponCode ? ` · ${order.couponCode}` : ""}</dt><dd>−{formatPrice(order.discountMinor)}</dd></div>}
                <div><dt>Delivery</dt><dd>{formatPrice(order.shippingMinor)}</dd></div>
                <div><dt>Tax</dt><dd>{formatPrice(order.taxMinor)}</dd></div>
                <div><dt>Total</dt><dd><strong>{formatPrice(order.totalMinor)}</strong></dd></div>
              </dl>
            </details>
          </article>
        );
      })}
      </section>}
      {activeSection === "customers" && <section>
        <h2 className="subheading">Customers ({customers.length})</h2>
        {customers.length === 0 && <p>No customer accounts yet.</p>}
        <label>Search customers<input type="search" placeholder="Name, email or phone" value={customerSearch} onChange={(event) => setCustomerSearch(event.target.value)} /></label>
        {customers.filter((customer) => [customer.name, customer.email, customer.phone].some((value) => String(value || "").toLowerCase().includes(customerSearch.trim().toLowerCase()))).map((customer) => <article className="order-row" key={customer.id}>
          <div><strong>{customer.name} · {customer.email}</strong><p>{customer.phone || "No phone"} · {customer.emailVerified ? "Email verified" : "Unverified"} · {customer.orderCount} orders · {formatPrice(customer.spendMinor)}</p></div>
          <div className="inline-actions">
            <button className="button button-secondary" onClick={() => viewCustomer(customer)}>Order history</button>
            <button className="button button-secondary" onClick={() => toggleCustomer(customer, !customer.active)}>{customer.active ? "Block account" : "Unblock account"}</button>
          </div>
        </article>)}
        {selectedCustomer && <article className="customer-detail-panel">
          <div className="section-heading"><h3>{selectedCustomer.name} · Account details</h3><button className="text-link" onClick={() => setSelectedCustomer(null)}>Close</button></div>
          <p>{selectedCustomer.email} · {selectedCustomer.phone || "No phone"} · {selectedCustomer.active ? "Active" : "Blocked"}</p>
          <CustomerEditor key={selectedCustomer.id} customer={selectedCustomer} onSaved={(updated) => {
            setSelectedCustomer((current) => ({ ...current, ...updated }));
            setCustomers((current) => current.map((c) => c.id === updated.id ? { ...c, ...updated } : c));
          }} />
          <h4>Saved addresses</h4>
          {selectedCustomer.addresses.map((address) => <p key={address.id}>{address.label}: {address.fullName}, {address.addressLine1}, {address.city}, {address.state} {address.postalCode}</p>)}
          <h4>Order history</h4>
          {selectedCustomer.orders.length ? selectedCustomer.orders.map((order) => <p key={order._id}>{order.orderNumber} · {new Date(order.createdAt).toLocaleDateString("en-IN")} · {order.status.replaceAll("_", " ")} · {formatPrice(order.totalMinor)}</p>) : <p>No orders yet.</p>}
        </article>}
      </section>}
      {activeSection === "support" && <section>
        <h2 className="subheading">Review moderation</h2>
        {reviews.length === 0 && <p>No customer reviews yet.</p>}
        {reviews.map((review) => <article className="order-row request-row" key={review.id}>
          <div><strong>{review.productName} · {"★".repeat(review.rating)} · {review.status}</strong><p>{review.customerName} · {review.customerEmail} · {new Date(review.createdAt).toLocaleDateString("en-IN")}</p>{review.title && <p>{review.title}</p>}<p>{review.body}</p></div>
          <div className="inline-actions">
            {review.status !== "approved" && <button className="button button-secondary" onClick={() => moderateReview(review, "approved")}>Approve</button>}
            {review.status !== "rejected" && <button className="button button-secondary" onClick={() => moderateReview(review, "rejected")}>Reject / hide</button>}
          </div>
        </article>)}
      </section>}
      {activeSection === "support" && <section>
        <h2 className="subheading">Customer requests</h2>
        {customerRequests.length === 0 && <p>No cancellation, return, or refund requests.</p>}
        <p>Record a refund here only after it has actually been processed with the payment provider or in cash.</p>
        {customerRequests.map((request) => <article className="order-row request-row" key={request.id}>
          <div><strong>{request.type} · {request.orderNumber} · {formatPrice(request.totalMinor)}</strong><p>{request.customerName} · {request.customerEmail} · {request.status.replaceAll("_", " ")}</p><p>{request.reason || "No reason provided"}</p></div>
          <div className="inline-actions">
            <select aria-label={`Update ${request.type} request for ${request.orderNumber}`} value={request.status} onChange={(event) => updateCustomerRequest(request, event.target.value)}><option value="submitted">Submitted</option><option value="under_review">Under review</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="resolved">Resolved</option></select>
            {request.status === "approved" && request.paymentStatus === "paid" && <button className="button button-secondary" onClick={() => recordRequestRefund(request)}>Record refund processed</button>}
          </div>
        </article>)}
      </section>}
      {activeSection === "support" && <section>
        <h2 className="subheading">Customer messages</h2>
        {contactMessages.length === 0 && <p>No contact messages yet.</p>}
        {contactMessages.map((message) => <article className="order-row request-row" key={message.id}><div><strong>{message.name} · {message.email}</strong><p>{new Date(message.createdAt).toLocaleString("en-IN")} · {message.status}</p><p>{message.message}</p></div><button className="button button-secondary" disabled={message.status === "closed"} onClick={() => updateContactMessage(message, message.status === "new" ? "read" : "closed")}>{message.status === "new" ? "Mark read" : "Close"}</button></article>)}
      </section>}
      {activeSection === "support" && <SupportChat user={user} admin />}
    </main>
  );
}

export default function App() {
  const [products, setProducts] = useState([]);
  const [merchandising, setMerchandising] = useState({ categories: [], featured: [], bestSellers: [], newArrivals: [], offers: [], banners: [] });
  const [brands, setBrands] = useState([]);
  const [sizes, setSizes] = useState([]);
  const [colors, setColors] = useState([]);
  const [subcategories, setSubcategories] = useState([]);
  const [contactDetails, setContactDetails] = useState({
    email: "",
    phone: "9491010491",
    address: "RTC Bus Stand, Cumbum, Andhra Pradesh - 523333",
    instagram: "https://instagram.com/friendsbakery.shop",
    facebook: "",
  });
  const [policyContent, setPolicyContent] = useState({ shipping: "", returns: "", privacy: "", terms: "" });
  const [paymentOptions, setPaymentOptions] = useState({ codEnabled: false });
  const [suggestions, setSuggestions] = useState([]);
  const [user, setUser] = useState(null);
  const [items, setItems] = useState([]);
  const [orders, setOrders] = useState([]);
  const [wishlist, setWishlist] = useState(() => {
    try { return JSON.parse(localStorage.getItem("friends-bakery-wishlist") || "[]"); } catch { return []; }
  });
  const [savedForLater, setSavedForLater] = useState(() => {
    try {
      const stored = JSON.parse(localStorage.getItem("friends-bakery-saved-cart") || "[]");
      return Array.isArray(stored) ? stored : [];
    } catch { return []; }
  });
  useEffect(() => {
    try { localStorage.setItem("friends-bakery-saved-cart", JSON.stringify(savedForLater)); } catch { /* Browser storage may be unavailable. */ }
  }, [savedForLater]);
  const [browsingChoice, setChoice] = useState(getBrowsingChoice);
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (!notice) return undefined;
    const timeout = setTimeout(() => setNotice(""), 6000);
    return () => clearTimeout(timeout);
  }, [notice]);
  const navigate = useNavigate();
  const location = useLocation();
  useEffect(() => {
    const match = location.pathname.match(/^\/products\/([^/]+)$/);
    if (match && browsingChoice === "on") rememberProduct(decodeURIComponent(match[1]));
  }, [location.pathname, browsingChoice]);
  function updateBrowsingChoice(choice) {
    setBrowsingChoice(choice);
    setChoice(choice);
    setPreferencesOpen(false);
  }
  const cartCount = useMemo(() => items.reduce((sum, item) => sum + item.quantity, 0), [items]);

  const refreshStorefrontData = useCallback(async () => {
    const [storefront, productResult, catalogue, storeSettings] = await Promise.all([
      api("/api/storefront"),
      api("/api/products"),
      api("/api/categories"),
      api("/api/store-settings"),
    ]);
    setMerchandising(storefront);
    setProducts(productResult.products);
    setBrands(catalogue.brands);
    setSizes(catalogue.sizes || []); setColors(catalogue.colors || []);
    setSubcategories(catalogue.subcategories);
    setContactDetails(storeSettings.contact);
    setPaymentOptions(storeSettings.payments);
    setPolicyContent(storeSettings.policies);
  }, []);

  useEffect(() => {
    api("/api/products").then(({ products: found }) => setProducts(found)).catch((error) => setNotice(error.message));
    api("/api/auth/me").then(({ user: current }) => setUser(current)).catch(() => {});
    api("/api/cart").then(({ cart }) => setItems(cart.items)).catch((error) => setNotice(error.message));
    api("/api/storefront").then(setMerchandising).catch((error) => setNotice(error.message));
    api("/api/categories").then(({ brands: found, subcategories: subcategoryList, sizes: foundSizes, colors: foundColors }) => {
      setSizes(foundSizes || []); setColors(foundColors || []);
      setBrands(found);
      setSubcategories(subcategoryList);
    }).catch((error) => setNotice(error.message));
    api("/api/store-settings").then(({ contact, payments, policies }) => {
      setContactDetails(contact);
      setPaymentOptions(payments);
      setPolicyContent(policies);
    }).catch((error) => setNotice(error.message));
  }, []);
  useEffect(() => {
    let active = true;
    if (query.trim().length < 2) return () => { active = false; };
    const timer = setTimeout(() => {
      api(`/api/products/suggestions?q=${encodeURIComponent(query.trim())}`)
        .then(({ suggestions: found }) => { if (active) setSuggestions(found); })
        .catch((error) => { if (active) setNotice(error.message); });
    }, 140);
    return () => { active = false; clearTimeout(timer); };
  }, [query]);
  useEffect(() => { localStorage.setItem("friends-bakery-wishlist", JSON.stringify(wishlist)); }, [wishlist]);
  useEffect(() => { if (user) api("/api/orders/my-orders").then(({ orders: found }) => setOrders(found)).catch((error) => setNotice(error.message)); }, [user]);
  useEffect(() => { if (user) api("/api/wishlist").then(({ products: found }) => setWishlist(found)).catch((error) => setNotice(error.message)); }, [user]);

  function cartLine(productOrItem, options = {}) {
    const product = productOrItem?.product || productOrItem;
    return {
      product,
      variantId: options.variantId ?? productOrItem?.variantId ?? "",
      customization: options.customization ?? productOrItem?.customization ?? "",
    };
  }
  async function addToCart(productOrItem, options = {}) {
    const { product, variantId, customization } = cartLine(productOrItem, options);
    const stockQuantity = options.stockQuantity ?? product.stockQuantity;
    const requested = Math.max(1, Math.min(99, Math.trunc(Number(options.quantity) || 1)));
    const currentQuantity = items.find((item) => item.product._id === product._id && (item.variantId || "") === (variantId || ""))?.quantity || 0;
    if (currentQuantity + requested > Math.min(99, stockQuantity)) {
      setNotice(stockQuantity ? `Only ${Math.max(0, Math.min(99, stockQuantity) - currentQuantity)} more can be added to your basket.` : "This product is currently out of stock.");
      return false;
    }
    try {
      const { cart } = await api("/api/cart/items", {
        method: "POST",
        body: JSON.stringify({ productId: product._id, variantId, quantity: currentQuantity + requested, customization }),
      });
      setItems(cart.items);
      setNotice(`${product.name} added to your basket.`);
      return true;
    } catch (error) { setNotice(error.message); }
    return false;
  }
  async function removeFromCart(productOrItem) {
    const { product, variantId } = cartLine(productOrItem);
    try {
      const { cart } = await api(`/api/cart/items/${product._id}?variantId=${encodeURIComponent(variantId || "")}`, { method: "DELETE" });
      setItems(cart.items);
      return true;
    } catch (error) { setNotice(error.message); return false; }
  }
  async function saveForLater(item) {
    if (!await removeFromCart(item)) return;
    const key = `${item.product._id}:${item.variantId || ""}`;
    const line = { key, productId: item.product._id, name: item.product.name, variantId: item.variantId || "",
      quantity: item.quantity, customization: item.customization || "" };
    setSavedForLater((current) => [...current.filter((entry) => entry.key !== key), line]);
    setNotice("Saved for later on this browser.");
  }
  function removeSaved(key) {
    setSavedForLater((current) => current.filter((entry) => entry.key !== key));
  }
  async function updateCartQuantity(productOrItem, quantity) {
    const { product, variantId, customization } = cartLine(productOrItem);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > Math.min(99, product.stockQuantity)) return;
    try {
      const { cart } = await api("/api/cart/items", {
        method: "POST",
        body: JSON.stringify({ productId: product._id, variantId, quantity, customization }),
      });
      setItems(cart.items);
    } catch (error) { setNotice(error.message); }
  }
  async function toggleWishlist(product) {
    const saved = wishlist.some((item) => item._id === product._id);
    if (user) {
      try {
        await api(`/api/wishlist/${product._id}`, { method: saved ? "DELETE" : "POST" });
      } catch (error) {
        setNotice(error.message);
        return false;
      }
    }
    setWishlist((current) => saved
      ? current.filter((item) => item._id !== product._id)
      : [...current, product]);
    return true;
  }
  async function moveToBasket(product) {
    if (!await addToCart(product)) return;
    if (!await toggleWishlist(product)) {
      setNotice(`${product.name} was added to your basket, but could not be removed from saved treats.`);
      return;
    }
    setNotice(`${product.name} moved to your basket.`);
  }
  async function syncCart() {
    const { cart } = await api("/api/cart");
    setItems(cart.items);
  }
  async function loginUser(currentUser) {
    setUser(currentUser);
    try {
      const { cart } = await api("/api/cart");
      setItems(cart.items);
    } catch (error) { setNotice(error.message); }
  }
  async function logout() {
    try {
      await api("/api/auth/logout", { method: "POST" });
      setUser(null);
      setItems([]);
      navigate("/");
      const { cart } = await api("/api/cart");
      setItems(cart.items);
    } catch (error) { setNotice(error.message); }
  }
  function search(event) { event.preventDefault(); navigate(`/shop${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ""}`); }

  return <><a className="skip-link" href="#main">Skip to content</a><Header user={user} cartCount={cartCount} logout={logout} query={query} setQuery={setQuery} search={search} suggestions={query.trim().length >= 2 ? suggestions : []} />{notice && !(location.pathname === "/account" && !user) && <button className="toast" role="status" onClick={() => setNotice("")}>{notice} ×</button>}<div id="main"><Routes>
    <Route path="/" element={<Home products={products} addToCart={addToCart} toggleWishlist={toggleWishlist} wishlist={wishlist} merchandising={merchandising} contactDetails={contactDetails} browsingChoice={browsingChoice} />} />
    <Route path="/shop" element={<Shop products={products} addToCart={addToCart} query={query} setQuery={setQuery} toggleWishlist={toggleWishlist} wishlist={wishlist} categories={merchandising.categories} subcategories={subcategories} brands={brands} sizes={sizes} colors={colors} setNotice={setNotice} />} />
    <Route path="/products/:slug" element={<ProductDetail products={products} addToCart={addToCart} toggleWishlist={toggleWishlist} wishlist={wishlist} user={user} orders={orders} />} />
    <Route path="/about" element={<About />} />
    <Route path="/faq" element={<Faq />} />
    <Route path="/admin/reports" element={<CommerceReports user={isAdminRole(user?.role) ? user : null} />} />
    <Route path="/compare" element={<ComparePage addToCart={addToCart} />} />
    <Route path="/wishlist" element={<WishlistPage wishlist={wishlist} products={products} addToCart={addToCart} toggleWishlist={toggleWishlist} moveToBasket={moveToBasket} />} />
    <Route path="/cart" element={<CartPage items={items} removeFromCart={removeFromCart} updateCartQuantity={updateCartQuantity} user={user} syncCart={syncCart} setNotice={setNotice} addToCart={addToCart} toggleWishlist={toggleWishlist} wishlist={wishlist} savedForLater={savedForLater} saveForLater={saveForLater} removeSaved={removeSaved} />} />
    <Route path="/order-lookup" element={<OrderLookup />} />
    <Route path="/checkout" element={<Checkout user={user} items={items} onOrder={(order) => { setOrders((current) => [order, ...current]); setItems([]); }} payments={paymentOptions} />} />
    <Route path="/account" element={user ? <Account user={user} orders={orders} message={location.state?.message} /> : <AuthPage onLogin={loginUser} message={notice} />} />
    <Route path="/orders/:orderId" element={<CustomerOrderDetail message={location.state?.message} addToCart={addToCart} user={user} />} />
    <Route path="/forgot-password" element={<CustomerForgotPassword />} />
    <Route path="/reset-password" element={<CustomerResetPassword />} />
    <Route path="/verify-email" element={<VerifyCustomerEmail />} />
    <Route path="/contact" element={<ContactPage contact={contactDetails} user={user} />} />
    <Route path="/shipping" element={<PolicyPage title="Shipping information" content={policyContent.shipping} />} />
    <Route path="/returns" element={<PolicyPage title="Returns and refunds" content={policyContent.returns} />} />
    <Route path="/privacy" element={<PolicyPage title="Privacy information" content={policyContent.privacy} />} />
    <Route path="/terms" element={<PolicyPage title="Terms of service" content={policyContent.terms} />} />
    <Route path="/admin/login" element={<AdminLogin user={user} onLogin={loginUser} />} />
    <Route path="/admin/forgot-password" element={<AdminForgotPassword />} />
    <Route path="/admin/reset-password" element={<AdminResetPassword />} />
    <Route path="/admin/change-password" element={<AdminChangePassword user={user} />} />
    <Route path="/admin/*" element={<Admin user={user} onCatalogChanged={refreshStorefrontData} />} />
    <Route path="*" element={<main className="wrap section"><h1 className="page-title">Page not found</h1><Link to="/">Back home</Link></main>} />
  </Routes></div><footer className="site-footer"><Link className="wordmark" to="/">FRIEND’S BAKERY<span>SNACKS · BISCUITS · CHOCOLATES & MORE</span></Link><p>Freshly baked happiness, every day.</p><p className="footer-address">{contactDetails.address}</p><nav className="footer-links" aria-label="Store information"><Link to="/contact">Contact</Link><Link to="/shipping">Shipping</Link><Link to="/returns">Returns</Link><Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link>{contactDetails.email && <a href={`mailto:${contactDetails.email}`}>{contactDetails.email}</a>}{contactDetails.phone && <a href={`tel:${contactDetails.phone}`}>{contactDetails.phone}</a>}{contactDetails.instagram && <a href={contactDetails.instagram} target="_blank" rel="noreferrer">Instagram</a>}{contactDetails.facebook && <a href={contactDetails.facebook} target="_blank" rel="noreferrer">Facebook</a>}<Link to="/admin">Store administration</Link></nav><small>© {new Date().getFullYear()} Friend’s Bakery</small></footer><BrowsingPreferences choice={browsingChoice} onChoice={updateBrowsingChoice} open={preferencesOpen} onOpen={() => setPreferencesOpen(true)} onClose={() => setPreferencesOpen(false)} /></>;
}
