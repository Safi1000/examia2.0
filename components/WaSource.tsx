"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { LANDING } from "@/lib/landing";
import { isPublicPath } from "@/lib/public-paths";
import { pageOf, sourceLine, sourceOf, withSource, type Visit } from "@/lib/wa-source";

const KEY = "ht-visit";

function readVisit(): Visit | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Visit) : null;
  } catch {
    return null;
  }
}

/**
 * Adds "I found you on Google, through your past papers." to the pre-typed
 * WhatsApp message, on public pages only (see lib/wa-source.ts).
 *
 * The first public page of a visit is remembered for the life of the tab. The
 * sentence goes onto the link at the moment of the tap, so the server HTML, the
 * buttons and the analytics listener all stay exactly as they are.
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
      sessionStorage.setItem(KEY, JSON.stringify(visit));
    } catch {
      /* private mode: the message simply goes without the sentence */
    }
  }, [on]);

  useEffect(() => {
    if (!on) return;
    const onTap = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || !/wa\.me|whatsapp\.com/.test(a.href)) return;
      const next = withSource(a.href, sourceLine(readVisit()), LANDING.waNumber);
      if (next !== a.href) a.href = next;
    };
    // Capture phase: the link is updated before the browser follows it.
    document.addEventListener("click", onTap, { capture: true });
    document.addEventListener("auxclick", onTap, { capture: true });
    return () => {
      document.removeEventListener("click", onTap, { capture: true });
      document.removeEventListener("auxclick", onTap, { capture: true });
    };
  }, [on]);

  return null;
}
