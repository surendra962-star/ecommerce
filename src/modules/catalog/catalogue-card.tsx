import Image from "next/image";
import Link from "next/link";
import type { CatalogueProduct } from "./types";
import { formatPriceMinor } from "./validation";
import { WishlistButton } from "@/components/store/wishlist-button";

export function CatalogueCard({ product }: { product: CatalogueProduct }) {
  const lowestPrice = Math.min(...product.variants.map((variant) => variant.priceMinor));
  const image = product.images[0];

  return (
    <article className="group">
      <div className="relative">
        <Link href={`/products/${product.slug}`} aria-label={`View ${product.name}`}>
          <div className="relative aspect-[4/5] overflow-hidden bg-[var(--paper-deep)]">
          <Image src={image.src} alt={image.alt} fill sizes="(max-width: 640px) 100vw, 33vw" className="object-cover transition-transform duration-500 group-hover:scale-[1.025]" />
          <span className="absolute left-3 top-3 bg-[var(--paper)] px-2 py-1 text-[9px] font-bold uppercase tracking-[0.14em]">Demo product</span>
          </div>
        </Link>
        <div className="absolute bottom-3 right-3 z-10">
          <WishlistButton productSlug={product.slug} compact />
        </div>
      </div>
      <div className="border-b border-[var(--line)] py-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-serif text-2xl">{product.name}</h2>
            <p className="mt-1 text-xs text-[var(--muted)]">{product.variants.length} {product.variants.length === 1 ? "variant" : "variants"}</p>
          </div>
          <p className="pt-1 text-sm font-bold">{formatPriceMinor(lowestPrice)}</p>
        </div>
      </div>
    </article>
  );
}
