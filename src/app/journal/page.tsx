import { Breadcrumbs, EmptyState } from "@/components/store/page-shell";

export default function JournalPage() {
  return (
    <main id="main-content" className="mx-auto min-h-[70vh] max-w-[1440px] px-5 py-10 sm:px-8 lg:px-12">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Journal" }]} />
      <EmptyState eyebrow="Journal" title="Notes will begin here" description="The journal will share maker stories, care guidance and observations on living with fewer, better objects." actionLabel="Return home" actionHref="/" />
    </main>
  );
}
