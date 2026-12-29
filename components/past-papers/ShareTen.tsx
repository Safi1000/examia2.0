"use client";

import { useEffect, useState } from "react";
import { textAction } from "@/components/tools/ToolBits";

/**
 * Sends the same questions to a friend: the phone's own share sheet, or the link copied on a
 * computer. Nothing is recorded about who sent it.
 */
export function ShareTen({ url, message, count }: { url: string; message: string; count: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(t);
  }, [copied]);

  const share = async () => {
    if (typeof navigator.share === "function" && window.matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ text: message, url });
      } catch {
        /* closed the sheet */
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Older browsers: a hidden box, selected and copied.
      const box = document.createElement("textarea");
      box.value = url;
      box.setAttribute("readonly", "");
      box.style.cssText = "position:fixed;opacity:0;pointer-events:none";
      document.body.appendChild(box);
      box.select();
      document.execCommand("copy");
      box.remove();
    }
    setCopied(true);
  };

  return (
    <button type="button" onClick={share} className={textAction}>
      <span aria-live="polite">{copied ? "Link copied" : `Send these ${count} to a friend`}</span>
    </button>
  );
}

/** "ten" in a sentence, the number itself for a shorter set. */
export const countWord = (n: number) => (n === 10 ? "ten" : String(n));
