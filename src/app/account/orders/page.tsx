import { Breadcrumbs, EmptyState } from "@/components/store/page-shell";

export default function OrdersPage() {
  return (
    <main id="main-content" className="mx-auto max-w-[1440px] px-5 py-10 sm:px-8 lg:px-12">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Account", href: "/account" }, { label: "Orders" }]} />
      <EmptyState eyebrow="Order history" title="Sign-in required" description="Order history is protected by customer ownership checks and will activate after authentication." actionLabel="Return to account" actionHref="/account" />
    </main>
  );
}
