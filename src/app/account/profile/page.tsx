import { Breadcrumbs, EmptyState } from "@/components/store/page-shell";

export default function ProfilePage() {
  return (
    <main id="main-content" className="mx-auto max-w-[1440px] px-5 py-10 sm:px-8 lg:px-12">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Account", href: "/account" }, { label: "Profile" }]} />
      <EmptyState eyebrow="Profile" title="Sign-in required" description="Profile editing is protected by the server and will activate after customer authentication is configured." actionLabel="Return to account" actionHref="/account" />
    </main>
  );
}
