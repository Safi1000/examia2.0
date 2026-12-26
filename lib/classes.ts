"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { supabase } from "@/lib/supabase";
import { DEMO } from "@/lib/demo";
import { keepSame } from "@/lib/same";
import { DEFAULT_SCHEDULE, getSchedule, scheduleLoaded, slotKey, subscribeSchedule, type DaySlot, type Schedule } from "@/lib/timetable";

export * from "@/lib/timetable";

/**
 * Live classes. The weekly timetable is fixed and lives in lib/timetable.ts (change a time
 * here, no database needed). Each day Hamza pastes a Meet link per class in
 * Admin → Classes; students see a Join button from 5 minutes before the start.
 * Join taps fill attendance automatically (see join_class() in the migration).
 */

export interface ClassLink {
  date: string;
  classId: string;
  subjectId: string;
  meetUrl: string | null;
  recordingUrl: string | null;
}
export interface ClassJoin {
  studentId: string;
  date: string;
  classId: string;
  subjectId: string;
  joinedAt: string;
}

// ---- Demo (preview only): kept in this browser ----------------------------
const DEMO_KEY = "ht_demo_class_links";
function demoLinks(): ClassLink[] {
  try {
    return JSON.parse(localStorage.getItem(DEMO_KEY) ?? "[]") as ClassLink[];
  } catch {
    return [];
  }
}

/**
 * Every join between two dates. One read stops at 1,000 rows (about a week of
 * joins in a busy term), so this reads page by page, in a fixed order, until a
 * page comes back short. A failed page fails the whole read.
 */
const JOIN_PAGE = 1000;
async function allJoins(from: string, to: string): Promise<{ data: Record<string, unknown>[] | null; error: { message: string } | null }> {
  const rows: Record<string, unknown>[] = [];
  for (let start = 0; start < 100 * JOIN_PAGE; start += JOIN_PAGE) {
    const r = await supabase()
      .from("class_joins")
      .select("*")
      .gte("on_date", from)
      .lte("on_date", to)
      .order("on_date")
      .order("class_id")
      .order("subject_id")
      .order("student_id")
      .range(start, start + JOIN_PAGE - 1);
    // Asking past the last row can come back as "range not satisfiable": that just means the end.
    if (r.error && start > 0 && /range/i.test(r.error.message)) break;
    if (r.error) return { data: null, error: r.error };
    const got = (r.data as Record<string, unknown>[] | null) ?? [];
    rows.push(...got);
    if (got.length < JOIN_PAGE) break;
  }
  return { data: rows, error: null };
}

/**
 * Links (and, for Hamza, joins) between two dates. Refreshes every minute and
 * when the tab comes back. `ready` is false when the database update hasn't
 * been applied yet, so pages can say so instead of looking broken.
 */
