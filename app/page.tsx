import type { Metadata } from "next";
import { Navbar } from "@/components/navbar";
import HeroSection from "@/components/hero-section";
import { HomepageSections } from "@/components/homepage-sections";
import { Footer } from "@/components/footer";
import { SITE_URL } from "@/lib/site-url";

export const metadata: Metadata = {
  alternates: {
    canonical: "/",
  },
  openGraph: {
    url: SITE_URL,
  },
};

export default function HomePage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "Woff",
    url: SITE_URL,
    description:
      "Instant file sharing between devices or with other people. Share through a link, room code, or QR code. Free rooms expire after 48 hours.",
    applicationCategory: "ProductivityApplication",
    operatingSystem: "Any",
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
  };

  return (
    <div className="min-h-screen bg-background relative selection:bg-primary/30">
      <Navbar />
      <main id="main-content">
        <HeroSection />
        <HomepageSections />
      </main>
      <Footer />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
    </div>
  );
}
