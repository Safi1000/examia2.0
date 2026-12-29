"use client";

import { useMemo, useSyncExternalStore } from "react";

/**
 * Where a student is in each 2027 mock, on this device only. Browser storage
 * can be blocked: the mock then still works, and forgets on a reload.
 */
export interface Place {
  /** 40 letters, one per question: "A" to "D", or "." for blank. */
  a: string;
  /** The question on screen, from 0. */
  i: number;
  /** Seconds left, or null when there is no clock. */
  left: number | null;
  /** Handed in and marked. */
  done: boolean;
}

export const QUESTIONS = 40;
const BLANK = ".".repeat(QUESTIONS);
export const freshPlace = (left: number | null): Place => ({ a: BLANK, i: 0, left, done: false });

/** Raise this when the questions of a mock change, so old answers are not marked against new questions. */
const VERSION = 1;
const keyOf = (id: string) => `ht-mock-2027:${VERSION}:${id}`;

const memory = new Map<string, string>();
const listeners = new Set<() => void>();
let blocked = false;

function raw(id: string): string {
  const k = keyOf(id);
  const kept = memory.get(k);
  if (kept !== undefined) return kept;
  let got = "";
  try {
    got = localStorage.getItem(k) ?? "";
  } catch {
    blocked = true;
  }
  memory.set(k, got);
  return got;
}

/** Anything half written or edited by hand is ignored, never shown. */
function parse(s: string): Place | null {
  try {
    const p = JSON.parse(s) as Place;
    const left = p.left === null || (Number.isInteger(p.left) && p.left >= 0);
    if (!new RegExp(`^[A-D.]{${QUESTIONS}}$`).test(p.a) || !Number.isInteger(p.i) || p.i < 0 || p.i >= QUESTIONS || !left) return null;
    return { a: p.a, i: p.i, left: p.left, done: p.done === true };
  } catch {
    return null;
  }
}

export function savePlace(id: string, place: Place | null) {
  const k = keyOf(id);
  const text = place ? JSON.stringify(place) : "";
  memory.set(k, text);
  try {
    if (place) localStorage.setItem(k, text);
    else localStorage.removeItem(k);
    blocked = false;
  } catch {
    blocked = true;
  }
  listeners.forEach((l) => l());
}
export const readPlace = (id: string) => parse(raw(id));

const subscribe = (l: () => void) => {
  listeners.add(l);
  const other = (e: StorageEvent) => {
    if (!e.key) memory.clear();
    if (!e.key || memory.delete(e.key)) l();
  };
  window.addEventListener("storage", other);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", other);
  };
};

/** The saved place, null when the mock is not started, undefined on the server and first paint. */
export function usePlace(id: string): Place | null | undefined {
  const text = useSyncExternalStore(subscribe, () => raw(id), () => undefined);
  return useMemo(() => (text === undefined ? undefined : parse(text)), [text]);
}
export const useBlocked = () => useSyncExternalStore(subscribe, () => blocked, () => false);
