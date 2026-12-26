"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { DEMO } from "@/lib/demo";
import { keepSame } from "@/lib/same";
import { useDatabase } from "@/lib/data/store";
import type { Database } from "@/lib/data/seed";
import { addDays, levelOf, pkDate, slotKey, slotsForStudent, subjectOf } from "@/lib/timetable";
import { missedCloses, missedDates, missedOf } from "@/lib/missed-class";
import { joinedMs } from "@/lib/data/selectors";
import { CATCH_UP_HOURS, GROUP_DEFAULT, cleanAccess, noAccess, splitKey, studentView, tidyStudent, viewOf, type AccessFile, type AccessView, type GroupAccess } from "@/lib/recording-access";
import { inPersonIds } from "@/lib/in-person";
import { demoChaptersView } from "@/lib/class-chapters-client";

/**
 * The browser side of recordings beyond the last few days: every recording so
 * far (read in pages from class_links), and who may open what right now (from
 * app/api/recordings). In the demo everything is kept in this browser and no
 * server route is ever called.
 */

export interface RecordingRow {
  key: string;
  date: string;
  classId: string;
  subjectId: string;
  url: string;
}

async function authHeader(): Promise<Record<string, string>> {
  const { data } = await supabase().auth.getSession();
  return { Authorization: `Bearer ${data.session?.access_token ?? ""}` };
}

// ---- Demo (preview only) -------------------------------------------------------
const DEMO_LINKS = "ht_demo_class_links";
const DEMO_ACCESS = "ht_demo_recording_access";

