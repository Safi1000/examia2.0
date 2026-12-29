import type { Metadata, Viewport } from "next";
import {
  Caveat,
  Inter_Tight,
  Spline_Sans_Mono,
} from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";
import { MetaPixel } from "@/components/MetaPixel";
import { GoogleAnalytics } from "@/components/GoogleAnalytics";
import { WaSource } from "@/components/WaSource";
import { RouteProgress } from "@/components/RouteProgress";
import { COMPANY_NAME, GSC_VERIFICATION } from "@/lib/config";
import { CLEAN_ADDRESS } from "@/lib/search-words";
import { SITE_URL } from "@/lib/seo";

// The one brand typeface: public site and portal.
const interTight = Inter_Tight({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-inter-tight",
  display: "swap",
});

const caveat = Caveat({
  subsets: ["latin"],
  weight: ["700"],
  variable: "--font-caveat",
  display: "swap",
  // Not preloaded: only the homepage's handwritten line, two small homepage labels and
  // the Groundwork timer use it, so other pages never download it, and on the
  // homepage it swaps in without competing with the first paint.
  preload: false,
});

const splineMono = Spline_Sans_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-spline-mono",
  display: "swap",
  preload: false, // only timers and results use it
});

export const metadata: Metadata = {
  // Resolves relative share-image and canonical URLs to the live domain.
  metadataBase: new URL(SITE_URL),
  title: `${COMPANY_NAME}: O Level, IGCSE and A Level classes`,
  description: "Live online O Level, IGCSE and A Level classes in Accounting, Business and Economics, with free past papers. Book a free trial lesson.",
  // Tab and home-screen icons come from app/icon.svg and app/apple-icon.tsx (the arrow mark, same as the phone app).
  ...(GSC_VERIFICATION ? { verification: { google: GSC_VERIFICATION } } : {}),
};

export const viewport: Viewport = {
  themeColor: "#1a1d20",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${splineMono.variable} ${caveat.variable} ${interTight.variable} h-full`}
      // The homepage's pre-paint script adds "intro-seen" to <html> on repeat visits
      // (components/landing/IntroLogo.tsx), so its class can differ from the server's.
      suppressHydrationWarning
    >
      <body className="min-h-dvh antialiased">
        {/* Inside the phone app (its browser name says HamzaTeachesApp), mark the page
            before it paints so web-only parts never flash (see lib/in-app.ts). */}
        <script dangerouslySetInnerHTML={{ __html: `try{if(navigator.userAgent.indexOf("HamzaTeachesApp/")>-1)document.documentElement.dataset.app="1"}catch(e){}` }} />
        {/* Search words leave the address before the pixel or analytics can read it (see lib/search-words.ts). */}
        <script dangerouslySetInnerHTML={{ __html: CLEAN_ADDRESS }} />
        {/* Outside Providers on purpose: that gate renders a splash until
            hydration, which kept the pixel out of the server HTML entirely. */}
        <MetaPixel />
        <GoogleAnalytics />
        <WaSource />
        <RouteProgress />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
