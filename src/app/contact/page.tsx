import { Breadcrumbs } from "@/components/store/page-shell";

export default function ContactPage() {
  return (
    <main id="main-content" className="mx-auto max-w-[1440px] px-5 py-10 sm:px-8 lg:px-12 lg:py-16">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Contact" }]} />
      <h1 className="font-serif text-6xl tracking-[-0.045em]">Contact</h1>
      <p className="mt-8 max-w-xl text-base leading-8 text-[var(--muted)]">For store enquiries, the approved support email address is still to be configured.</p>
    </main>
  );
}
