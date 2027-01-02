"use client";

import { useEffect, useState, type ReactNode } from "react";
import { track, waTextLink } from "@/lib/landing";
import { CRASH_COURSE } from "@/lib/crash-course";

/**
 * The moving parts of the crash course page (app/crash-course/igcse-accounting):
 * the one gold button, and the bar that keeps it in reach on a phone.
 *
 * What Meta hears (components/MetaPixel.tsx loads at once on this page):
 *   PageView and ViewContent  when the page opens
 *   Lead                      the first time a visitor opens WhatsApp from here
 * A second tap in the same visit is sent as a plain custom event, so one student
 * tapping twice is not counted as two leads. Nothing they type is ever sent.
 */
const SENT = "ht-crash-lead";

function tapped(from: string) {
  let again = false;
  try {
    again = sessionStorage.getItem(SENT) === "1";
    sessionStorage.setItem(SENT, "1");
  } catch {
    // Private mode: every tap counts as the first.
  }
  const props = { ...CRASH_COURSE, from: `crash-course:${from}` };
  if (again) track("crash_course_whatsapp_again", props);
  else track("whatsapp_click", props, `lead-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);
}

export function CrashLink({
  message,
  from,
  className,
  children,
}: {
  /** The WhatsApp message, typed in for them. */
  message: string;
  /** Which button it was, for the count only. */
  from: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <a href={waTextLink(message)} target="_blank" rel="noopener noreferrer" onClick={() => tapped(from)} className={className}>
      {children}
    </a>
  );
}

const gold =
  "inline-flex items-center justify-center rounded-full bg-gold font-semibold text-band-b transition-[background-color,transform] duration-200 ease-[var(--ease-out)] hover:bg-gold-hover active:scale-[0.98] active:bg-[#f0b444] motion-reduce:active:scale-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

/** The gold button. `data-crash-cta` tells the phone bar that a button is already on screen. */
export function CrashButton({ message, from, children }: { message: string; from: string; children: ReactNode }) {
  return (
    <span data-crash-cta className="block sm:inline-block">
      <CrashLink message={message} from={from} className={`${gold} min-h-14 w-full px-9 text-lg sm:w-auto`}>
        {children}
      </CrashLink>
    </span>
  );
}

export function CrashHeaderButton({ message, children }: { message: string; children: ReactNode }) {
  return (
    <CrashLink message={message} from="header" className={`${gold} min-h-12 px-6 text-base max-[899px]:hidden`}>
      {children}
    </CrashLink>
  );
}

/** Phones: the same button at the bottom of the screen whenever no other one is in view. */
export function CrashBar({ message, note, children }: { message: string; note: string; children: ReactNode }) {
  const [on, setOn] = useState(false);

  useEffect(() => {
    const check = () => {
      const vh = window.innerHeight;
      const seen = Array.from(document.querySelectorAll<HTMLElement>("[data-crash-cta]")).some((b) => {
        const r = b.getBoundingClientRect();
        return r.bottom > 0 && r.top < vh;
      });
      setOn(!seen && window.scrollY > 200);
    };
    let timer = 0;
    const onScroll = () => {
      if (timer) return;
      timer = window.setTimeout(() => {
        timer = 0;
        check();
      }, 80);
    };
    check();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <div className="cc-bar" data-on={on ? "" : undefined} inert={!on}>
      <span className="min-w-0 text-[15px] leading-snug text-body">{note}</span>
      <CrashLink message={message} from="phone-bar" className={`${gold} min-h-12 shrink-0 whitespace-nowrap px-5 text-base`}>
        {children}
      </CrashLink>
    </div>
  );
}
