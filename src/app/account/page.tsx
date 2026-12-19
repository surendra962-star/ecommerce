import { Breadcrumbs } from "@/components/store/page-shell";
import { SignInView } from "@/components/store/sign-in-view";

export default function AccountPage() {
  return (
    <main id="main-content" className="mx-auto max-w-[1440px] px-5 py-10 sm:px-8 lg:px-12 lg:py-16">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Account" }]} />
      <SignInView />
    </main>
  );
}
