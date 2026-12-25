/**
 * Who may open which class recording, and until when. Pure, so the teacher's
 * Recordings page, the student's Classes page and the server all decide the
 * same way.
 *
 * A recording is open to students when ANY of these is still running:
 *   1. its normal window: 48 hours after the class ends (lib/class-automation.ts);
 *   2. a catch-up window: "Open all recordings to students for 48 hours", which
 *      covers every recording from classes on or before the day it was pressed;
 *   3. its own "Open for 48 hours" from the Recordings page.
 *   4. a catch-up for ONE student ("Give past recordings" on the Recordings
 *      page): every recording of that student's levels up to that day.
 *   5. a class ONE student missed: a week from the end of that class, for that
 *      student only (lib/missed-class.ts). It reaches their pages and the
 *      phone app as an ordinary override, so both already understand it.
 * "Close now" on one recording beats all of these until it is opened again.
 * A student whose recordings are switched off (students.off) sees none at all,
 * in any window: the portal hides them (in-person students, mostly).
 *
 * The state lives in one private JSON file (Storage bucket "teacher",
 * recordings.json), written only by app/api/recordings with the server key.
 * No database change.
 */
import type { ChaptersView } from "@/lib/class-chapters";

/** How long "Open for 48 hours" on one recording keeps it open, and the catch-up's first choice. */
export const CATCH_UP_HOURS = 48;
/** The lengths Hamza can pick for a catch-up (everyone, or one student). */
export const CATCH_UP_CHOICES = [
  { hours: 24, label: "1 day" },
  { hours: 48, label: "2 days" },
  { hours: 72, label: "3 days" },
  { hours: 168, label: "1 week" },
  { hours: 336, label: "2 weeks" },
] as const;
export const catchUpLabel = (hours: number) => CATCH_UP_CHOICES.find((c) => c.hours === hours)?.label ?? `${hours} hours`;
/**
 * How far back a window reaches: the classes of the last 2, 3 or 7 days (today
 * included on top), or 0 for every recording so far.
 */
export const REACH_CHOICES = [
  { days: 2, label: "Last 2 days" },
  { days: 3, label: "Last 3 days" },
  { days: 7, label: "Last week" },
  { days: 0, label: "Everything" },
] as const;
export const okDays = (d: unknown): d is number => REACH_CHOICES.some((c) => c.days === d);
export const okHours = (h: unknown): h is number => CATCH_UP_CHOICES.some((c) => c.hours === h);

/** One student's own catch-up: like the catch-up, for their levels only. */
export interface StudentRun {
  startedAt: number;
  endsAt: number;
  upTo: string;
  /** Only classes on or after this date ("Last 3 days"). Unset = every past recording. */
  from?: string;
  /** Recordings older than `from` when it started: sent as hidden, so the phone app (which has no `from`) leaves them out too. */
  skip?: string[];
  /** Every recording it covers (slot keys), so the 15-minute job keeps them open. */
  keys: string[];
  todo: Array<{ k: string; f: string }>;
  failed: Record<string, { f: string; why: string }>;
}
export interface StudentAccess {
  /** Recordings switched off for this student. */
  off?: boolean;
  /** Recordings switched on for this student by name: beats "off for all in-person students". */
  recOn?: boolean;
  /** Live classes for this student by name (true or false): beats the in-person setting. Unset = follow it. */
  live?: boolean;
  run?: StudentRun | null;
}
/**
 * The two switches for every in-person (physical) student at once. Live
 * classes start off: they sit in the room, so they see the timetable with no
 * Join. A student's own switch (StudentAccess.live, .off, .recOn) wins.
 */
export interface GroupAccess {
  live: boolean;
  rec: boolean;
}
export const GROUP_DEFAULT: GroupAccess = { live: false, rec: true };
/** Hamza is reminded to give older recordings new links after this many days. */
export const REFRESH_EVERY_DAYS = 30;

export interface CatchUpRun {
  startedAt: number;
  endsAt: number;
  /** Covers recordings from classes on or before this Pakistan date. */
  upTo: string;
  /** Only classes on or after this date, and the older ones it leaves out (see StudentRun). */
  from?: string;
  skip?: string[];
  /** Recordings it applies to when it started. */
  total: number;
  /** Still to open in Drive: slot key and Drive file id. */
  todo: Array<{ k: string; f: string }>;
  /** Google refused these: slot key → file id and a short reason. */
  failed: Record<string, { f: string; why: string }>;
}

