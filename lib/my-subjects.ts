"use client";

import { useSyncExternalStore } from "react";
import { MY_SUBJECTS } from "@/lib/my-subjects-list";

/**
 * The subjects a visitor picked, or else the last few they opened, kept on their
 * own device only. Storage can be blocked (private mode), so every read and
 * write is guarded and the pages still work for that visit.
 */
interface Kept {
  /** Chosen on /my-subjects. Null until they choose. */
  picked: string[] | null;
  /** Code, and when a page of it was last opened. */
  seen: Record<string, number>;
}
const KEY = "ht-my-subjects";
const EMPTY: Kept = { picked: null, seen: {} };
const NONE: MySubjectsNow = { codes: [], last: null, picked: false, ready: false };
/** How many opened subjects are shown to someone who has not chosen. */
const LAST = 3;

export interface MySubjectsNow {
  /** Past paper codes, best first. */
  codes: string[];
  /** The one they opened last, or else the first they chose. */
  last: string | null;
  /** They chose these themselves. */
  picked: boolean;
  /** False until the device has been read. */
  ready: boolean;
}

const listeners = new Set<() => void>();
let kept: Kept | null = null;
let now: MySubjectsNow | null = null;
const real = (c: unknown): c is string => typeof c === "string" && MY_SUBJECTS.some((s) => s.code === c);

function read(): Kept {
  if (kept) return kept;
  kept = EMPTY;
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (v && typeof v === "object") {
      const seen = v.seen && typeof v.seen === "object" ? Object.fromEntries(Object.entries(v.seen as Record<string, unknown>).filter((x): x is [string, number] => real(x[0]) && typeof x[1] === "number")) : {};
      kept = { picked: Array.isArray(v.picked) ? [...new Set<string>(v.picked.filter(real))] : null, seen };
    }
  } catch {
    // Blocked or broken storage reads as empty.
  }
  return kept;
}

function current(): MySubjectsNow {
  if (now) return now;
  const { picked, seen } = read();
  const codes = picked?.length
    ? picked
    : Object.entries(seen)
        .sort((a, b) => b[1] - a[1])
        .slice(0, LAST)
        .map(([c]) => c);
  const last = Object.entries(seen).sort((a, b) => b[1] - a[1])[0]?.[0] ?? codes[0] ?? null;
  return (now = { codes, last, picked: !!picked?.length, ready: true });
}

function save(next: Kept) {
  kept = next;
  now = null;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // It still counts for this visit.
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY && e.key !== null) return;
    kept = null;
    now = null;
    l();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
};

/** Empty on the server and in the first paint. */
export const useMySubjects = (): MySubjectsNow => useSyncExternalStore(subscribe, current, () => NONE);

/** A page about one syllabus was opened. */
export function sawSubject(code: string) {
  const k = read();
  save({ ...k, seen: { ...k.seen, [code]: Date.now() } });
}
/** An empty choice goes back to the last subjects opened. */
export function pickSubjects(codes: string[]) {
  const k = read();
  const { last } = current();
  // The menu opens the last subject used. When that one is not among their choices, their first choice counts as the last used.
  const seen = codes.length && !(last && codes.includes(last)) ? { ...k.seen, [codes[0]]: Date.now() } : k.seen;
  save({ ...k, seen, picked: codes.length ? codes : null });
}
export const clearSubjects = () => save(EMPTY);
