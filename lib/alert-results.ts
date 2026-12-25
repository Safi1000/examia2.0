/**
 * For Hamza only: did each phone alert lead to the thing being done?
 * (25 Dec 2026: the log only ever said an alert was sent.)
 *
 * Pure, and nothing new is recorded about a student: the log of alerts sent
 * (notify_log) is compared with what the portal already holds, which is
 * classes joined, tests and homework handed in, recordings opened, and the
 * last sign of them. Students and parents never see any of it.
 */
import type { Database } from "@/lib/data/seed";
import type { Profile } from "@/lib/profile";
import type { ClassJoin } from "@/lib/classes";
import { extensionFor } from "@/lib/data/selectors";
import { checkFor, needsCatchUp } from "@/lib/recording-check";
import { wasMissed } from "@/lib/missed-class";
import { liveSlotsOn, slotKey, type DaySlot } from "@/lib/timetable";

/** One row of notify_log. */
export interface AlertRow {
  studentId: string;
  kind: string;
  ref: string;
  at: number;
}

export type AlertGroup = "class" | "test" | "homework" | "missed" | "away";
/** done: they did it. waiting: there is still time. none: the time passed without it. */
export type AlertState = "done" | "waiting" | "none";

/** One thing a student was alerted about (two alerts about one test are one thing). */
export interface AlertThing {
  studentId: string;
  group: AlertGroup;
  /** Test id, homework id or class key. */
  key: string;
  /** The first alert about it, ms. */
  at: number;
  state: AlertState;
}

const HOUR = 3_600_000;
/** How far back the week's figures look. */
export const ALERT_DAYS = 7;
/** A recording, or a nudge to come back, is given this long to be answered. */
const ANSWER_MS = 48 * HOUR;
/** A paper that ran out of time lands a little after the close. */
const SETTLE_MS = HOUR / 2;

export const GROUP_LABEL: Record<AlertGroup, string> = {
  class: "Class started",
  test: "Tests",
  homework: "Homework",
  missed: "Missed class",
  away: "Come back",
};
/** What "done" means for each, after "7 of 9". */
export const GROUP_DONE: Record<AlertGroup, string> = {
  class: "joined",
  test: "handed in",
  homework: "handed in",
  missed: "opened it",
  away: "came back",
};

/** Which thing a log row is about, or null for one with nothing to answer (a result, a notice, a study time). */
export function thingOf(kind: string, ref: string): { group: AlertGroup; key: string } | null {
  const cut = ref.indexOf(":");
  const head = ref.slice(0, cut);
  const key = ref.slice(cut + 1);
  if (cut < 1 || !key) return kind === "nudge" ? { group: "away", key: ref } : null;
  if (kind === "classes" && head === "start") return { group: "class", key };
  if (kind === "tests" && (head === "open" || head === "close")) return { group: "test", key };
  if (kind === "assignments" && (head === "new" || head === "due")) return { group: "homework", key };
  if (kind === "recordings" && (head === "missed" || head === "rec")) return { group: "missed", key };
  if (kind === "nudge") return { group: "away", key: ref };
  return null;
}