export interface AccessFile {
  v: 1;
  catchUp: CatchUpRun | null;
  /** The last finished catch-up, for the page's history line. */
  lastCatchUp?: { startedAt: number; endsAt: number; opened: number; failed: number } | null;
  /** Per recording: open until this time (ms), or 0 = closed by hand. */
  overrides: Record<string, number>;
  /**
   * Recordings whose link sharing the site opened for a window (not their
   * normal 48 hours), with the Drive file id: closed again by the scheduled
   * job once nothing keeps them open. `tries` counts failed closes. `until`:
   * kept open that long for whoever missed the class (lib/missed-class.ts).
   */
  shared: Record<string, { f: string; tries?: number; until?: number }>;
  /** When older recordings last got new links. */
  refreshedAt: number | null;
  /** Per student (by student id): recordings off, or their own catch-up. */
  students: Record<string, StudentAccess>;
  /** In-person students as a group. */
  group: GroupAccess;
}

export const emptyAccess = (): AccessFile => ({ v: 1, catchUp: null, lastCatchUp: null, overrides: {}, shared: {}, refreshedAt: null, students: {}, group: { ...GROUP_DEFAULT } });

type Switches = Pick<StudentAccess, "off" | "recOn" | "live"> | undefined;
/** May this student join live classes? Their own switch first, then the in-person setting; everyone else yes. */
export const liveOn = (s: Switches, inPerson: boolean, g: GroupAccess) => (typeof s?.live === "boolean" ? s.live : inPerson ? g.live : true);
/** Are this student's recordings switched off? Their own switch first, then the in-person setting. */
export const recOff = (s: Switches, inPerson: boolean, g: GroupAccess) => (s?.off ? true : s?.recOn ? false : inPerson ? !g.rec : false);
/** Drop a student's entry once it says nothing. */
export const tidyStudent = (a: AccessFile, id: string, s: StudentAccess) => {
  if (s.off || s.recOn || typeof s.live === "boolean" || s.run) a.students[id] = s;
  else delete a.students[id];
};

/** The optional reach of a saved window, tidied. */
const cleanReach = (r: { from?: unknown; skip?: unknown }) => ({
  ...(typeof r.from === "string" ? { from: r.from } : {}),
  ...(Array.isArray(r.skip) ? { skip: r.skip.filter((k): k is string => typeof k === "string") } : {}),
});

function cleanRun(v: unknown): StudentRun | null {
  const r = v as Partial<StudentRun> | null;
  if (!r || typeof r !== "object" || typeof r.endsAt !== "number" || typeof r.upTo !== "string") return null;
  return {
    startedAt: typeof r.startedAt === "number" ? r.startedAt : 0,
    endsAt: r.endsAt,
    upTo: r.upTo,
    ...cleanReach(r),
    keys: Array.isArray(r.keys) ? r.keys.filter((k) => typeof k === "string") : [],
    todo: Array.isArray(r.todo) ? r.todo.filter((t) => t && typeof t.k === "string" && typeof t.f === "string") : [],
    failed: r.failed && typeof r.failed === "object" ? r.failed : {},
  };
}

/** A tidy copy of whatever was stored, so a bad file can never break a page. */
export function cleanAccess(v: unknown): AccessFile {
  const x = (v ?? {}) as Partial<AccessFile>;
  const out = emptyAccess();
  const num = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? n : 0);
  if (x.catchUp && typeof x.catchUp === "object" && typeof x.catchUp.upTo === "string") {
    const c = x.catchUp;
    out.catchUp = {
      startedAt: num(c.startedAt),
      endsAt: num(c.endsAt),
      upTo: c.upTo,
      ...cleanReach(c),
      total: num(c.total),
      todo: Array.isArray(c.todo) ? c.todo.filter((t) => t && typeof t.k === "string" && typeof t.f === "string") : [],
      failed: c.failed && typeof c.failed === "object" ? c.failed : {},
    };
  }
  if (x.lastCatchUp && typeof x.lastCatchUp === "object") out.lastCatchUp = x.lastCatchUp;
  if (x.overrides && typeof x.overrides === "object") for (const [k, n] of Object.entries(x.overrides)) if (typeof n === "number") out.overrides[k] = n;
  if (x.shared && typeof x.shared === "object") for (const [k, s] of Object.entries(x.shared)) if (s && typeof s.f === "string") out.shared[k] = { f: s.f, ...(s.tries ? { tries: num(s.tries) } : {}), ...(s.until ? { until: num(s.until) } : {}) };
  out.refreshedAt = typeof x.refreshedAt === "number" ? x.refreshedAt : null;
  if (x.students && typeof x.students === "object")
    for (const [id, v] of Object.entries(x.students)) {
      if (!v || typeof v !== "object") continue;
      const one: StudentAccess = {};
      if (v.off === true) one.off = true;
      else if (v.recOn === true) one.recOn = true;
      if (typeof v.live === "boolean") one.live = v.live;
      const run = cleanRun(v.run);
      if (run) one.run = run;
      if (one.off || one.recOn || typeof one.live === "boolean" || one.run) out.students[id] = one;
    }
  if (x.group && typeof x.group === "object") out.group = { live: x.group.live === true, rec: x.group.rec !== false };
  return out;
}

