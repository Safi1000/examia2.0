"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { track, waTextLink } from "@/lib/landing";
import { CRASH_COURSE, FREE_CLASS_AT } from "@/lib/crash-course";

/**
 * The moving parts of the two crash course pages (app/crash-course): the one gold
 * button, the bar that keeps it in reach on a phone, and the class time on the
 * visitor's own clock.
 *
 * What Meta hears (components/MetaPixel.tsx loads at once on these pages):
 *   PageView     when a page opens, and ViewContent for the course page
 *   Lead         the first time a visitor opens WhatsApp from the course page
 * A second tap in the same visit is a plain custom event, so one student tapping
 * twice is not two leads. So is a tap on the details page: people get there after
 * Meta's own form, which has counted them already. Nothing they type is ever sent.
 */
const SENT = "ht-crash-lead";

function tapped(from: string, lead: boolean) {
  const props = { ...CRASH_COURSE, from: `crash-course:${from}` };
  if (!lead) return track("crash_course_details_whatsapp", props);
  let again = false;
  try {
    again = sessionStorage.getItem(SENT) === "1";
    sessionStorage.setItem(SENT, "1");
  } catch {
    // Private mode: every tap counts as the first.
  }
  if (again) track("crash_course_whatsapp_again", props);
  else track("whatsapp_click", props, `lead-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);
}

const never = () => () => {};
const clock = (zone?: string) => new Date(FREE_CLASS_AT).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: zone }).replace(/\s/g, " ");

/** The free class on the visitor's own clock, or "" in Pakistan and until the page wakes up. */
function useMyTime(): string {
  return useSyncExternalStore(
    never,
    () => {
      try {
        const mine = clock();
        return mine === clock("Asia/Karachi") ? "" : mine;
      } catch {
        return "";
      }
    },
    () => "",
  );
}

export function CrashLink({
  message,
  from,
  lead = true,
  className,
  children,
}: {
  /** The WhatsApp message, typed in for them. {time} becomes the free class time. */
  message: string;
  /** Which button it was, for the count only. */
  from: string;
  /** False where Meta has counted this person already. */
  lead?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const mine = useMyTime();
  const text = message.replace("{time}", `3:00 PM Pakistan time${mine ? ` (${mine} for me)` : ""}`);
  return (
    <a href={waTextLink(text)} target="_blank" rel="noopener noreferrer" onClick={() => tapped(from, lead)} className={className}>
      {children}
    </a>
  );
}

const focus = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";
const gold = `inline-flex items-center justify-center rounded-full bg-gold font-semibold text-band-b transition-[background-color,transform] duration-200 ease-[var(--ease-out)] hover:bg-gold-hover active:scale-[0.98] active:bg-[#f0b444] motion-reduce:active:scale-100 ${focus}`;

/** The gold button. `data-crash-cta` tells the phone bar that a button is already on screen. */
export function CrashButton({ message, from, lead, children }: { message: string; from: string; lead?: boolean; children: ReactNode }) {
  return (
    <span data-crash-cta className="block sm:inline-block">
      <CrashLink message={message} from={from} lead={lead} className={`${gold} min-h-14 w-full px-9 text-lg sm:w-auto`}>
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

/** "3:00 PM", large, in Pakistan's time or the visitor's own. */
export function MyClassTime() {
  const mine = useMyTime();
  return (
    <p className="text-[4rem] font-bold leading-none tracking-[-0.04em] tabular-nums text-ink md:text-[6rem]">
      {mine || "3:00 PM"}
      <span className="mt-3 block text-lg font-normal tracking-normal text-body">{mine ? "your time. That is 3:00 PM in Pakistan." : "Pakistan time"}</span>
    </p>
  );
}
