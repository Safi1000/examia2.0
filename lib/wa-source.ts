/**
 * "Where did this visitor come from?" for the pre-typed WhatsApp message.
 *
 * The first page of a visit records two plain facts: the place that sent the
 * visitor (Google, Instagram, ChatGPT ...) and the kind of page they landed on.
 * When they tap a WhatsApp button to message Hamza, one short sentence is added
 * to the end of the message, so the inbox itself shows which pages and places
 * bring real enquiries. Nothing is stored beyond the browser tab, and the
 * visitor sees the sentence and can delete it before sending.
 *
 * Pure functions only (no window), so they can be checked outside a browser.
 */

export type Visit = { src: string; page: string };

/** Sites that send visitors, matched against the referring host. Order matters:
 *  gemini.google.com must be read before google. */
const REFERRERS: Array<[RegExp, string]> = [
  [/(^|\.)gemini\.google\./, "Gemini"],
  [/(^|\.)chatgpt\.com$|(^|\.)chat\.openai\.com$/, "ChatGPT"],
  [/(^|\.)perplexity\.ai$/, "Perplexity"],
  [/(^|\.)copilot\.microsoft\.com$/, "Copilot"],
  [/(^|\.)claude\.ai$/, "Claude"],
  [/(^|\.)google\./, "Google"],
  [/(^|\.)bing\.com$/, "Bing"],
  [/(^|\.)duckduckgo\.com$/, "DuckDuckGo"],
  [/(^|\.)yahoo\.com$/, "Yahoo"],
  [/(^|\.)instagram\.com$/, "Instagram"],
  [/(^|\.)facebook\.com$|(^|\.)fb\.com$|(^|\.)messenger\.com$/, "Facebook"],
  [/(^|\.)youtube\.com$|(^|\.)youtu\.be$/, "YouTube"],
  [/(^|\.)reddit\.com$/, "Reddit"],
  [/(^|\.)quora\.com$/, "Quora"],
  [/(^|\.)tiktok\.com$/, "TikTok"],
  [/(^|\.)linkedin\.com$|(^|\.)lnkd\.in$/, "LinkedIn"],
  [/(^|\.)x\.com$|(^|\.)twitter\.com$|^t\.co$/, "X"],
];

/** Names used in a link's utm_source tag. */
const TAGS: Array<[RegExp, string]> = [
  [/^(ig|instagram)/, "Instagram"],
  [/^(fb|facebook|meta)/, "Facebook"],
  [/chatgpt|openai/, "ChatGPT"],
  [/perplexity/, "Perplexity"],
  [/gemini/, "Gemini"],
  [/copilot/, "Copilot"],
  [/^google/, "Google"],
  [/^bing/, "Bing"],
  [/youtube/, "YouTube"],
  [/reddit/, "Reddit"],
  [/quora/, "Quora"],
  [/tiktok/, "TikTok"],
  [/whatsapp/, "WhatsApp"],
];

/** The place that sent the visitor, or "" when it cannot be told. */
export function sourceOf(search: string, referrer: string, ownHost: string, inApp = false): string {
  if (inApp) return "your app";
  let refHost = "";
  try {
    refHost = referrer ? new URL(referrer).hostname.toLowerCase() : "";
  } catch {
    refHost = "";
  }
  if (refHost === ownHost.toLowerCase()) refHost = "";

  const q = new URLSearchParams(search);
  const tag = (q.get("utm_source") || "").toLowerCase();
  if (tag) for (const [re, name] of TAGS) if (re.test(tag)) return name;

  if (refHost) for (const [re, name] of REFERRERS) if (re.test(refHost)) return name;

  // Meta's click id rides on links from both apps; the referrer above settles
  // which one when the app sends it.
  if (q.has("fbclid") || q.has("igshid")) return "Instagram or Facebook";
  if (q.has("gclid") || q.has("gbraid") || q.has("wbraid")) return "Google";
  return "";
}

/** The kind of page the visit started on, as it reads inside a sentence. */
const PAGES: Array<[string, string]> = [
  ["/past-papers", "your past papers"],
  ["/grade-thresholds", "your grade thresholds"],
  ["/blog", "one of your articles"],
  ["/guides", "one of your guides"],
  ["/tools", "your study tools"],
  ["/syllabus", "your syllabus pages"],
  ["/private-candidates", "your private candidate guide"],
  ["/online-classes", "your online classes page"],
  ["/tuition", "one of your subject pages"],
  ["/losing-marks", "your losing marks page"],
  ["/board-lab", "your whiteboard page"],
  ["/search", "your site search"],
  ["/about", "your about page"],
];

export function pageOf(pathname: string): string {
  for (const [prefix, label] of PAGES) if (pathname === prefix || pathname.startsWith(`${prefix}/`)) return label;
  return "";
}

/** The sentence added to the message, or "" when nothing useful is known. */
export function sourceLine(v: Visit | null): string {
  if (!v) return "";
  if (v.src && v.page) return `I found you on ${v.src}, through ${v.page}.`;
  if (v.src) return v.src === "your app" ? "I found you through your app." : `I found you on ${v.src}.`;
  if (v.page) return `I found you through ${v.page}.`;
  return "";
}

/**
 * A WhatsApp link to Hamza's own number with the sentence added once.
 * Share links (no number) and every other link come back unchanged.
 */
export function withSource(href: string, line: string, waNumber: string): string {
  if (!line) return href;
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return href;
  }
  const host = url.hostname.toLowerCase();
  const toHamza =
    (host === "wa.me" && url.pathname.replace(/\D/g, "") === waNumber) ||
    (/(^|\.)whatsapp\.com$/.test(host) && (url.searchParams.get("phone") || "").replace(/\D/g, "") === waNumber);
  if (!toHamza) return href;
  const text = url.searchParams.get("text") || "";
  if (text.includes(line)) return href;
  url.searchParams.set("text", text ? `${text}\n\n${line}` : line);
  return url.toString();
}
