/**
 * Landing-page seam. Kept separate from lib/config.ts so the marketing surface
 * can evolve without touching the portal's brand/auth wiring.
 *
 * Nothing here talks to the database: Examia has no `leads` table and the
 * portal's auth is admin-provisioned, so the lead form is capture-only and the
 * conversion path is WhatsApp -> admin creates the student -> /login.
 */
import { COMPANY_NAME } from "@/lib/config";

export type SubjectName = "Accounting" | "Business" | "Economics";
export type LevelName = "O Level / IGCSE" | "AS Level" | "A2 Level";

export const LANDING = {
  /** Digits only, full international form. Every WhatsApp button on the site
   *  dials this one number; override per-deploy with NEXT_PUBLIC_WA_NUMBER. */
  waNumber: process.env.NEXT_PUBLIC_WA_NUMBER || "923475105144",
  instagram: process.env.NEXT_PUBLIC_INSTAGRAM || "https://instagram.com/hamzateaches",
  /** YouTube channel "Hamza Teaches" (the handle is spelled with a "u" on purpose). */
  youtube: process.env.NEXT_PUBLIC_YOUTUBE || "https://www.youtube.com/@humzateaches",
  /** Facebook Page "Hamza Teaches" (no custom address yet). */
  facebook: process.env.NEXT_PUBLIC_FACEBOOK || "https://www.facebook.com/61590498057515",
  /** Public contact email (privacy policy, structured data). */
  email: process.env.NEXT_PUBLIC_CONTACT_EMAIL || "hamzasadakat7@gmail.com",
  brand: COMPANY_NAME,
  /** The hero VSL. YouTube / Vimeo / direct .mp4 all work. */
  heroVideo: process.env.NEXT_PUBLIC_HERO_VIDEO || "https://youtu.be/5I1vo1npe9k",
  /** Optional poster frame behind the hero play button. */
  heroPoster: process.env.NEXT_PUBLIC_HERO_POSTER || "",
} as const;

/* ---------------------------------------------------------------------------
 * VIDEO SOURCES — paste URLs here and they render. Every player accepts a
 * YouTube link, a Vimeo link, or a direct file URL (.mp4/.webm/.mov); see
 * toEmbedUrl/isFileVideo below. Anything left blank falls back to a placeholder
 * instead of an empty black iframe.
 * ------------------------------------------------------------------------- */

/** Trial lessons, keyed `${subject}|${level}`. */
const TRIAL_VIDEOS: Partial<Record<string, string>> = {
  // "Accounting|O Level / IGCSE": "https://www.youtube.com/watch?v=XXXXXXXXXXX",
  // "Accounting|AS Level": "",
  // "Accounting|A2 Level": "",
  // "Business|O Level / IGCSE": "",
  // "Business|AS Level": "",
  // "Business|A2 Level": "",
  // "Economics|O Level / IGCSE": "",
  // "Economics|AS Level": "",
  // "Economics|A2 Level": "",
};

export function trialVideoFor(subject: SubjectName, level: LevelName): string | null {
  return TRIAL_VIDEOS[`${subject}|${level}`] || null;
}

