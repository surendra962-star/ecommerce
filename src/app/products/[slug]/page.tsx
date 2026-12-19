import Image from "next/image";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/store/page-shell";
import { getProductBySlug, getPublishedProducts } from "@/modules/catalog/data";
import { CatalogueCard } from "@/modules/catalog/catalogue-card";
import { ProductVariantPicker } from "@/modules/catalog/product-variant-picker";
import { createProductStructuredData, getCanonicalBaseUrl } from "@/modules/content/seo";
import { WishlistButton } from "@/components/store/wishlist-button";

export function generateStaticParams() {
  return getPublishedProducts().map((product) => ({ slug: product.slug }));
}

export async function generateMetadata({ params }: PageProps<"/products/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const product = getProductBySlug(slug);
  if (!product) return {};
  return {
    title: product.seoTitle,
    description: product.seoDescription,
    alternates: {
      canonical: `${getCanonicalBaseUrl()}/products/${product.slug}`,
    },
    openGraph: {
      title: product.seoTitle,
      description: product.seoDescription,
      images: product.images.map((image) => ({
        url: `${getCanonicalBaseUrl()}${image.src}`,
        alt: image.alt,
      })),
    },
  };
}

export default async function ProductPage({ params }: PageProps<"/products/[slug]">) {
  const { slug } = await params;
  const product = getProductBySlug(slug);
  if (!product) notFound();

  const related = getPublishedProducts().filter((item) => item.id !== product.id).slice(0, 2);

  return (
    <main id="main-content" className="mx-auto max-w-[1440px] px-5 py-10 sm:px-8 lg:px-12 lg:py-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(createProductStructuredData(product)).replace(/</g, "\\u003c"),
        }}
      />
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Shop", href: "/shop" }, { label: product.name }]} />
      <div className="grid gap-10 lg:grid-cols-[1.18fr_0.82fr] lg:gap-16">
        <div className="relative aspect-[4/5] overflow-hidden bg-[var(--paper-deep)] lg:aspect-[5/6]">
          <Image src={product.images[0].src} alt={product.images[0].alt} fill priority sizes="(max-width: 1024px) 100vw, 58vw" className="object-cover" />
          <span className="absolute left-4 top-4 bg-[var(--paper)] px-2 py-1 text-[9px] font-bold uppercase tracking-[0.14em]">Demo product</span>
        </div>
        <div className="lg:py-5">
          <p className="mb-4 text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--rust)]">Common Goods · Demo</p>
          <h1 className="font-serif text-5xl leading-[0.95] tracking-[-0.045em] sm:text-6xl">{product.name}</h1>
          <p className="mt-7 text-[15px] leading-8 text-[var(--muted)]">{product.description}</p>
          <div className="mt-8 border-t border-[var(--line)] pt-7">
            <ProductVariantPicker variants={product.variants} />
            <div className="mt-3">
              <WishlistButton productSlug={product.slug} />
            </div>
          </div>
          <dl className="mt-8 border-t border-[var(--line)]">
            {Object.entries(product.specifications).map(([label, value]) => (
              <div key={label} className="grid grid-cols-[0.7fr_1fr] gap-4 border-b border-[var(--line)] py-4 text-sm">
                <dt className="text-[var(--muted)]">{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      {related.length > 0 && (
        <section className="mt-20 border-t border-[var(--line)] pt-12">
          <p className="mb-6 text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--rust)]">More to consider</p>
          <h2 className="mb-8 font-serif text-4xl tracking-[-0.035em]">Related goods</h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((item) => <CatalogueCard key={item.id} product={item} />)}
          </div>
        </section>
      )}
    </main>
  );
}
