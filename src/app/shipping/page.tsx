import { Breadcrumbs } from "@/components/store/page-shell";

export default function ShippingPage() {
  return (
    <main id="main-content" className="mx-auto max-w-[1440px] px-5 py-10 sm:px-8 lg:px-12 lg:py-16">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Shipping & Returns" }]} />
      <h1 className="font-serif text-6xl tracking-[-0.045em]">Shipping & returns</h1>
      <p className="mt-8 max-w-xl text-base leading-8 text-[var(--muted)]">Delivery regions, dispatch times, couriers and return terms are not published until the shop owner confirms them.</p>
    </main>
  );
}