/** The file id out of any Google Drive link shape, or null. */
export function driveId(url: string): string | null {
  const m =
    url.match(/drive\.google\.com\/file\/d\/([\w-]{20,})/) ||
    url.match(/drive\.google\.com\/(?:open|uc)\?(?:[^#]*&)?id=([\w-]{20,})/);
  return m ? m[1] : null;
}

/**
 * The host's own still for a video, used behind the play button so a card is
 * never an empty black box. Undefined for anything we can't derive one from.
 */
export function posterFor(url: string): string | undefined {
  const drive = driveId(url);
  if (drive) return `https://drive.google.com/thumbnail?id=${drive}&sz=w1280`;
  const yt =
    url.match(/youtu\.be\/([\w-]{6,})/) ||
    url.match(/[?&]v=([\w-]{6,})/) ||
    url.match(/youtube\.com\/(?:embed|shorts)\/([\w-]{6,})/);
  if (!yt) return undefined;
  // Shorts are vertical: oar2 is YouTube's still in the video's own shape.
  return /\/shorts\//.test(url)
    ? `https://i.ytimg.com/vi/${yt[1]}/oar2.jpg`
    : `https://i.ytimg.com/vi/${yt[1]}/maxresdefault.jpg`;
}

/** True for URLs a native <video> can play directly. */
export function isFileVideo(url: string): boolean {
  if (driveId(url)) return false; // Drive plays in its own iframe, not <video>.
  return /\.(mp4|webm|ogv|mov|m4v)(\?|$)/i.test(url);
}

/**
 * Normalises a share link into something an <iframe> can load. Returns the URL
 * untouched if it is already an embed URL or an unrecognised host.
 */
export function toEmbedUrl(url: string, autoplay = true, muted = autoplay): string {
  const auto = autoplay ? 1 : 0;
  const mute = muted ? 1 : 0;

  // youtu.be/ID  |  youtube.com/watch?v=ID  |  youtube.com/shorts/ID
  const yt =
    url.match(/youtu\.be\/([\w-]{6,})/) ||
    url.match(/[?&]v=([\w-]{6,})/) ||
    url.match(/youtube\.com\/(?:embed|shorts)\/([\w-]{6,})/);
  if (yt) {
    // Autoplay only ever happens muted — every browser blocks it otherwise.
    return `https://www.youtube-nocookie.com/embed/${yt[1]}?autoplay=${auto}&mute=${mute}&rel=0&modestbranding=1&playsinline=1&loop=1&playlist=${yt[1]}`;
  }

  // Google Drive: /file/d/ID/view, /open?id=ID, or /uc?id=ID. Drive streams the
  // file itself, so a 200MB master needs no re-upload — but the file has to be
  // shared as "anyone with the link" or visitors get a sign-in box.
  const drive = driveId(url);
  if (drive) return `https://drive.google.com/file/d/${drive}/preview`;

  const vimeo = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vimeo) {
    return `https://player.vimeo.com/video/${vimeo[1]}?autoplay=${auto}&muted=${mute}&byline=0&portrait=0`;
  }

  return url;
}

/**
 * Opens the chat with the message already typed. `trial` asks for the free
 * class outright — that is what the level cards send, so the first thing in the
 * inbox says which subject and level to book.
 */
export function waLink(ctx?: { subject?: SubjectName; level?: LevelName; trial?: boolean }): string {
  const what = ctx?.subject ? `${ctx.subject}${ctx.level ? ` (${ctx.level})` : ""}` : "";
  const text = ctx?.trial
    ? `Hi, I'd like to book the free trial class${what ? ` for ${what}` : ""}.`
    : what
      ? `Hi, I'd like to start ${what}.`
      : "Hi, I'd like to know more about your classes.";
  return `https://wa.me/${LANDING.waNumber}?text=${encodeURIComponent(text)}`;
}

/** A chat link with any pre-typed message (tools build their own text). */
export function waTextLink(text: string): string {
  return `https://wa.me/${LANDING.waNumber}?text=${encodeURIComponent(text)}`;
}

/** Accepts local (03xx xxxxxxx) and international forms; 10-15 digits. */
export function validatePhone(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 15;
}

export interface Lead {
  name: string;
  number: string;
  subject?: SubjectName;
  level?: LevelName;
  message?: string;
}

/**
 * Capture-only. There is no `leads` table in the Examia schema and adding one
 * was explicitly out of scope, so this resolves without persisting. Point it at
 * a table or an edge function when lead storage is wanted — every caller
 * already awaits it and handles rejection.
 */
export async function submitLead(lead: Lead): Promise<void> {
  track("lead_captured", { subject: lead.subject, level: lead.level });
}

/**
 * Events Meta knows by name. Everything else goes through `trackCustom`, which
 * still shows up in Events Manager but cannot be optimised against.
 */
const STANDARD: Record<string, string> = {
  // Someone opening WhatsApp to ask about classes is the conversion that
  // matters here, so it is reported as a Lead rather than a custom event.
  whatsapp_click: "Lead",
  lead_captured: "Lead",
};

/** Analytics seam. Forwards to the Meta pixel when one is configured. */
export function track(event: string, props: Record<string, unknown> = {}): void {
  if (process.env.NODE_ENV === "development") {
    console.debug("[landing]", event, props);
  }
  const standard = STANDARD[event];
  if (standard) window.fbq?.("track", standard, { content_name: event, ...props });
  else window.fbq?.("trackCustom", event, props);
  // WhatsApp taps reach Google Analytics through one page-wide listener
  // (GoogleAnalytics.tsx), so they are not sent twice from here.
  if (event !== "whatsapp_click") window.gtag?.("event", event, props);
}

/** Right-hand scroll rail. Ids must match the section ids rendered on `/`. */
export const RAIL_SECTIONS: Array<{ id: string; label: string }> = [
  { id: "top", label: "Top" },
  { id: "picker", label: "Free lesson" },
  { id: "compare", label: "Difference" },
  { id: "teach", label: "How I teach" },
  { id: "inside", label: "Inside a class" },
  { id: "meet", label: "Meet Hamza" },
  { id: "reviews", label: "Reviews" },
  { id: "faq", label: "FAQ" },
];

/** Homepage FAQ. Lives here (not in the client Sections file) so server pages
 *  can print it as FAQPage structured data too. */
export const FAQS: Array<{ q: string; a: string }> = [
  {
    q: "Is the first lesson really free?",
    a: "Yes. You pick a subject, a level and a time, and take a full lesson. If you like it, message me. If not, that's fine. I won't chase you.",
  },
  {
    q: "Which exam boards and levels do you teach?",
    a: "Cambridge O Level, IGCSE, AS and A Level, and Pearson Edexcel International GCSE and International A Level, in Accounting, Business and Economics. Not sure which board you're on? Tell me your school and I'll check.",
  },
  {
    q: "I'm starting from zero. Is that okay?",
    a: "Yes. Starting from zero is easier than fixing shaky basics. I start with why a topic exists, then the steps. You won't feel behind.",
  },
  {
    q: "I live outside Pakistan. Can I join?",
    a: "Yes. Classes are live online, so you can join from anywhere. The booking calendar shows times in your own time zone, and every class is recorded the same night.",
  },
  {
    q: "How much does it cost after the free lesson?",
    a: "It depends on your level and how many subjects you take. Message me on WhatsApp and I'll send you the fees.",
  },
  {
    q: "Can my parents talk to you first?",
    a: "Of course. Most families start that way. I'm happy to have a short call before you decide anything.",
  },
];
