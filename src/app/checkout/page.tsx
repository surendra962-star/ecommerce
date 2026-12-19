import { Breadcrumbs } from "@/components/store/page-shell";
import { CheckoutView } from "@/components/store/checkout-view";

export default function CheckoutPage() {
  return (
    <main id="main-content" className="mx-auto max-w-[1440px] px-5 py-10 sm:px-8 lg:px-12 lg:py-16">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Bag", href: "/cart" }, { label: "Checkout" }]} />
      <CheckoutView />
    </main>
  );
}
