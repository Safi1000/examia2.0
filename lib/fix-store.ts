"use client";

import { useEffect, useSyncExternalStore } from "react";
import { supabase } from "@/lib/supabase";
import { DEMO } from "@/lib/demo";
import type { Fix } from "@/lib/fix-loop";
import type { FixQuestion } from "@/lib/fix-server";

/** Browser side of the student's fix loop: one shared copy, read when Home or a result opens, never on a timer. */
type State = { fixes: Fix[]; /** Result by result: its fix, or null when there is nothing to fix. */ byTest: Record<string, Fix | null>; at: number };
let state: State = { fixes: [], byTest: {}, at: 0 };
const EMPTY = state;
const listeners = new Set<() => void>();
const set = (n: Partial<State>) => {
  state = { ...state, ...n };
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));

async function call<T>(path: string, body?: unknown): Promise<T> {
  const auth: Record<string, string> = {};
  if (!DEMO) {
    const { data } = await supabase().auth.getSession();
    if (!data.session) throw new Error("You've been signed out. Sign in again.");
    auth.Authorization = `Bearer ${data.session.access_token}`;
  }
  const res = await fetch(`/api/fix${path}`, body ? { method: "POST", headers: { "Content-Type": "application/json", ...auth }, body: JSON.stringify(body) } : { headers: auth, cache: "no-store" });
  const out = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(out.error || "Couldn't reach the server. Check your internet and try again.");
  return out;
}

/** A fix as it now stands, everywhere it shows. */
const keep = (f: Fix, test = f.test) =>
  set({ fixes: [f, ...state.fixes.filter((x) => x.test !== f.test && !f.also?.includes(x.test))], byTest: { ...state.byTest, [test]: f, [f.test]: f } });

let asking = false;
/** Every topic being fixed, for Home. Read again after five minutes away. */
export function useFixes(): Fix[] {
  const now = useSyncExternalStore(subscribe, () => state, () => EMPTY);
  useEffect(() => {
    if (asking || Date.now() - state.at < 300_000) return;
    asking = true;
    // Home is complete without it: a failed read simply shows nothing.
    void call<{ fixes: Fix[] }>("").then((r) => set({ fixes: r.fixes, at: Date.now() }), () => {}).finally(() => (asking = false));
  }, []);
  return now.fixes;
}

/** The fix for one result: undefined while it is being worked out, null when there is none. */
export function useFixFor(test: string | null): Fix | null | undefined {
  const now = useSyncExternalStore(subscribe, () => state, () => EMPTY);
  useEffect(() => {
    if (!test || test in state.byTest) return;
    let late = false;
    const none = () => !(test in state.byTest) && set({ byTest: { ...state.byTest, [test]: null } });
    // A slow answer never holds the page: the usual ending shows instead.
    const timer = setTimeout(() => ((late = true), none()), 6000);
    void call<{ fix: Fix | null }>(`?test=${encodeURIComponent(test)}`)
      .then((r) => (late ? undefined : r.fix ? keep(r.fix, test) : none()), none)
      .finally(() => clearTimeout(timer));
  }, [test]);
  return test ? now.byTest[test] : null;
}

export async function loadGo(test: string): Promise<{ fix: Fix; questions: FixQuestion[] }> {
  const r = await call<{ fix: Fix | null; questions: FixQuestion[] }>(`?test=${encodeURIComponent(test)}&go=1`);
  if (!r.fix || !r.questions.length) throw new Error("These questions aren't open right now.");
  return { fix: r.fix, questions: r.questions };
}

/** Saves a finished go. The caller shows it with `showGo` when its own score has been read. */
export const sendGo = (test: string, go: number, done: { picks?: string[]; photos?: string[] }) => call<{ fix: Fix }>("", { test, go, ...done }).then((r) => r.fix);
export const showGo = (f: Fix) => keep(f);
