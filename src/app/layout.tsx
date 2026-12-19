import type { Metadata } from "next";
import "./globals.css";
import { Footer } from "@/components/store/footer";
import { Header } from "@/components/store/header";
import { CookieConsentBanner } from "@/components/store/cookie-consent-banner";
import { getCanonicalBaseUrl } from "@/modules/content/seo";

export const metadata: Metadata = {
  title: {
    default: "Common Goods",
    template: "%s · Common Goods",
  },
  description: "Thoughtful goods for considered everyday living.",
  metadataBase: new URL(getCanonicalBaseUrl()),
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    title: "Common Goods",
    description: "Thoughtful goods for considered everyday living.",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <Header />
        {children}
        <CookieConsentBanner />
        <Footer />
      </body>
    </html>
  );
}
