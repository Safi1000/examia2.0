"use client";

import type { ReactNode } from "react";
import { track } from "@/lib/landing";
import { openWhatsApp } from "@/lib/open-whatsapp";

/**
 * A WhatsApp message that holds something private: a mark, a grade, weak topics,
 * a plan. A real button, not a link, so the message is never in an address that
 * Meta or Google can read (lib/open-whatsapp.ts). Both still hear that WhatsApp
 * was opened, and from which page, with nothing from the message.
 */
export function WhatsAppButton({
  text,
  to = "me",
  props,
  className,
  children,
}: {
  text: string;
  /** "friend" opens WhatsApp with nobody picked: a share, not a message to me. */
  to?: "me" | "friend";
  /** For the count only. Never a mark, a grade or anything they typed. */
  props?: Record<string, unknown>;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={() => {
        openWhatsApp(text, to);
        if (to === "me") track("whatsapp_click", props);
        // Links are counted by the listener in GoogleAnalytics.tsx; a button counts itself.
        window.gtag?.("event", "whatsapp_click", { page_path: window.location.pathname });
      }}
      className={className}
    >
      {children}
    </button>
  );
}
