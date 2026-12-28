import { supabase } from "@/lib/supabase";
import { DEMO } from "@/lib/demo";
import { REC_RELAY } from "@/lib/recording-ticket";
import type { ClassPart } from "@/lib/class-parts";

/**
 * The address that plays a recording in the portal's own player. Asked for when
 * a class is opened, and again when it runs out (about 50 minutes). Null means
 * there isn't one: the relay isn't set up, or Google is busy. The player then
 * shows Google's own player, so a class always opens.
 */
export interface Stream {
  src: string;
  ends: number;
}

/** The relay (rec-relay/) is on. Off, every recording plays the old way. */
export const ownPlayer = () => DEMO || !!REC_RELAY;

/** The parts of a class (topic names and times), or none. Never holds up the video. */
export async function askParts(key: string): Promise<ClassPart[]> {
  if (DEMO)
    return [
      { s: 0, label: "Where a firm makes the most profit" },
      { s: 64, label: "Marginal cost and marginal revenue" },
      { s: 141, label: "When MR is above MC" },
      { s: 216, label: "Drawing it in the exam" },
    ];
  try {
    const { data } = await supabase().auth.getSession();
    const res = await fetch(`/api/recordings/parts?key=${encodeURIComponent(key)}`, {
      headers: { Authorization: `Bearer ${data.session?.access_token ?? ""}` },
      signal: AbortSignal.timeout(20_000),
    });
    const j = (await res.json()) as { parts?: unknown };
    return Array.isArray(j.parts) ? j.parts.filter((p): p is ClassPart => typeof p?.s === "number" && typeof p?.label === "string") : [];
  } catch {
    return [];
  }
}

export async function askStream(key: string, signal?: AbortSignal): Promise<Stream | null> {
  // The demo plays one sample class kept on the developer's computer (never uploaded).
  // With rec-relay/watch-bench.ts running, `localStorage["ht-bench"]` sends it through the real relay code instead.
  if (DEMO) {
    const bench = window.localStorage.getItem("ht-bench");
    return { src: bench ? await (await fetch(bench)).text() : "/demo/class.mp4", ends: Date.now() + 3_600_000 };
  }
  if (!ownPlayer()) return null;
  try {
    const { data } = await supabase().auth.getSession();
    const res = await fetch("/api/recordings/stream", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token ?? ""}` },
      body: JSON.stringify({ key }),
      signal: signal ?? AbortSignal.timeout(12_000),
    });
    if (!res.ok) return null;
    const j = (await res.json()) as Partial<Stream>;
    return typeof j.src === "string" && typeof j.ends === "number" ? { src: j.src, ends: j.ends } : null;
  } catch {
    return null;
  }
}