/** What a page needs to decide "open or closed" (students get only their own part). */
export interface AccessView {
  /** A catch-up window that is running, or null. */
  catchUpUntil: number | null;
  upTo: string | null;
  /** The catch-up only covers classes on or after this date. */
  from?: string | null;
  overrides: Record<string, number>;
  /** In the catch-up, but Google would not open it: never shown as open. */
  hidden: string[];
  /** Students only: their own catch-up, if one is running. */
  own?: { until: number; upTo: string; from?: string | null; hidden: string[] } | null;
  /** Students only: Hamza switched their recordings off. */
  off?: boolean;
  /** Students only: false when live classes are off for them (timetable, no Join). */
  live?: boolean;
  /** Students only: the classes they missed that are open to them for the week (their times are in `overrides`). */
  missed?: string[];
  /** Students only: each recording's chapter (lib/class-chapters.ts). */
  chapters?: ChaptersView;
}

export const noAccess: AccessView = { catchUpUntil: null, upTo: null, overrides: {}, hidden: [] };

/** One student's part, added to the shared view (the student route, and the teacher's preview). */
export function studentView(a: AccessFile, studentId: string, now: number, inPerson = false): Pick<AccessView, "own" | "off" | "live"> {
  const s = a.students[studentId];
  const run = s?.run && s.run.endsAt > now ? s.run : null;
  return {
    off: recOff(s, inPerson, a.group),
    live: liveOn(s, inPerson, a.group),
    own: run ? { until: run.endsAt, upTo: run.upTo, from: run.from ?? null, hidden: [...Object.keys(run.failed), ...run.todo.map((t) => t.k), ...(run.skip ?? [])] } : null,
  };
}

/** Until when any student's own catch-up keeps this recording open (0 = none). For the server's closing job. */
export function studentHold(a: AccessFile, key: string, now: number): number {
  let until = 0;
  for (const s of Object.values(a.students)) if (s.run && s.run.endsAt > now && s.run.keys.includes(key)) until = Math.max(until, s.run.endsAt);
  return until;
}

export function viewOf(a: AccessFile, now: number): AccessView {
  const running = a.catchUp && a.catchUp.endsAt > now ? a.catchUp : null;
  return {
    catchUpUntil: running?.endsAt ?? null,
    upTo: running?.upTo ?? null,
    from: running?.from ?? null,
    overrides: a.overrides,
    hidden: running ? [...Object.keys(running.failed), ...running.todo.map((t) => t.k), ...(running.skip ?? [])] : [],
  };
}

/**
 * Until when students can open this recording (ms), or 0 when closed.
 * `normalClose` is its own 48 hours (0 if unknown or long past).
 */
export function openUntil(key: string, date: string, normalClose: number, v: AccessView, now: number): number {
  if (v.off) return 0; // this student's recordings are switched off
  const one = v.overrides[key];
  if (one === 0) return 0; // closed by hand
  let until = normalClose > now ? normalClose : 0;
  if (one && one > now) until = Math.max(until, one);
  if (v.catchUpUntil && v.catchUpUntil > now && v.upTo && date <= v.upTo && (!v.from || date >= v.from) && !v.hidden.includes(key)) until = Math.max(until, v.catchUpUntil);
  if (v.own && v.own.until > now && date <= v.own.upTo && (!v.own.from || date >= v.own.from) && !v.own.hidden.includes(key)) until = Math.max(until, v.own.until);
  return until;
}

/** "2026-11-03|<class>|<subject>" → its parts. */
export function splitKey(key: string) {
  const [date, classId, subjectId] = key.split("|");
  return { date, classId, subjectId };
}

/** Pakistan time, the teacher's own clock: "Wed 9:00 pm". */
export function pkWhen(ms: number) {
  const day = new Date(ms).toLocaleDateString("en-GB", { weekday: "short", timeZone: "Asia/Karachi" });
  const time = new Date(ms).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Karachi" }).toLowerCase();
  return `${day} ${time}`;
}

/** "Wed 13 Nov at 9:00 pm", for the confirmation, so the end date is plain. */
export function pkWhenLong(ms: number) {
  const day = new Date(ms).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Karachi" });
  const time = new Date(ms).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Karachi" }).toLowerCase();
  return `${day} at ${time}`;
}
