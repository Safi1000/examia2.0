import type { NextConfig } from "next";
import createMDX from "@next/mdx";

/**
 * Sent with every response. Kept compatible with what the site embeds
 * (YouTube, Vimeo, Google Drive, the Meta pixel, Cloudinary, Supabase), so
 * this is not a full content-security policy: it blocks framing by other
 * sites, plugins and form posts elsewhere, and MIME sniffing.
 */
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=()" },
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'; form-action 'self' https://www.facebook.com; upgrade-insecure-requests",
  },
  // A script rule, watched before it is enforced. "Report-Only" blocks nothing:
  // the browser only reports what WOULD have been blocked to /api/csp-report
  // (it shows in the Vercel logs as "CSP report").
  { key: "Content-Security-Policy-Report-Only", value: scriptPolicy() },
];

/**
 * Where scripts may come from, everything the site really loads:
 * - 'self': the site's own bundles under /_next.
 * - 'unsafe-inline': temporary, and needed for now. Next.js writes a small
 *   inline script per page for its page data (self.__next_f), different on
 *   every page, so hashes can't cover it; the fixed inline scripts (in-app
 *   flag in app/layout.tsx, intro flag in app/page.tsx, the GA and Meta
 *   loaders) rely on it too. Hashes can't be mixed in: once a hash is listed,
 *   browsers ignore 'unsafe-inline' and the page data scripts would break.
 *   Removing it later means nonces from a proxy, which makes every page
 *   render per request (slower, no static pages): a separate decision.
 * - www.googletagmanager.com: Google Analytics (components/GoogleAnalytics.tsx).
 * - connect.facebook.net: the Meta pixel (components/MetaPixel.tsx).
 * - vercel.live: Vercel's toolbar on preview deployments only.
 * JSON-LD blocks (components/JsonLd.tsx) are data, not scripts, so need nothing.
 *
 * Switching it on, after a week with no reports:
 * 1. Search the Vercel logs for "CSP report". Ignore reports from browser
 *    extensions (source starts with chrome-extension:, moz-extension:,
 *    safari-web-extension:) and from `next dev` (eval, local only).
 * 2. Any other report means a real script is missing: add its host here,
 *    then wait another week.
 * 3. When clean, append scriptPolicy(false) to the enforcing
 *    Content-Security-Policy value above (after a "; "), keep this report
 *    only header for a while, deploy, then check by hand: homepage, a past paper page with practice, sign in, a test, the
 *    whiteboard, the console, and the phone app. Watch for analytics and the
 *    Meta pixel still firing (GA Realtime, Meta Events Manager).
 */
function scriptPolicy(report = true) {
  const scriptSrc = [
    "'self'",
    "'unsafe-inline'",
    "https://www.googletagmanager.com",
    "https://connect.facebook.net",
    "https://vercel.live",
  ].join(" ");
  return `script-src ${scriptSrc}${report ? "; report-uri /api/csp-report" : ""}`;
}

const PAPER_FILES_ORIGIN = (process.env.PAPER_FILES_ORIGIN || "https://pub-68aedf85fa834c318cbe7828a6d29c25.r2.dev").replace(/\/$/, "");

