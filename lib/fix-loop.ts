/**
 * The fix loop: after a result, the one topic that lost the most marks. A set
 * of past paper questions on it, then a new set three days later. Passing a
 * later set means the topic is fixed. Pure rules, shared by the server
 * (lib/fix-server.ts), the student's screens and the assistant's board.
 */
/** One set of questions, sat once. */
export type Go = {
  ids: string[];
  at: string;
  /** Multiple choice: the first pick for each question, and how many were right. */
  picks?: string[];
  right?: number;
  /** Written: photos of the answer, and what the assistant said. */
  photos?: string[];
  ok?: boolean;
  checkedAt?: string;
};
export type Fix = {
  /** The test whose result started it. */
  test: string;
  /** Earlier results on the same topic, now carried on here. */
  also?: string[];
  subject: string;
  /** Past paper code and syllabus topic number the questions come from. */
  code: string;
  num: string;
  topic: string;
  /** The syllabus's own name for it, to find its note. */
  full: string;
  lost: number;
  of: number;
  kind: "mcq" | "written";
  goes: Go[];
  /** The questions of the go to come, kept so a reload shows the same ones. */
  next: string[];
  at: string;
  /** Sorted out in class: nothing more to do here. */
  closed?: string;
};
export type FixFile = { fixes: Fix[] };

export const SET = 5;
/** Right answers out of five that count as fixed. */
export const FIXED = 4;
/** Days between two goes. */
export const GAP = 3;
/** After this many goes a person helps, not more questions. */
export const MOST = 3;
/** Under this share of the marks on a topic, it is worth fixing. */
export const WEAK = 0.7;
/** And only when it cost at least this many marks. */
export const LEAST_LOST = 3;
/** Home stops showing a go nobody has started after this many days. */
const SHOWN = 14;

const DAY = 86_400_000;
const dayNo = (ms: number) => Math.floor((ms + 5 * 3_600_000) / DAY); // Pakistan's day

export const passed = (f: Fix, g: Go) => (f.kind === "mcq" ? (g.right ?? 0) >= FIXED : g.ok === true);
const last = (f: Fix) => f.goes[f.goes.length - 1];

/**
 * start: nothing done yet. check: a photo waits for the assistant. wait: the
 * next go is a few days off. again: the next go is ready. done: fixed.
 * help: three goes and not there, or no new questions left.
 */
export type FixState = "start" | "check" | "wait" | "again" | "done" | "help";
export function fixState(f: Fix, now: number): FixState {
  const g = last(f);
  if (f.closed) return "done";
  if (!g) return "start";
  if (f.goes.length > 1 && passed(f, g)) return "done";
  if (f.kind === "written" && g.ok === undefined) return "check";
  if (f.goes.length >= MOST || !f.next.length) return "help";
  return dayNo(now) >= dayNo(againAt(f)) ? "again" : "wait";
}
/** When the next go opens: three days after the last one (after it was checked, for written). */
export const againAt = (f: Fix) => {
  const g = last(f);
  return g ? +new Date(g.checkedAt ?? g.at) + GAP * DAY : 0;
};
/** "Friday", in Pakistan. */
export const dayName = (ms: number) => new Date(ms).toLocaleDateString("en-GB", { weekday: "long", timeZone: "Asia/Karachi" });

/** The one fix Home shows: a second go that is ready first, then the newest not started. */
export function fixForHome(fixes: Fix[], now: number): Fix | null {
  const fresh = (ms: number) => now - ms < SHOWN * DAY;
  const again = fixes.filter((f) => fixState(f, now) === "again" && fresh(againAt(f))).sort((a, b) => againAt(a) - againAt(b))[0];
  return again ?? fixes.filter((f) => fixState(f, now) === "start" && fresh(+new Date(f.at))).sort((a, b) => b.at.localeCompare(a.at))[0] ?? null;
}

/** The topic of one paper to fix: under 70%, and the one that cost the most marks. */
export function worst<T extends { got: number; of: number }>(topics: T[]): T | null {
  return topics.filter((t) => t.of > 0 && t.got / t.of < WEAK && t.of - t.got >= LEAST_LOST).sort((a, b) => b.of - b.got - (a.of - a.got))[0] ?? null;
}
