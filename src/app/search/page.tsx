import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Breadcrumbs } from "@/components/store/page-shell";
import { CatalogueFilters } from "@/components/store/catalogue-filters";
import { CatalogueCard } from "@/modules/catalog/catalogue-card";
import { getActiveFilterCount, parseCatalogueSearchParams, searchCatalogue } from "@/modules/catalog/search";

export const metadata: Metadata = {
  title: "Search",
  description: "Search and filter the Common Goods demonstration catalogue.",
};

type SearchParams = Record<string, string | string[] | undefined>;

function buildPageHref(params: SearchParams, page: number): string {
  const url = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (Array.isArray(value)) {
      value.forEach((item) => url.append(key, item));
    } else if (typeof value === "string") {
      url.set(key, value);
    }
  });
  url.set("page", String(page));
  return `/search?${url.toString()}`;
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const rawParams = await searchParams;
  const params = parseCatalogueSearchParams(rawParams);
  const result = searchCatalogue(params);
  const currentPage = Math.min(params.page, result.pageCount);
  const activeFilterCount = getActiveFilterCount(params);

  return (
    <main id="main-content" className="mx-auto max-w-[1440px] px-5 py-10 sm:px-8 lg:px-12 lg:py-16">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Search" }]} />
      <form action="/search" method="get" className="mb-10 flex border-b border-[var(--foreground)]">
        <label htmlFor="catalogue-query" className="sr-only">Search catalogue</label>
        <input
          id="catalogue-query"
          name="q"
          type="search"
          defaultValue={params.q}
          placeholder="Search the collection"
          className="h-16 min-w-0 flex-1 bg-transparent font-serif text-3xl outline-none placeholder:text-[var(--muted)] sm:text-5xl"
        />
        <button type="submit" className="px-3 text-[11px] font-bold uppercase tracking-[0.14em]">
          Search
        </button>
      </form>

      <div className="mb-8 flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--rust)]">
            {activeFilterCount > 0 ? `${activeFilterCount} active filter${activeFilterCount === 1 ? "" : "s"}` : "Collection"}
          </p>
          <h1 className="font-serif text-4xl tracking-[-0.035em] sm:text-5xl">
            {params.q ? `Results for “${params.q}”` : "All goods"}
          </h1>
          <p aria-live="polite" className="mt-3 text-sm text-[var(--muted)]">
            {result.total} {result.total === 1 ? "product" : "products"}
          </p>
        </div>
        <form action="/search" method="get" className="flex items-center gap-3">
          {Object.entries(rawParams).map(([key, value]) => {
            if (key === "sort" || key === "page") return null;
            if (Array.isArray(value)) return value.map((item) => <input key={`${key}-${item}`} type="hidden" name={key} value={item} />);
            return value ? <input key={key} type="hidden" name={key} value={value} /> : null;
          })}
          <label htmlFor="sort" className="text-[11px] font-bold uppercase tracking-[0.12em]">Sort</label>
          <select id="sort" name="sort" defaultValue={params.sort} className="h-11 border border-[var(--line)] bg-transparent px-3 text-sm">
            <option value="featured">Featured</option>
            <option value="price-asc">Price: low to high</option>
            <option value="price-desc">Price: high to low</option>
            <option value="name">Name: A to Z</option>
          </select>
          <button type="submit" className="button button-secondary min-h-11 px-3">Apply</button>
        </form>
      </div>

      <div className="grid gap-10 lg:grid-cols-[220px_1fr]">
        <Suspense fallback={<p className="text-sm text-[var(--muted)]">Loading filters…</p>}>
          <CatalogueFilters />
        </Suspense>

        <div>
          {result.products.length > 0 ? (
            <div className="grid gap-x-5 gap-y-10 sm:grid-cols-2 xl:grid-cols-3">
              {result.products.map((product) => <CatalogueCard key={product.id} product={product} />)}
            </div>
          ) : (
            <div className="border-t border-[var(--line)] py-16">
              <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--rust)]">No matches</p>
              <h2 className="font-serif text-4xl">Try a broader search</h2>
              <p className="mt-4 max-w-md text-sm leading-7 text-[var(--muted)]">
                Adjust or clear the active filters to see more of the demonstration catalogue.
              </p>
              <Link href="/search" className="text-link mt-6 inline-flex">Clear search</Link>
            </div>
          )}

          {result.pageCount > 1 && (
            <nav className="mt-12 flex items-center justify-between border-t border-[var(--line)] pt-6" aria-label="Search pagination">
              {currentPage > 1 ? (
                <Link href={buildPageHref(rawParams, currentPage - 1)} className="text-link">Previous</Link>
              ) : <span />}
              <p className="text-xs text-[var(--muted)]">Page {currentPage} of {result.pageCount}</p>
              {currentPage < result.pageCount ? (
                <Link href={buildPageHref(rawParams, currentPage + 1)} className="text-link">Next</Link>
              ) : <span />}
            </nav>
          )}
        </div>
      </div>
    </main>
  );
}
