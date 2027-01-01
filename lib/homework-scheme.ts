"use client";

import { useEffect, useSyncExternalStore } from "react";
import { supabase } from "@/lib/supabase";
import { DEMO } from "@/lib/demo";
import { idsInText } from "@/lib/paper-builder";
import type { Assignment } from "@/types";

/** Browser side of a homework's mark scheme (app/api/admin/homework-scheme). Console only, never a student page. */
const PATH = "/api/admin/homework-scheme";
export const SCHEME_MAX = 4 * 1024 * 1024;

/** The homework known to have one; null until the server has said. */
let have: ReadonlySet<string> | null = null;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));
const setHave = (next: Iterable<string>) => {
  have = new Set(next);
  listeners.forEach((l) => l());
};
// Each file once for the whole session: the next hand-in has it at once.
const files = new Map<string, Promise<Blob | null>>();
const demoFiles = new Map<string, Blob>();

async function call(query: string, init: RequestInit = {}): Promise<Response> {
  let { data } = await supabase().auth.getSession();
  if (!data.session) ({ data } = await supabase().auth.refreshSession());
  if (!data.session) throw new Error("You've been signed out. Sign in again.");
  return fetch(PATH + query, { ...init, cache: "no-store", headers: { ...init.headers, Authorization: `Bearer ${data.session.access_token}` } });
}
const problem = async (res: Response, otherwise: string) => ((await res.json().catch(() => ({}))) as { error?: string }).error || otherwise;

let asking = false;
async function loadHave() {
  if (have || asking) return;
  if (DEMO) return setHave(demoFiles.keys());
  asking = true;
  try {
    const res = await call("");
    if (res.ok) setHave([...((await res.json()) as { ids: string[] }).ids, ...(have ?? [])]);
  } catch {
    // Not known: nothing is said about it. The next visit asks again.
  } finally {
    asking = false;
  }
}

/** Which homework has its own mark scheme, or null while that isn't known. */
export function useSchemes(): ReadonlySet<string> | null {
  const now = useSyncExternalStore(subscribe, () => have, () => null);
  useEffect(() => void loadHave(), []);
  return now;
}

export function schemeFile(id: string): Promise<Blob | null> {
  const going = files.get(id);
  if (going) return going;
  const job = (async () => {
    if (DEMO) return demoFiles.get(id) ?? null;
    const res = await call(`?id=${encodeURIComponent(id)}`);
    if (res.ok) return res.blob();
    if (res.status === 404) return null;
    throw new Error("scheme");
  })();
  files.set(id, job);
  return job;
}
export const forgetScheme = (id: string) => void files.delete(id);

/** A PDF picked here, or another homework's (its id). */
export type Scheme = File | string;
export async function saveScheme(id: string, scheme: Scheme): Promise<void> {
  if (DEMO) {
    const file = typeof scheme === "string" ? demoFiles.get(scheme) : scheme;
    if (file) demoFiles.set(id, file);
  } else {
    const res = typeof scheme === "string"
      ? await call(`?id=${encodeURIComponent(id)}&from=${encodeURIComponent(scheme)}`, { method: "PUT" })
      : await call(`?id=${encodeURIComponent(id)}`, { method: "PUT", body: scheme, headers: { "Content-Type": "application/pdf" } });
    if (!res.ok) throw new Error(await problem(res, "The mark scheme didn't save. Try again."));
  }
  files.delete(id);
  // Not read yet: the full list comes from the server, this one in it.
  if (have) setHave([...have, id]);
  else void loadHave();
}

/** Why this file can't be a mark scheme, or "". */
export const schemeProblem = (f: File) => (f.type !== "application/pdf" ? "The mark scheme has to be a PDF." : f.size > SCHEME_MAX ? "That PDF is over 4 MB. Save a smaller copy and try again." : "");

/** Past paper homework needs none of its own: Cambridge's mark scheme opens for each question. */
export const hasPapers = (a: Pick<Assignment, "instructions">) => idsInText(a.instructions).length > 0;
