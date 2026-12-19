import { Breadcrumbs } from "@/components/store/page-shell";
import { CatalogueCard } from "@/modules/catalog/catalogue-card";
import { getPublishedProducts } from "@/modules/catalog/data";

export default function ShopPage() {
  const products = getPublishedProducts();

  return (
    <main id="main-content" className="mx-auto min-h-[70vh] max-w-[1440px] px-5 py-10 sm:px-8 lg:px-12 lg:py-16">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Shop" }]} />
      <p className="mb-4 text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--rust)]">The collection</p>
      <h1 className="font-serif text-6xl tracking-[-0.045em] sm:text-7xl">All goods</h1>
      <p className="mt-5 max-w-xl text-sm leading-7 text-[var(--muted)]">
        These are clearly labelled demonstration products. Live inventory and purchasing will be connected in a later phase.
      </p>
      <div className="mt-10 grid gap-x-5 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
        {products.map((product) => <CatalogueCard key={product.id} product={product} />)}
      </div>
    </main>
  );
}