/** `poll`: check every minute (only worth it around class time). */
export function useClassLinks(from: string, to: string, withJoins = false, poll = true) {
  const [links, setLinks] = useState<ClassLink[]>([]);
  const [joins, setJoins] = useState<ClassJoin[]>([]);
  const [ready, setReady] = useState<boolean | null>(null);
  /** True once the joins were really read (a failed read is not "nobody joined"). */
  const [joinsOk, setJoinsOk] = useState(false);

  const load = useCallback(async () => {
    if (DEMO) {
      setLinks(demoLinks().filter((l) => l.date >= from && l.date <= to));
      setReady(true);
      setJoinsOk(withJoins);
      return;
    }
    const sb = supabase();
    const [l, j] = await Promise.all([
      sb.from("class_links").select("*").gte("on_date", from).lte("on_date", to),
      withJoins ? allJoins(from, to) : Promise.resolve({ data: [], error: null }),
    ]);
    if (l.error) {
      setReady(false);
      return;
    }
    setReady(true);
    const nextLinks = (l.data ?? []).map((r) => ({
      date: r.on_date as string,
      classId: r.class_id as string,
      subjectId: r.subject_id as string,
      meetUrl: (r.meet_url as string) ?? null,
      recordingUrl: (r.recording_url as string) ?? null,
    }));
    // Nothing new: the page is left alone.
    setLinks((prev) => keepSame(prev, nextLinks));
    // A failed joins read keeps what was there and says so, rather than showing everyone as not joined.
    setJoinsOk(withJoins && !j.error);
    if (j.error) return;
    const nextJoins = ((j.data as Record<string, unknown>[]) ?? []).map((r) => ({
      studentId: r.student_id as string,
      date: r.on_date as string,
      classId: r.class_id as string,
      subjectId: r.subject_id as string,
      joinedAt: r.joined_at as string,
    }));
    setJoins((prev) => keepSame(prev, nextJoins));
  }, [from, to, withJoins]);

  useEffect(() => {
    // Initial fetch plus a gentle refresh; the effect owns the subscription.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    // Every 20 s, so Join shows up soon after the link is made (no reloading needed).
    // Only while the page is in front: coming back to it reads them at once (onVis).
    const t = poll ? setInterval(() => document.visibilityState === "visible" && void load(), 20_000) : undefined;
    const onVis = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      if (t) clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [load, poll]);

  /** Hamza: save a Meet or recording link (blank clears it). */
  const save = useCallback(
    async (slots: Array<{ date: string; classId: string; subjectId: string }>, field: "meetUrl" | "recordingUrl", value: string | null) => {
      const v = value?.trim() || null;
      const next = (prev: ClassLink[]) => {
        const out = [...prev];
        for (const s of slots) {
          const i = out.findIndex((l) => slotKey(l) === slotKey(s));
          const base = i >= 0 ? out[i] : { ...s, meetUrl: null, recordingUrl: null };
          const row = { ...base, [field]: v };
          if (i >= 0) out[i] = row;
          else out.push(row);
        }
        return out;
      };
      setLinks(next);
      if (DEMO) {
        try {
          localStorage.setItem(DEMO_KEY, JSON.stringify(next(demoLinks())));
        } catch {}
        return true;
      }
      const col = field === "meetUrl" ? "meet_url" : "recording_url";
      const { error } = await supabase()
        .from("class_links")
        .upsert(
          slots.map((s) => ({ on_date: s.date, class_id: s.classId, subject_id: s.subjectId, [col]: v, updated_at: new Date().toISOString() })),
          { onConflict: "on_date,class_id,subject_id" },
        );
      if (error) {
        void load();
        return false;
      }
      return true;
    },
    [load],
  );

  return { links, joins, ready, joinsOk, save, reload: load };
}

/**
 * Student taps Join: records attendance, then returns the Meet link to open.
 * Sent as a "keepalive" request, so it still lands after the page has moved on
 * to Meet: on slow mobile data the Join used to be cut off, and a student who
 * was in class got no mark (then an automatic absent).
 */
export async function joinClass(slot: DaySlot, fallbackUrl: string | null): Promise<string | null> {
  if (DEMO) return fallbackUrl;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const { data: sess } = await supabase().auth.getSession();
  const token = sess.session?.access_token;
  if (!base || !key || !token) return fallbackUrl;
  try {
    const res = await fetch(`${base}/rest/v1/rpc/join_class`, {
      method: "POST",
      keepalive: true,
      headers: { apikey: key, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_class: slot.classId, p_subject: slot.subjectId }),
    });
    if (!res.ok) return fallbackUrl;
    return ((await res.json()) as string | null) ?? fallbackUrl;
  } catch {
    return fallbackUrl;
  }
}


/** The timetable in use; components re-render when Hamza's saved one arrives or changes. */
export function useSchedule(): Schedule {
  return useSyncExternalStore(subscribeSchedule, getSchedule, () => DEFAULT_SCHEDULE);
}

/** True once Hamza's saved timetable has arrived (re-renders when it does), so nothing is saved over it before then. */
export function useScheduleLoaded(): boolean {
  return useSyncExternalStore(subscribeSchedule, scheduleLoaded, () => false);
}
