"use client";

import { useSyncExternalStore } from "react";
import { TrackedLink } from "@/components/landing/TrackedLink";
import { waTextLink } from "@/lib/landing";
import { START_WORDS, startPhase, type StartPhase } from "@/lib/next-start";

const never = () => () => {};
const now = () => startPhase(Date.now());
const atFirst = (): StartPhase => "open";

/**
 * The words change by themselves after the free class and again on the first day,
 * even on pages built weeks earlier. The first render always says "open", so the
 * built page and the visitor's first paint agree.
 */
export function useStartPhase(): StartPhase {
  return useSyncExternalStore(never, now, atFirst);
}

export function StartWords({ kind }: { kind: "line" | "short" | "title" | "body" | "foot" }) {
  return <>{START_WORDS[kind][useStartPhase()]}</>;
}

/** WhatsApp with the message already typed. Shows the button words unless given its own. */
export function StartLink({ from, className, children }: { from: string; className: string; children?: string }) {
  const phase = useStartPhase();
  return (
    <TrackedLink href={waTextLink(START_WORDS.message[phase])} props={{ from, subject: "Accounting", level: "O Level / IGCSE" }} className={className}>
      {children ?? START_WORDS.button[phase]}
    </TrackedLink>
  );
}
