/**
 * Past paper page pictures, straight from storage.
 *
 * Every page picture also answers at this site's own address
 * (/papers/img/..., a rewrite in next.config.ts), but each one fetched that way
 * passes through Vercel and counts against its monthly transfer limit, and the
 * stored copies there are emptied on every push. So the screens that only SHOW
 * a page ask Cloudflare R2 directly, which has no such limit.
 *
 * If the direct address fails (a network that blocks it), the same picture is
 * asked for again at this site's own address, so nobody is left without a page.
 *
 * Not for code that reads the picture's pixels (the test PDF maker): storage
 * sends no cross-origin permission, so that keeps the site's own address. The
 * whiteboard only draws its pages and never reads them back, so it goes direct.
 */
const PAPER_FILES = (process.env.NEXT_PUBLIC_PAPER_FILES_ORIGIN || "https://pub-68aedf85fa834c318cbe7828a6d29c25.r2.dev").replace(/\/$/, "");

const SITE_PREFIX = "/papers/img/";

/** "/papers/img/9708_s23_qp_12/1.jpg" as the direct storage address. Anything else is returned untouched. */
export const directPaperImg = (url: string) => (url.startsWith(SITE_PREFIX) ? `${PAPER_FILES}${url.slice("/papers".length)}` : url);

/**
 * The address to load for a page picture. First try (0) goes direct; any later
 * try uses this site's own address, marked so the browser really asks again.
 */
export const paperImgSrc = (url: string, tries: number) => (tries === 0 ? directPaperImg(url) : `${url}?retry=${tries}`);

/**
 * A paper PDF ("/papers/pdf/9708_s23_qp_12.pdf") as its direct storage address, for links and
 * frames that only open the file. Anything else (and null) is returned untouched. Code that reads
 * the file's bytes (pdf.js) keeps the site's own address: storage sends no cross-origin permission.
 */
export const directPaperPdf = <T extends string | null>(url: T): T =>
  (url && url.startsWith("/papers/pdf/") ? `${PAPER_FILES}${url.slice("/papers".length)}` : url) as T;

/** For a plain <img> showing directPaperImg(url): if storage can't be reached, the same page from this site's own address, once. */
export const paperImgFallBack = (url: string) => (e: { currentTarget: HTMLImageElement }) => {
  const el = e.currentTarget;
  if (url.startsWith(SITE_PREFIX) && el.src === directPaperImg(url)) el.src = url;
};

/** True when a failed first try should quietly fall back before showing "didn't load". */
export const canFallBack = (url: string, tries: number) => tries === 0 && url.startsWith(SITE_PREFIX);