/** Sample recordings for every weekday class of the last six weeks, plus any saved in the demo. */
function demoRows(db: Pick<Database, "classes" | "subjects">, nowMs: number): RecordingRow[] {
  const today = pkDate(nowMs);
  const out = new Map<string, RecordingRow>();
  const levels = db.classes.filter((c) => levelOf(c));
  const subjects = db.subjects.filter((s) => subjectOf(s));
  for (let back = 1; back <= 42; back++) {
    const date = addDays(today, -back);
    const wd = new Date(`${date}T12:00:00+05:00`).getUTCDay();
    if (wd === 0 || wd === 6) continue;
    for (const c of levels)
      for (const s of subjects) {
        const key = slotKey({ date, classId: c.id, subjectId: s.id });
        out.set(key, { key, date, classId: c.id, subjectId: s.id, url: `https://drive.google.com/file/d/demo-${date.replace(/-/g, "")}-${c.id}-${s.id}/view` });
      }
  }
  try {
    const saved = JSON.parse(localStorage.getItem(DEMO_LINKS) ?? "[]") as Array<{ date: string; classId: string; subjectId: string; recordingUrl: string | null }>;
    for (const l of saved) {
      const key = slotKey(l);
      if (l.recordingUrl) out.set(key, { key, date: l.date, classId: l.classId, subjectId: l.subjectId, url: l.recordingUrl });
      else out.delete(key);
    }
  } catch {}
  return [...out.values()].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

/** The demo's saved state, or a sample catch-up window that is running. */
function demoAccess(nowMs: number): AccessFile {
  try {
    const raw = localStorage.getItem(DEMO_ACCESS);
    if (raw) return cleanAccess(JSON.parse(raw));
  } catch {}
  return {
    ...cleanAccess(null),
    catchUp: { startedAt: nowMs - 18 * 3_600_000, endsAt: nowMs + 30 * 3_600_000, upTo: pkDate(nowMs), total: 0, todo: [], failed: {} },
    refreshedAt: nowMs - 34 * 86_400_000,
  };
}
function saveDemoAccess(a: AccessFile) {
  try {
    localStorage.setItem(DEMO_ACCESS, JSON.stringify(a));
  } catch {}
}

// ---- Every recording so far ---------------------------------------------------

/**
 * Every class_links row that has a recording, newest first, read 1,000 at a
 * time. A student only gets rows for their own levels (the database allows
 * nothing else). `enabled` false skips the read.
 */
export function useRecordingRows(enabled = true) {
  const db = useDatabase();
  const [rows, setRows] = useState<RecordingRow[]>([]);
  const [ready, setReady] = useState<boolean | null>(null);
  const load = useCallback(async () => {
    if (!enabled) return;
    if (DEMO) {
      setRows(demoRows(db, Date.now()));
      setReady(true);
      return;
    }
    const out: RecordingRow[] = [];
    for (let from = 0; from < 50_000; from += 1000) {
      const { data, error } = await supabase()
        .from("class_links")
        .select("on_date,class_id,subject_id,recording_url")
        .not("recording_url", "is", null)
        .order("on_date", { ascending: false })
        .order("class_id")
        .order("subject_id")
        .range(from, from + 999);
      if (error) {
        setReady(false);
        return;
      }
      for (const r of data ?? []) {
        const s = { date: r.on_date as string, classId: r.class_id as string, subjectId: r.subject_id as string };
        out.push({ key: slotKey(s), ...s, url: r.recording_url as string });
      }
      if ((data ?? []).length < 1000) break;
    }
    setRows(out);
    setReady(true);
  }, [enabled, db]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);
  return { rows, ready, reload: load };
}

// ---- Teacher: open and closed state, and the actions ----------------------------

export interface TeacherAccess {
  ready: boolean;
  google?: boolean;
  view: AccessView;
  catchUp: { startedAt: number; endsAt: number; upTo: string; from?: string | null; total: number; waiting: number; failed: Array<{ key: string; why: string }> } | null;
  lastCatchUp: { startedAt: number; endsAt: number; opened: number; failed: number } | null;
  shared: string[];
  stuck: string[];
  refreshedAt: number | null;
  /** Per student: recordings switched off, and their own catch-up. */
  students: Record<string, StudentState>;
  /** The two switches for every in-person student at once. */
  group: GroupAccess;
}
export interface StudentState {
  off: boolean;
  /** Recordings on by name (beats "off for all in-person students"). */
  recOn?: boolean;
  /** Live classes by name; unset = follows the in-person setting. */
  live?: boolean;
  run: { endsAt: number; from?: string | null; total: number; waiting: number; failed: number } | null;
}
export type ActBody = { key?: string; keys?: string[]; hours?: number; /** Only the last few days' classes; 0 or unset = every past recording. */ days?: number; studentId?: string; on?: boolean; kind?: "live" | "rec"; inPerson?: string[] };
export type TeacherResult = TeacherAccess & {
  closing?: number;
  closed?: boolean;
  /** Delete: the file went to Drive's bin (false: only the portal link was removed). */
  binned?: boolean;
  /** Deleted for one class only: another class taught with it still uses the video. */
  kept?: boolean;
  /** The main recordings folder in Drive. */
  folderUrl?: string;
  refreshed?: number;
  skipped?: number;
  failed?: Array<{ key: string; why: string }>;
  left?: string[];
  /** After a change of Google account: what is still in the old one. */
  move?: { email: string | null; toMove: number; freeBytes: number | null };
  moved?: number;
  moveLeft?: number;
  error?: string;
};

function teacherOf(a: AccessFile, nowMs: number): TeacherAccess {
  const c = a.catchUp && a.catchUp.endsAt > nowMs ? a.catchUp : null;
  return {
    ready: true,
    google: true,
    view: viewOf(a, nowMs),
    catchUp: c ? { startedAt: c.startedAt, endsAt: c.endsAt, upTo: c.upTo, from: c.from ?? null, total: c.total, waiting: c.todo.length, failed: Object.entries(c.failed).map(([key, v]) => ({ key, why: v.why })) } : null,
    lastCatchUp: a.lastCatchUp ?? null,
    shared: Object.keys(a.shared),
    stuck: [],
    refreshedAt: a.refreshedAt,
    group: a.group,
    students: Object.fromEntries(
      Object.entries(a.students).map(([id, s]) => {
        const r = s.run && s.run.endsAt > nowMs ? s.run : null;
        return [id, { off: !!s.off, recOn: !!s.recOn, ...(typeof s.live === "boolean" ? { live: s.live } : {}), run: r ? { endsAt: r.endsAt, from: r.from ?? null, total: r.keys.length, waiting: r.todo.length, failed: Object.keys(r.failed).length } : null }];
      }),
    ),
  };
}

/** The demo's pretend server: same answers, nothing leaves the browser. */
function demoAct(action: string, body: ActBody, total: number): TeacherResult {
  const now = Date.now();
  const a = demoAccess(now);
  if (a.catchUp && a.catchUp.endsAt <= now) {
    a.lastCatchUp = { startedAt: a.catchUp.startedAt, endsAt: a.catchUp.endsAt, opened: a.catchUp.total, failed: 0 };
    a.catchUp = null;
  }
  const extra: Partial<TeacherResult> = {};
  const reach = body.days ? { from: addDays(pkDate(now), -body.days) } : {};
  if (action === "catchup-start" && !a.catchUp) {
    a.catchUp = { startedAt: now, endsAt: now + (body.hours ?? CATCH_UP_HOURS) * 3_600_000, upTo: pkDate(now), ...reach, total, todo: [], failed: {} };
    for (const [k, v] of Object.entries(a.overrides)) if (v === 0) delete a.overrides[k];
  }
  if (action === "catchup-close" && a.catchUp) {
    a.lastCatchUp = { startedAt: a.catchUp.startedAt, endsAt: now, opened: a.catchUp.total, failed: 0 };
    a.catchUp = null;
    extra.closing = 0;
  }
  if (action === "open" && body.key) a.overrides[body.key] = now + CATCH_UP_HOURS * 3_600_000;
  if (action === "close" && body.key) {
    a.overrides[body.key] = 0;
    extra.closed = true;
  }
  const sid = body.studentId;
  if (sid && action === "student-set") {
    const s = a.students[sid] ?? {};
    if (body.on) {
      delete s.off;
      s.recOn = true;
    } else {
      s.off = true;
      delete s.recOn;
      delete s.run;
    }
    tidyStudent(a, sid, s);
  }
  if (sid && action === "student-live" && typeof body.on === "boolean") tidyStudent(a, sid, { ...(a.students[sid] ?? {}), live: body.on });
  if (action === "group-set" && body.kind && typeof body.on === "boolean") {
    a.group = { ...a.group, [body.kind]: body.on };
    for (const id of body.inPerson ?? []) {
      const s = a.students[id];
      if (!s) continue;
      if (body.kind === "live") delete s.live;
      else {
        delete s.off;
        delete s.recOn;
      }
      tidyStudent(a, id, s);
    }
  }
  if (sid && action === "student-open") a.students[sid] = { ...(typeof a.students[sid]?.live === "boolean" ? { live: a.students[sid].live } : {}), recOn: true, run: { startedAt: now, endsAt: now + (body.hours ?? CATCH_UP_HOURS) * 3_600_000, upTo: pkDate(now), ...reach, keys: Array.from({ length: total }, (_, i) => `demo-${i}`), todo: [], failed: {} } };
  if (sid && action === "student-close" && a.students[sid]) {
    delete a.students[sid].run;
    tidyStudent(a, sid, a.students[sid]);
    extra.closing = 0;
  }
  if (action === "delete") extra.binned = true;
  if (action === "folder") extra.folderUrl = "https://drive.google.com/drive/my-drive";
  if (action === "refresh") {
    a.refreshedAt = now;
    Object.assign(extra, { refreshed: body.keys?.length ?? 0, skipped: 0, failed: [], left: [] });
  }
  saveDemoAccess(a);
  return { ...teacherOf(a, now), ...extra };
}

/** Hamza's Recordings page: the state, and `act` for every button (returns the server's answer). */
export function useTeacherAccess() {
  const [state, setState] = useState<TeacherAccess | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (DEMO) {
      setState(teacherOf(demoAccess(Date.now()), Date.now()));
      return;
    }
    try {
      const res = await fetch("/api/recordings", { headers: await authHeader(), cache: "no-store" });
      const j = (await res.json()) as TeacherAccess & { error?: string };
      if (!res.ok) throw new Error(j.error ?? "Couldn't load");
      setState((prev) => keepSame(prev, j));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load");
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    // Only while the page is in front, and straight away on coming back to it.
    const onVis = () => document.visibilityState === "visible" && void load();
    const t = setInterval(onVis, 60_000);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [load]);

  /** One button press. `total` is only used by the demo. */
  const act = useCallback(async (action: string, body: ActBody = {}, total = 0): Promise<TeacherResult> => {
    if (DEMO) {
      const r = demoAct(action, body, total);
      setState(r);
      return r;
    }
    try {
      const res = await fetch("/api/recordings", {
        method: "POST",
        headers: { ...(await authHeader()), "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...body }),
      });
      const j = (await res.json().catch(() => ({}))) as TeacherResult;
      if (!res.ok) return { ...(state ?? emptyTeacher), error: j.error ?? "Something went wrong. Try again." };
      setState(j);
      return j;
    } catch {
      return { ...(state ?? emptyTeacher), error: "No connection. Check the internet and try again." };
    }
  }, [state]);

  return { state, error, reload: load, act };
}

const emptyTeacher: TeacherAccess = { ready: false, view: noAccess, catchUp: null, lastCatchUp: null, shared: [], stuck: [], refreshedAt: null, students: {}, group: GROUP_DEFAULT };

// ---- Student: is a window open for me? ------------------------------------------

/** The student's own part of the open and closed state (refreshed every few minutes). */
/** The last "live classes off" answer, kept on this device so Join never shows for a moment while the fresh answer loads. */
const LIVE_KEY = "ht_live_off";
const rememberLive = (studentId: string | null | undefined, live: boolean) => {
  try {
    if (!studentId) return;
    if (live) localStorage.removeItem(LIVE_KEY);
    else localStorage.setItem(LIVE_KEY, studentId);
  } catch {}
};

export function useStudentAccess(studentId?: string | null): AccessView {
  const [view, setView] = useState<AccessView>(noAccess);
  // Read after the first paint (never during it, so the server and the browser draw the same page).
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (studentId && localStorage.getItem(LIVE_KEY) === studentId) setView((v) => (v === noAccess ? { ...noAccess, live: false } : v));
    } catch {}
  }, [studentId]);
  const db = useDatabase();
  // Demo only: the sample data's own in-person tags (a real student can't read them; the server decides).
  const demoInPerson = DEMO && !!studentId && inPersonIds(db).has(studentId);
  const load = useCallback(async () => {
    if (DEMO) {
      const now = Date.now();
      const a = demoAccess(now);
      const mine = studentId ? studentView(a, studentId, now, demoInPerson) : {};
      // The preview has no Join taps: whatever the sample register doesn't mark present was missed.
      const st = db.students.find((s) => s.id === studentId);
      const present = new Set(db.attendanceDays.filter((d) => d.studentId === studentId && d.status !== "absent").map((d) => `${d.classId ?? ""}|${d.date}`));
      const missed = st && !demoInPerson ? missedOf(missedDates(now).flatMap((d) => slotsForStudent(db, st, d)), { joined: new Set(), present, since: joinedMs(st) }, now).filter((s) => a.overrides[slotKey(s)] !== 0) : [];
      const base = viewOf(a, now);
      setView({ ...base, ...mine, overrides: { ...base.overrides, ...Object.fromEntries(missed.map((s) => [slotKey(s), missedCloses(s.endMs)])) }, missed: missed.map(slotKey), chapters: demoChaptersView(db, db.classes.map((c) => c.id)) });
      rememberLive(studentId, mine.live !== false);
      return;
    }
    try {
      const res = await fetch("/api/recordings/student", { headers: await authHeader(), cache: "no-store" });
      if (!res.ok) {
        // No answer: keep what we knew about live classes. With nothing known, Join stays (never lock a student out on a blip).
        setView((v) => ({ ...noAccess, live: v.live ?? true }));
        return;
      }
      const j = (await res.json()) as AccessView;
      const next: AccessView = { catchUpUntil: j.catchUpUntil ?? null, upTo: j.upTo ?? null, from: j.from ?? null, overrides: j.overrides ?? {}, hidden: j.hidden ?? [], own: j.own ?? null, off: !!j.off, live: j.live !== false, missed: j.missed ?? [], chapters: j.chapters };
      setView((prev) => keepSame(prev, next));
      rememberLive(studentId, j.live !== false);
    } catch {
      setView((v) => (v.live === undefined ? { ...v, live: true } : v));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentId, demoInPerson]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    const onVis = () => document.visibilityState === "visible" && void load();
    const t = setInterval(onVis, 5 * 60_000);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [load]);
  return view;
}

/** True when any window or single opening could show this student an older recording. */
export const anythingOpen = (v: AccessView, nowMs: number) =>
  !v.off && ((!!v.catchUpUntil && v.catchUpUntil > nowMs) || (!!v.own && v.own.until > nowMs) || Object.values(v.overrides).some((t) => t > nowMs));

export { splitKey };
