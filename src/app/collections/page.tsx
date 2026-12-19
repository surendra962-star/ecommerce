import Image from "next/image";
import Link from "next/link";
import { Breadcrumbs } from "@/components/store/page-shell";
import { collections } from "@/modules/catalog/data";

export default function CollectionsPage() {
  return (
    <main id="main-content" className="mx-auto max-w-[1440px] px-5 py-10 sm:px-8 lg:px-12 lg:py-16">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Collections" }]} />
      <p className="mb-4 text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--rust)]">Browse</p>
      <h1 className="font-serif text-6xl tracking-[-0.045em] sm:text-7xl">Collections</h1>
      <div className="mt-10 grid gap-5 sm:grid-cols-3">
        {collections.map((collection) => (
          <Link key={collection.slug} href={`/collections/${collection.slug}`} className="group">
            <div className="relative aspect-[4/5] overflow-hidden bg-[var(--paper-deep)]">
              <Image src={collection.image} alt="" fill sizes="(max-width: 640px) 100vw, 33vw" className="object-cover transition-transform duration-500 group-hover:scale-[1.025]" />
            </div>
            <div className="flex justify-between border-b border-[var(--line)] py-4">
              <h2 className="font-serif text-2xl">{collection.name}</h2>
              <span aria-hidden="true">↗</span>
            </div>
          </Link>
        ))}
      </div>
    </main>
  );
}
