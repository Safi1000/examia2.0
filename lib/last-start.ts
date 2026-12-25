/**
 * The last moment a student can press Begin on a test and still get its full
 * time. Shared by the closing alert (lib/push-server.ts) and Home. Pure.
 */
export interface Sitting {
  id: string;
  opensAt: string;
  closesAt: string;
  /** Writing time, plus the upload time when the paper takes photos. */
  minutes: number;
}

const MIN = 60_000;
/** The alert goes out this long before the last full start. */
const AHEAD = 60 * MIN;
/** Closer than this to the last full start, an alert is too late to help. */
const TOO_LATE = 5 * MIN;
/** The "opens soon" alert went out just before opening: leave a gap after it. */
const AFTER_OPENING = 30 * MIN;

export const sittingMinutes = (t: { durationMinutes: number; uploadMinutes?: number; photos: boolean }) => t.durationMinutes + (t.photos ? (t.uploadMinutes ?? 0) : 0);

/**
 * One sitting's two deadlines. Writing ends after its own minutes, or early
 * enough before the test closes that the upload time still fits: someone who
 * starts late loses writing time, never the minutes to send their pages (a
 * paper with no upload time at all went in empty, Dec 2026). `uploadEnd` is
 * null when there is nothing to upload or no upload time was set.
 */
export function sittingEnds(t: { startedMs: number; closesMs: number; durationMinutes: number; uploadMinutes?: number; photos: boolean }): { writeEnd: number; uploadEnd: number | null } {
  const upload = t.photos ? (t.uploadMinutes ?? 0) * MIN : 0;
  const writeEnd = Math.min(t.startedMs + t.durationMinutes * MIN, t.closesMs - upload);
  return { writeEnd, uploadEnd: upload ? Math.min(writeEnd + upload, t.closesMs) : null };
}

/** One start time, and the tests that have to fit after it. */
export interface StartBy {
  ids: string[];
  /** The latest start for the first of them. */
  at: number;
  /** Each test's own latest start, sat in this order. */
  starts: Record<string, number>;
  closesAt: number;
  /** When the last of them opened. */
  opensAt: number;
}

/**
 * Groups the tests a student still has to sit. Tests that close close together
 * have to be sat one after another, so the first start leaves room for them
 * all. When they can't all fit even from opening, each keeps its own time.
 */
export function startTimes(tests: Sitting[]): StartBy[] {
  const list = [...tests].sort((a, b) => +new Date(a.closesAt) - +new Date(b.closesAt));
  const out: StartBy[] = [];
  let next: { start: number; opens: number; group: Sitting[] } | null = null;
  const made = (group: Sitting[], at: number, opensAt: number): StartBy => {
    const starts: Record<string, number> = {};
    // Counted back from each close, so a gap between two closes is kept.
    let after = Infinity;
    for (const t of [...group].reverse()) starts[t.id] = after = Math.min(after, +new Date(t.closesAt)) - t.minutes * MIN;
    return { ids: group.map((t) => t.id), at, starts, closesAt: +new Date(group[0].closesAt), opensAt };
  };
  const alone = (t: Sitting): StartBy => made([t], +new Date(t.closesAt) - t.minutes * MIN, +new Date(t.opensAt));
  const close = (n: NonNullable<typeof next>) => {
    if (n.group.length > 1 && n.start < n.opens) out.unshift(...n.group.map(alone));
    else out.unshift(made(n.group, n.start, n.opens));
  };
  for (const t of list.reverse()) {
    const closes = +new Date(t.closesAt), opens = +new Date(t.opensAt);
    if (next && next.start < closes) next = { start: next.start - t.minutes * MIN, opens: Math.max(opens, next.opens), group: [t, ...next.group] };
    else {
      if (next) close(next);
      next = { start: closes - t.minutes * MIN, opens, group: [t] };
    }
  }
  if (next) close(next);
  return out.filter((s) => Number.isFinite(s.at));
}

const PK = 5 * 3_600_000; // Pakistan has no daylight saving
/** An hour of the Pakistan day that holds `ms`, plus whole days. */
const pkAt = (ms: number, hour: number, minute: number, days = 0) => {
  const d = new Date(ms + PK);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + days, hour, minute) - PK;
};

/**
 * When the closing alert goes out: an hour before the last full start. Nothing
 * is sent between 10 pm and 8 am, so an alert that falls then goes at 8 am
 * when that still leaves 20 minutes, else at 9:30 the evening before.
 * Null when there is no useful moment (a short window just after opening).
 */
export function alertAt(s: Pick<StartBy, "at" | "opensAt">): number | null {
  let at = s.at - AHEAD;
  const h = new Date(at + PK).getUTCHours();
  if (h >= 22 || h < 8) {
    const eightAm = pkAt(at, 8, 0, h >= 22 ? 1 : 0);
    at = s.at - eightAm >= 20 * MIN ? eightAm : pkAt(eightAm, 21, 30, -1);
  }
  at = Math.max(at, s.opensAt + AFTER_OPENING);
  return at < s.at - TOO_LATE ? at : null;
}

/** Whether the alert for this start should go out in a run at `now`. */
export function alertDue(s: Pick<StartBy, "at" | "opensAt">, now: number): boolean {
  const at = alertAt(s);
  return at !== null && now >= at && now < s.at - TOO_LATE;
}
