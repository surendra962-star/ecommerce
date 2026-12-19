import { Breadcrumbs } from "@/components/store/page-shell";

export default function AboutPage() {
  return (
    <main id="main-content" className="mx-auto max-w-[1440px] px-5 py-10 sm:px-8 lg:px-12 lg:py-16">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Our Story" }]} />
      <p className="mb-4 text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--rust)]">Our Story</p>
      <div className="grid gap-10 border-t border-[var(--line)] pt-8 lg:grid-cols-2">
        <h1 className="font-serif text-6xl leading-[0.92] tracking-[-0.05em] sm:text-7xl">Objects with purpose.</h1>
        <div className="max-w-xl text-base leading-8 text-[var(--muted)]">
          <p>Common Goods is an approach to shopping slowly: useful forms, honest materials and objects chosen to become part of everyday life.</p>
          <p className="mt-5">The shop story, makers and product promises will be published with the catalogue.</p>
        </div>
      </div>
    </main>
  );
}