const nextConfig: NextConfig = {
  // Articles live in content/blog/*.mdx and are imported by app/blog/[slug].
  pageExtensions: ["js", "jsx", "md", "mdx", "ts", "tsx"],
  poweredByHeader: false,
  // Video posters come from YouTube at full size; resized and converted here instead.
  images: { remotePatterns: [{ protocol: "https", hostname: "i.ytimg.com", pathname: "/vi/**" }] },
  // Past papers (PDFs and page images) live in Cloudflare R2 (bucket "pastpapers");
  // they are served from this site's own address so search engines credit
  // hamzateaches.com. PAPER_FILES_ORIGIN overrides it (local testing).
  async rewrites() {
    return [{ source: "/papers/:path*", destination: `${PAPER_FILES_ORIGIN}/:path*` }];
  },
  // Starting Points was removed: old links go to the homepage.
  async redirects() {
    return [
      // A paper PDF opened by its old address goes on to storage, so the file never passes through Vercel.
      // Not for a page's own fetch (pdf.js in the phone app): storage sends no cross-origin permission.
      { source: "/papers/pdf/:path*", missing: [{ type: "header", key: "sec-fetch-dest", value: "empty" }], destination: `${PAPER_FILES_ORIGIN}/pdf/:path*`, permanent: false },
      // Page pictures: every browser says what it wants a file for (sec-fetch-dest), robots don't. They are sent on to
      // storage, so copying the whole library costs Vercel nothing. Browsers and the phone app (named by its network
      // library) still get the picture from here: this address is their backup when storage is blocked.
      {
        source: "/papers/img/:path*",
        missing: [{ type: "header", key: "sec-fetch-dest" }, { type: "header", key: "user-agent", value: ".*(okhttp|CFNetwork|Expo).*" }],
        destination: `${PAPER_FILES_ORIGIN}/img/:path*`,
        permanent: false,
      },
      // The app's Mark tab still asks for this address (a paper being marked is /admin/grading/<id> and is not touched).
      { source: "/admin/grading", destination: "/admin/submissions", permanent: false },
      // 13 Dec 2026: eight city pages were the same text with the city name swapped (Google calls that
      // doorway pages), so they were folded into the Pakistan page. Karachi, Lahore and Islamabad stay.
      ...["faisalabad", "multan", "peshawar", "sialkot", "gujranwala", "hyderabad", "quetta", "abbottabad"].map((city) => ({ source: `/online-classes/${city}`, destination: "/online-classes/pakistan", permanent: true })),
      // 29 Dec 2026: the other city and country pages were mostly the same words too. What was local in each moved
      // into the page it forwards to. Islamabad and Rawalpindi stays: I teach there in person.
      { source: "/online-classes/:city(karachi|lahore)/:subject(accounting|business|economics)", destination: "/online-classes/pakistan", permanent: true },
      { source: "/online-classes/islamabad-rawalpindi/:subject(accounting|business|economics)", destination: "/online-classes/islamabad-rawalpindi", permanent: true },
      { source: "/online-classes/:city(karachi|lahore)", destination: "/online-classes/pakistan", permanent: true },
      { source: "/online-classes/:city(dubai|abu-dhabi|sharjah|riyadh|jeddah|doha|kuwait|bahrain)", destination: "/online-classes/gulf", permanent: true },
      { source: "/online-classes/:country(india|bangladesh|malaysia|indonesia)", destination: "/online-classes", permanent: true },
      { source: "/questions/when-are-cambridge-results", destination: "/results-day", permanent: true },
      { source: "/questions/in-person-classes-rawalpindi-islamabad", destination: "/online-classes/islamabad-rawalpindi", permanent: true },
      // A search result Google picked up with a stray break in the address.
      { source: "/past-papers/a-level-economics-9708/topics/4-4-economic-growt-h", destination: "/past-papers/a-level-economics-9708/topics/4-4-economic-growth", permanent: true },
      // 25 Dec 2026: overlapping articles were combined, so each old address goes to the page that now holds it.
      ...[
        ["igcse-economics-0455-syllabus-2027-changes", "/blog/o-level-economics-2281-syllabus-2027-changes"],
        ["igcse-accounting-0452-syllabus-2027-changes", "/blog/o-level-accounting-7707-syllabus-2027"],
        ["o-level-business-7115-syllabus-explained", "/blog/igcse-business-0264-o-level-7081-changes-2027-parents"],
        ["igcse-business-0450-justify-evaluate-questions", "/blog/igcse-o-level-business-application-marks"],
        ["cambridge-grade-thresholds-explained", "/blog/a-level-a-star-marks-9706-9708-9609"],
        ["private-candidate-pakistan-2027-registration", "/private-candidates/pakistan"],
        // 29 Dec 2026
        ["private-candidate-self-study-plan", "/private-candidates/pakistan"],
        ["igcse-o-level-accounting-sole-trader-financial-statements-0452-7707", "/blog/igcse-o-level-accounting-income-statement-format"],
        ["9708-paper-2-and-9609-paper-3-how-to-score", "/blog/as-level-economics-9708-8-and-12-mark-answers"],
      ].map(([from, destination]) => ({ source: `/blog/${from}`, destination, permanent: true })),
      // Practice was folded into Topics.
      { source: "/past-papers/practice", destination: "/past-papers/topics", permanent: true },
      { source: "/past-papers/:slug/practice", destination: "/past-papers/:slug/topics", permanent: true },
      ...["/check", "/check/:path*", "/starting-point", "/starting-point/:path*", "/admin/starting-points"].map((source) => ({ source, destination: source.startsWith("/admin") ? "/admin" : "/", permanent: false })),
    ];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Raw paper files: Google should send people to the paper's page (with
      // the viewer and practice), not straight to a bare PDF or image.
      { source: "/papers/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex" }] },
      // Private pages: never stored by shared caches.
      { source: "/reports/:path*", headers: [{ key: "Cache-Control", value: "private, no-store" }, { key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      // The portal never appears in search results, even if a link leaks.
      ...["/admin/:path*", "/admin", "/login", "/dashboard", "/assignments", "/classes", "/recordings", "/tests", "/groundwork", "/progress", "/notes", "/notifications", "/plan", "/settings", "/study", "/topics", "/more", "/test/:path*", "/results/:path*", "/board-lab/:path*", "/board-lab", "/teach/:path*"].map(
        (source) => ({ source, headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] }),
      ),
    ];
  },
};

// Plugins by name (string) so they work with Turbopack. remark-gfm adds tables.
const withMDX = createMDX({
  options: { remarkPlugins: ["remark-gfm"] },
});

export default withMDX(nextConfig);
