import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/store/page-shell";
import { CatalogueCard } from "@/modules/catalog/catalogue-card";
import { getCollectionBySlug, getProductsByCollection } from "@/modules/catalog/data";
import type { Metadata } from "next";

export async function generateMetadata({ params }: PageProps<"/collections/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const collection = getCollectionBySlug(slug);
  if (!collection) return {};
  return {
    title: `${collection.name} Collection`,
    description: collection.description,
  };
}

export default async function CollectionPage({ params }: PageProps<"/collections/[slug]">) {
  const { slug } = await params;
  const collection = getCollectionBySlug(slug);
  if (!collection) notFound();
  const products = getProductsByCollection(slug);

  return (
    <main id="main-content" className="mx-auto min-h-[70vh] max-w-[1440px] px-5 py-10 sm:px-8 lg:px-12 lg:py-16">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Collections", href: "/collections" }, { label: collection.name }]} />
      <p className="mb-4 text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--rust)]">Collection</p>
      <h1 className="font-serif text-6xl tracking-[-0.045em] sm:text-7xl">{collection.name}</h1>
      <p className="mt-5 max-w-xl text-sm leading-7 text-[var(--muted)]">{collection.description}</p>
      {products.length > 0 ? (
        <div className="mt-10 grid gap-x-5 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => <CatalogueCard key={product.id} product={product} />)}
        </div>
      ) : (
        <p className="mt-12 border-t border-[var(--line)] py-12 text-sm text-[var(--muted)]">No published demonstration products in this collection.</p>
      )}
    </main>
  );
}
