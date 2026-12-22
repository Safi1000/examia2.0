"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { supabase } from "@/lib/supabase";
import { DEMO } from "@/lib/demo";
import type { Fix } from "@/lib/fix-loop";
import type { FixQuestion } from "@/lib/fix-server";

/** The To do board's side of the fix loop: read when it opens and when the tab comes back, never on a timer. */
type Board = { fixes: Record<string, Fix[]>; questions: Record<string, FixQuestion> };
let board: Board = { fixes: {}, questions: {} };
const EMPTY = board;
const listeners = new Set<() => void>();
const set = (b: Board) => {
  board = b;
  listeners.forEach((l) => l());
};

async function call<T>(body?: unknown): Promise<T> {
  const auth: Record<string, string> = {};
  if (!DEMO) {
    const { data } = await supabase().auth.getSession();
    if (!data.session) throw new Error("You've been signed out. Sign in again.");
    auth.Authorization = `Bearer ${data.session.access_token}`;
  }
  const res = await fetch("/api/admin/fix", body ? { method: "POST", headers: { "Content-Type": "application/json", ...auth }, body: JSON.stringify(body) } : { headers: auth, cache: "no-store" });
  const out = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(out.error || "Couldn't reach the server. Try again.");
  return out;
}

export function useFixBoard(): Board & { failed: boolean } {
  const now = useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), () => board, () => EMPTY);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => void call<Board>().then((b) => (set(b), setFailed(false)), () => setFailed(true)), []);
  useEffect(() => {
    load();
    const back = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [load]);
  return { ...now, failed };
}

export async function answerFix(student: string, test: string, what: { go: number; ok: boolean } | { closed: true }) {
  const { fix } = await call<{ fix: Fix }>({ student, test, ...what });
  set({ ...board, fixes: { ...board.fixes, [student]: (board.fixes[student] ?? []).map((f) => (f.test === test ? fix : f)) } });
  return fix;
}