export function followAlerts(
  db: Database,
  log: AlertRow[],
  opts: {
    /** Only these students (online, current, not paused). */
    students: Set<string>;
    joins: ClassJoin[];
    /** The joins were really read: otherwise classes are left out rather than called missed. */
    joinsOk: boolean;
    profiles: Record<string, Profile>;
    /** The same for recordings opened. */
    profilesReady: boolean;
    /** The last sign of each student, ms (lib/attention AttentionRow.lastHere). */
    lastHere: Map<string, number | null>;
    nowMs: number;
  },
): AlertThing[] {
  const { students, joins, joinsOk, profiles, profilesReady, lastHere, nowMs } = opts;
  const first = new Map<string, { studentId: string; group: AlertGroup; key: string; at: number }>();
  for (const r of log) {
    if (!students.has(r.studentId) || !Number.isFinite(r.at) || r.at > nowMs) continue;
    const t = thingOf(r.kind, r.ref);
    if (!t) continue;
    const id = `${r.studentId}|${t.group}|${t.key}`;
    const had = first.get(id);
    if (!had || r.at < had.at) first.set(id, { studentId: r.studentId, ...t, at: r.at });
  }

  const gather = (rows: Array<[string, string]>) => {
    const m = new Map<string, Set<string>>();
    for (const [id, v] of rows) m.set(id, (m.get(id) ?? new Set()).add(v));
    return m;
  };
  const joined = gather(joins.map((j) => [j.studentId, slotKey(j)]));
  const present = gather(db.attendanceDays.filter((a) => a.status !== "absent").map((a) => [a.studentId, `${a.classId ?? ""}|${a.date}`]));
  const nobody = new Set<string>();
  const tests = new Map(db.tests.map((t) => [t.id, t]));
  const homework = new Map(db.assignments.map((a) => [a.id, a]));
  const subs = new Map(db.submissions.map((s) => [`${s.studentId}|${s.testId}`, s]));
  const handed = new Set(db.assignmentSubmissions.map((x) => `${x.studentId}|${x.assignmentId}`));
  const days = new Map<string, DaySlot[]>();
  const slotOf = (key: string) => {
    const date = key.split("|")[0];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined;
    if (!days.has(date)) days.set(date, liveSlotsOn(db, date));
    return days.get(date)!.find((s) => slotKey(s) === key);
  };
  // The portal's one rule for who missed a class.
  const wasIn = (studentId: string, slot: DaySlot) => !wasMissed(slot, { joined: joined.get(studentId) ?? nobody, present: present.get(studentId) ?? nobody });

  const out: AlertThing[] = [];
  for (const f of first.values()) {
    let done = false;
    let until = 0;
    if (f.group === "class") {
      const slot = slotOf(f.key);
      // Cancelled since, or the joins couldn't be read: nothing to judge.
      if (!slot || !joinsOk) continue;
      done = wasIn(f.studentId, slot);
      until = slot.endMs;
    } else if (f.group === "test") {
      const test = tests.get(f.key);
      if (!test) continue;
      const sub = subs.get(`${f.studentId}|${f.key}`);
      done = !!sub && sub.status !== "in_progress";
      until = Math.max(+new Date(test.closesAt), +new Date(extensionFor(db, test.id, f.studentId)?.until ?? 0)) + SETTLE_MS;
    } else if (f.group === "homework") {
      const a = homework.get(f.key);
      if (!a) continue;
      done = handed.has(`${f.studentId}|${f.key}`);
      until = +new Date(a.dueAt);
    } else if (f.group === "missed") {
      const slot = slotOf(f.key);
      const p = profiles[f.studentId];
      if (!slot || !profilesReady) continue;
      done = (joinsOk && wasIn(f.studentId, slot)) || !needsCatchUp(p ?? {}, f.key, !!checkFor(slot));
      until = f.at + ANSWER_MS;
    } else {
      done = (lastHere.get(f.studentId) ?? 0) > f.at;
      until = f.at + ANSWER_MS;
    }
    out.push({ ...f, state: done ? "done" : nowMs < until ? "waiting" : "none" });
  }
  return out.sort((a, b) => b.at - a.at);
}

export interface AlertTotal {
  group: AlertGroup;
  done: number;
  /** Everything judged so far (done or its time has passed). Still waiting is not in it. */
  of: number;
}

/** The week's figures, one line per kind. A kind with nothing judged yet is left out. */
export function alertTotals(things: AlertThing[], nowMs: number): AlertTotal[] {
  const from = nowMs - ALERT_DAYS * 24 * HOUR;
  return (Object.keys(GROUP_LABEL) as AlertGroup[]).flatMap((group) => {
    const mine = things.filter((t) => t.group === group && t.at >= from && t.state !== "waiting");
    return mine.length ? [{ group, done: mine.filter((t) => t.state === "done").length, of: mine.length }] : [];
  });
}

/**
 * The alerts a student left unanswered that are worth a word from Hamza, newest
 * first. One unopened recording isn't (it is a quarter of all of them), nor is a
 * class not joined: runs of missed classes already bring a student up themselves.
 */
export function unanswered(things: AlertThing[], studentId: string): AlertThing[] {
  const none = things.filter((t) => t.studentId === studentId && t.state === "none" && t.group !== "class");
  const recordings = none.filter((t) => t.group === "missed").length;
  return none.filter((t) => t.group !== "missed" || recordings >= 2);
}
