import { Breadcrumbs } from "@/components/store/page-shell";
import { CartView } from "@/components/store/cart-view";

export default function CartPage() {
  return (
    <main id="main-content" className="mx-auto min-h-[70vh] max-w-[1440px] px-5 py-10 sm:px-8 lg:px-12 lg:py-16">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Bag" }]} />
      <CartView />
    </main>
  );
}
