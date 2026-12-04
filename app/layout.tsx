import type { Metadata } from "next";
import "./globals.css";
import SiteShell from "@/components/SiteShell";
import ThemeSync from "@/components/ThemeSync";
import { THEME_SCRIPT, LOCALE_SCRIPT } from "@/lib/noflash";
import { Analytics } from "@vercel/analytics/next";
import { I18nProvider } from "@/components/I18nProvider";
import { Inter, Fraunces, Caveat, Noto_Sans_Arabic, Noto_Naskh_Arabic } from "next/font/google";
import localFont from "next/font/local";

// ── Fonts, self-hosted ────────────────────────────────────────────────
// next/font downloads these at build time and serves them from our own
// domain, so no visitor's browser sends a request, and their IP, to Google.
// (A German court has fined a site for exactly that.) Only the two faces on
// nearly every first screen are preloaded. The Arabic faces load lazily via
// unicode-range, so English and German visitors still download nothing for
// them, and the handwriting face appears only in the homepage demos.
const inter = Inter({ subsets: ["latin", "latin-ext"], axes: ["opsz"], display: "swap" });
const fraunces = Fraunces({ subsets: ["latin", "latin-ext"], style: ["normal", "italic"], axes: ["opsz"], display: "swap" });
const caveat = Caveat({ subsets: ["latin"], display: "swap", preload: false });
const arabicSans = Noto_Sans_Arabic({ subsets: ["arabic"], display: "swap", preload: false });
const arabicNaskh = Noto_Naskh_Arabic({ subsets: ["arabic"], display: "swap", preload: false });
// Not on next/font/google, so it comes from the versioned npm package. Blocking
// on purpose: until it loads, an icon would read as its name ("dark_mode").
const icons = localFont({
  src: "../node_modules/material-symbols/material-symbols-outlined.woff2",
  weight: "100 700",
  display: "block",
  preload: false,
});

const FONT_VARS = `:root{--ff-inter:${inter.style.fontFamily};--ff-fraunces:${fraunces.style.fontFamily};` +
  `--ff-caveat:${caveat.style.fontFamily};--ff-arabic-sans:${arabicSans.style.fontFamily};` +
  `--ff-arabic-naskh:${arabicNaskh.style.fontFamily};--ff-icons:${icons.style.fontFamily}}`;

export const metadata: Metadata = {
  metadataBase: new URL("https://hyrde.net"),
  title: { default: "Hyrde. Forward deployed engineers on demand", template: "%s | Hyrde" },
  description: "Hyrde gives US real estate and construction software companies forward deployed engineers on demand: customer discovery, quantified pain points, and fixed-price milestones reviewed by Hyrde before delivery.",
  keywords: [
    "forward deployed engineers", "proptech engineering", "construction software engineering",
    "Procore integration", "QuickBooks integration", "AppFolio integration", "Yardi integration",
    "customer discovery",
  ],
  // Search-engine ownership verification. Set these in Vercel env and redeploy;
  // undefined values are omitted, so nothing renders until a token is provided.
  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION,
    other: process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION
      ? { "msvalidate.01": process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION }
      : {},
  },
  openGraph: {
    siteName: "Hyrde",
    type: "website",
    url: "https://hyrde.net",
    title: "Hyrde. Forward deployed engineers on demand",
    description: "Customer discovery, quantified pain points, and fixed-price milestones for US real estate and construction software companies.",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "Hyrde" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Hyrde. Forward deployed engineers on demand",
    description: "Customer discovery, quantified pain points, and fixed-price milestones for US real estate and construction software companies.",
    images: ["/og.png"],
  },
};

const organizationJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "Hyrde",
  url: "https://hyrde.net",
  logo: "https://hyrde.net/hyrde-lockup-dark.svg",
  image: "https://hyrde.net/og.png",
  description:
    "Hyrde gives US real estate and construction software companies forward deployed engineers on demand: customer discovery, quantified pain points, and fixed-price milestones reviewed by Hyrde before delivery.",
  email: "abdelrahman@hyrde.net",
  foundingDate: "2026",
  areaServed: "US",
  knowsAbout: [
    "customer discovery", "forward deployed engineering", "real estate software",
    "construction software", "software integrations",
  ],
  contactPoint: {
    "@type": "ContactPoint",
    email: "abdelrahman@hyrde.net",
    contactType: "customer support",
    availableLanguage: ["en"],
  },
  // sameAs is the strongest entity-consolidation signal for answer engines.
  // The public source repo is a real, verifiable entity link; add LinkedIn/X here
  // once those profiles exist.
  sameAs: ["https://github.com/AlfawakhryDev/hyrde-oss"],
};

const websiteJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "Hyrde",
  url: "https://hyrde.net",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // No className here on purpose. When RootLayout declared `dark`, React
    // reconciled the attribute back to it during hydration and silently undid
    // whatever the no-flash script below had decided — the theme was set
    // correctly before paint and then reverted milliseconds later. The script
    // owns this class; React must not have an opinion about it.
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* No-flash theme, resolved before paint. A saved choice always wins;
            with none, app pages open light and marketing keeps its dark art
            direction. The APP list must stay in step with ThemeToggle.tsx. */}
        <script
          dangerouslySetInnerHTML={{
            __html: THEME_SCRIPT,
          }}
        />
        {/* No-flash locale/dir: URL wins on /ar and /de, else the cookie. Sets
            dir=rtl for Arabic before paint so the layout never flips visibly. */}
        <script
          dangerouslySetInnerHTML={{
            __html: LOCALE_SCRIPT,
          }}
        />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd) }} />
        {/* Fonts are self-hosted by next/font (see FONT_VARS above): no
            visitor's browser calls Google. They are exposed as CSS variables on :root
            through this tag, not a class on <html>, which React would reconcile
            away along with the theme class the pre-paint script sets. */}
        <style dangerouslySetInnerHTML={{ __html: FONT_VARS }} />
      </head>
      <body className="font-body">
        <ThemeSync />
        <I18nProvider>
          <SiteShell>{children}</SiteShell>
        </I18nProvider>
        <Analytics />
      </body>
    </html>
  );
}
