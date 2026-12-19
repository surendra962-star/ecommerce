import { Breadcrumbs } from "@/components/store/page-shell";
import { getOpaqueWishlistId } from "@/modules/wishlist/opaque-wishlist";
import { getWishlistProducts } from "@/modules/wishlist/wishlist-store";
import { CatalogueCard } from "@/modules/catalog/catalogue-card";

export default async function WishlistPage() {
  const wishlistId = await getOpaqueWishlistId();
  const products = getWishlistProducts(wishlistId);

  return (
    <main id="main-content" className="mx-auto min-h-[70vh] max-w-[1440px] px-5 py-10 sm:px-8 lg:px-12 lg:py-16">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Account", href: "/account" }, { label: "Saved goods" }]} />
      <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--rust)]">Saved goods</p>
      <h1 className="font-serif text-6xl tracking-[-0.045em] sm:text-7xl">Your wishlist</h1>
      {products.length > 0 ? (
        <div className="mt-10 grid gap-x-5 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => <CatalogueCard key={product.id} product={product} />)}
        </div>
      ) : (
        <div className="mt-12 border-t border-[var(--line)] py-12">
          <p className="font-serif text-4xl">Nothing saved yet</p>
          <p className="mt-4 max-w-md text-sm leading-7 text-[var(--muted)]">
            Use the heart control on a product or collection result to keep it here.
          </p>
        </div>
      )}
    </main>
  );
}
