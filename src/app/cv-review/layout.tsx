import type { Metadata } from "next";
import { LEGAL } from "@/lib/legal";
import { jsonLdGraph } from "@/lib/marketing";

export const metadata: Metadata = {
  title: "Free CV Checker and Review for Sales and GTM Jobs",
  description:
    "Upload your CV and get a free review from the eyes of a sales hiring manager: a score out of 100, what already works, and 5 fixes for SDR, AE and sales leadership roles.",
  alternates: { canonical: "/cv-review" },
};

// Tells search engines and AI tools this page is a free tool (added in the 17 Dec 2026 SEO check).
const JSON_LD = jsonLdGraph([
  {
    "@type": "WebApplication",
    name: "JobPipe free CV checker",
    url: `${LEGAL.site}/cv-review`,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    description: "A free CV review for sales and GTM jobs: a score out of 100, what already works, and 5 fixes.",
    offers: { "@type": "Offer", price: "0", priceCurrency: "INR" },
    publisher: { "@type": "Organization", name: LEGAL.product, url: LEGAL.site },
  },
]);

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      {children}
    </>
  );
}
