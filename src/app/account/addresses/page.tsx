import { Breadcrumbs, EmptyState } from "@/components/store/page-shell";

export default function AddressesPage() {
  return (
    <main id="main-content" className="mx-auto max-w-[1440px] px-5 py-10 sm:px-8 lg:px-12">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Account", href: "/account" }, { label: "Addresses" }]} />
      <EmptyState eyebrow="Saved addresses" title="Sign-in required" description="Address ownership checks and saved delivery details require an authenticated customer session." actionLabel="Return to account" actionHref="/account" />
    </main>
  );
}
