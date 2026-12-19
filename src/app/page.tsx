import Image from "next/image";
import Link from "next/link";
import { NewsletterForm } from "@/components/store/newsletter-form";

const categories = [
  { name: "The Kitchen", href: "/collections/kitchen", image: "/store/kitchen.svg" },
  { name: "Everyday Carry", href: "/collections/carry", image: "/store/carry.svg" },
  { name: "Quiet Linen", href: "/collections/linen", image: "/store/linen.svg" },
];

export default function Home() {
  return (
    <main id="main-content">
      <section className="mx-auto max-w-[1440px] px-5 pb-12 pt-8 sm:px-8 lg:px-12 lg:pb-20 lg:pt-12">
        <div className="grid items-center gap-8 lg:grid-cols-[0.85fr_1.15fr] lg:gap-12">
          <div className="order-2 lg:order-1">
            <p className="mb-5 text-[11px] font-bold uppercase tracking-[0.24em] text-[var(--rust)]">
              Objects for daily ritual
            </p>
            <h1 className="max-w-[650px] font-serif text-[clamp(3.5rem,8vw,7.5rem)] leading-[0.88] tracking-[-0.055em]">
              Useful, beautiful, lasting.
            </h1>
            <p className="mt-7 max-w-md text-[15px] leading-7 text-[var(--muted)] sm:text-base">
              A considered collection of everyday goods, chosen for form,
              function and the life they gather.
            </p>
            <Link className="button button-primary mt-8" href="/shop">
              Explore the collection
              <span aria-hidden="true">→</span>
            </Link>
          </div>
          <div className="relative order-1 aspect-[5/4] overflow-hidden bg-[var(--paper-deep)] lg:order-2">
            <Image
              src="/store/hero.svg"
              alt="A ceramic cup and linen textiles arranged on a wooden table"
              fill
              sizes="(max-width: 1024px) 100vw, 58vw"
              priority
              className="object-cover"
            />
          </div>
        </div>
      </section>

      <section className="border-y border-[var(--line)]">
        <div className="mx-auto grid max-w-[1440px] px-5 sm:px-8 lg:grid-cols-3 lg:px-12">
          {["Small-batch makers", "Natural materials", "Made for daily use"].map(
            (item, index) => (
              <p
                key={item}
                className={`py-5 text-center text-[11px] font-bold uppercase tracking-[0.18em] ${
                  index > 0 ? "border-t border-[var(--line)] lg:border-l lg:border-t-0" : ""
                }`}
              >
                {item}
              </p>
            ),
          )}
        </div>
      </section>

      <section className="mx-auto max-w-[1440px] px-5 py-16 sm:px-8 lg:px-12 lg:py-24">
        <div className="mb-8 flex items-end justify-between gap-6">
          <div>
            <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--rust)]">
              Browse
            </p>
            <h2 className="font-serif text-4xl tracking-[-0.035em] sm:text-5xl">
              Shop by room
            </h2>
          </div>
          <Link className="text-link hidden sm:inline-flex" href="/collections">
            View all
          </Link>
        </div>
        <div className="grid gap-5 sm:grid-cols-3">
          {categories.map((category) => (
            <Link
              key={category.name}
              href={category.href}
              className="group block"
            >
              <div className="relative aspect-[4/5] overflow-hidden bg-[var(--paper-deep)]">
                <Image
                  src={category.image}
                  alt=""
                  fill
                  sizes="(max-width: 640px) 100vw, 33vw"
                  className="object-cover transition-transform duration-500 group-hover:scale-[1.025]"
                />
              </div>
              <div className="flex items-center justify-between border-b border-[var(--line)] py-4">
                <h3 className="font-serif text-2xl">{category.name}</h3>
                <span aria-hidden="true">↗</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="bg-[var(--olive)] text-[var(--paper)]">
        <div className="mx-auto grid max-w-[1440px] gap-10 px-5 py-14 sm:px-8 lg:grid-cols-2 lg:px-12 lg:py-20">
          <div>
            <p className="mb-4 text-[11px] font-bold uppercase tracking-[0.22em]">
              Notes from Common Goods
            </p>
            <h2 className="max-w-lg font-serif text-4xl tracking-[-0.035em] sm:text-5xl">
              Stories of making, care and everyday use.
            </h2>
          </div>
          <div className="lg:justify-self-end lg:self-end">
            <NewsletterForm />
          </div>
        </div>
      </section>
    </main>
  );
}
