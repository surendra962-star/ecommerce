import { Breadcrumbs, EmptyState } from "@/components/store/page-shell";

export default async function OrderDetailPage({ params }: PageProps<"/account/orders/[orderId]">) {
  await params;
  return (
    <main id="main-content" className="mx-auto max-w-[1440px] px-5 py-10 sm:px-8 lg:px-12">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Account", href: "/account" }, { label: "Orders", href: "/account/orders" }, { label: "Order" }]} />
      <EmptyState eyebrow="Order detail" title="Sign-in required" description="This order can only be shown to the customer who owns it." actionLabel="Return to orders" actionHref="/account/orders" />
    </main>
  );
}
