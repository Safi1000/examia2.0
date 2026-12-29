"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { VISIT_KEY, readVisit, sourced } from "@/lib/open-whatsapp";
import { isPublicPath } from "@/lib/public-paths";
import { pageOf, sourceOf, type Visit } from "@/lib/wa-source";

/** What Google counts as a download. */
const FILE = /\.(pdf|xlsx?|docx?|txt|rtf|csv|pptx?|zip)$/i;

/**
 * What happens to a link that leaves the site, at the moment it is tapped, on
 * public pages only.
 *
 * WhatsApp: adds "I found you on Google, through your past papers." to the
 * pre-typed message (see lib/wa-source.ts). The first public page of a visit is
 * remembered for the life of the tab.
 *
 * Privacy: Google Analytics counts taps on links that leave the site by itself,
 * and sends the whole address (a WhatsApp message included) and, for a file, the
 * words on the link. So while the tap travels through the page a WhatsApp link
 * shows a bare address and a file link shows no words. Both are back before the
 * browser follows the link, which stays a normal link: long press, new tab and
 * scripts off all work.
 */
export function WaSource() {
  const pathname = usePathname();
  const on = isPublicPath(pathname);

  // Remember how this visit began, once.
  useEffect(() => {
    if (!on || readVisit()) return;
    const inApp = document.documentElement.dataset.app === "1" || navigator.userAgent.indexOf("HamzaTeachesApp/") > -1;
    const visit: Visit = {
      src: sourceOf(window.location.search, document.referrer, window.location.hostname, inApp),
      page: pageOf(window.location.pathname),
    };
    try {
      sessionStorage.setItem(VISIT_KEY, JSON.stringify(visit));
    } catch {
      /* private mode: the message simply goes without the sentence */
    }
  }, [on]);

  useEffect(() => {
    if (!on) return;
    let undo: (() => void) | null = null;
    const back = () => {
      undo?.();
      undo = null;
    };
    // First to hear the tap: on the window, on the way down.
    const onTap = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a) return;
      back();
      if (/wa\.me|whatsapp\.com/.test(a.href)) {
        const href = sourced(a.href);
        a.setAttribute("href", href.split("?")[0]);
        undo = () => a.setAttribute("href", href);
      } else if (FILE.test(a.pathname)) {
        // Only what a script reads from the link: nothing on screen changes.
        const words = ["innerText", "textContent"] as const;
        for (const w of words) Object.defineProperty(a, w, { configurable: true, get: () => "" });
        undo = () => words.forEach((w) => Reflect.deleteProperty(a, w));
      } else return;
      // If something on the way stops the tap, the link still gets everything back.
      window.setTimeout(back, 0);
    };
    // Last to hear it: on the window, on the way up. The browser follows the link after this.
    for (const type of ["click", "auxclick"] as const) {
      window.addEventListener(type, onTap, { capture: true });
      window.addEventListener(type, back);
    }
    return () => {
      for (const type of ["click", "auxclick"] as const) {
        window.removeEventListener(type, onTap, { capture: true });
        window.removeEventListener(type, back);
      }
    };
  }, [on]);

  return null;
}
