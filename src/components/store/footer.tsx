import Link from "next/link";

export function Footer() {
  return (
    <footer className="border-t border-[var(--line)]">
      <div className="mx-auto max-w-[1440px] px-5 pb-8 pt-12 sm:px-8 lg:px-12">
        <div className="grid gap-10 border-b border-[var(--line)] pb-12 sm:grid-cols-2 lg:grid-cols-[1fr_repeat(3,0.5fr)]">
          <div>
            <p className="font-serif text-3xl tracking-[-0.035em]">Common Goods</p>
            <p className="mt-4 max-w-xs text-sm leading-6 text-[var(--muted)]">
              Objects for considered daily life.
            </p>
          </div>
          <nav aria-label="Shop links">
            <p className="footer-heading">Shop</p>
            <div className="footer-links">
              <Link href="/shop">All goods</Link>
              <Link href="/collections/kitchen">Kitchen</Link>
              <Link href="/collections/carry">Everyday carry</Link>
              <Link href="/collections/linen">Linen</Link>
            </div>
          </nav>
          <nav aria-label="Information links">
            <p className="footer-heading">Information</p>
            <div className="footer-links">
              <Link href="/about">Our story</Link>
              <Link href="/shipping">Shipping & returns</Link>
              <Link href="/contact">Contact</Link>
            </div>
          </nav>
          <nav aria-label="Social links">
            <p className="footer-heading">Follow</p>
            <div className="footer-links">
              <a href="mailto:hello@commongoods.example">Email</a>
              <Link href="/journal">Journal</Link>
            </div>
          </nav>
        </div>
        <div className="flex flex-col gap-3 pt-6 text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--muted)] sm:flex-row sm:justify-between">
          <p>© Common Goods</p>
          <div className="flex gap-5">
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
