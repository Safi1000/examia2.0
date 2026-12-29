import { LANDING, waTextLink } from "@/lib/landing";
import { sourceLine, withSource, type Visit } from "@/lib/wa-source";

/** Where this visit began (components/WaSource.tsx writes it once). */
export const VISIT_KEY = "ht-visit";

export function readVisit(): Visit | null {
  try {
    const raw = sessionStorage.getItem(VISIT_KEY);
    return raw ? (JSON.parse(raw) as Visit) : null;
  } catch {
    return null;
  }
}

/** A WhatsApp address with "I found you on Google" added when it is a message to me. */
export const sourced = (href: string) => withSource(href, sourceLine(readVisit()), LANDING.waNumber);

/**
 * Opens WhatsApp with a message typed in, to me or to a friend they pick.
 *
 * For messages that hold a mark, a grade or a plan. The address never sits in
 * the page, so no analytics script can read it from a link: it goes on a link
 * that is not part of the page, tapped here inside the student's own tap. That is
 * a normal link to iPhone Safari and to the phone app, so neither blocks it.
 */
export function openWhatsApp(text: string, to: "me" | "friend") {
  const a = document.createElement("a");
  a.href = to === "me" ? sourced(waTextLink(text)) : `https://wa.me/?text=${encodeURIComponent(text)}`;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.click();
}
