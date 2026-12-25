import type { Student, Test } from "@/types";
import type { Database } from "@/lib/data/seed";
import { submissionFor, testsForStudent } from "@/lib/data/selectors";
import { displayName } from "@/lib/display-name";
import { waTextLink } from "@/lib/landing";
import { sittingMinutes, startTimes } from "@/lib/last-start";
import { addDays, pkDate } from "@/lib/timetable";
import { formatClock, formatWhen } from "@/lib/time";

/**
 * The lines Home's list gained on 25 Dec 2026: the test coming in the next two
 * days, the test missed in the last three, and the classes missed in the last
 * week. Students missed 25 of 76 tests, and a test opening tomorrow was
 * nowhere on Home.
 */
export interface HomeRow {
  key: string;
  href: string;
  title: string;
  meta: string;
  cta: string;
  ctaShort?: string;
  quiet?: boolean;
  /** Opens outside the portal (WhatsApp). */
  outside?: boolean;
  /** Asking for this missed test again (lib/reopen-ask.ts). */
  ask?: { id: string; title: string };
}

const HOUR = 3_600_000;
const COMING_MS = 48 * HOUR;
const MISSED_MS = 72 * HOUR;
/** A paper that ran out of time lands a little after the close: nobody is told they missed a test they sat. */
const SETTLE_MS = HOUR / 2;

/** "Today", "Tomorrow", "Yesterday", else "Saturday" (all in Pakistan). */
export function dayWord(ymd: string, now: number): string {
  const today = pkDate(now);
  if (ymd === today) return "Today";
  if (ymd === addDays(today, 1)) return "Tomorrow";
  if (ymd === addDays(today, -1)) return "Yesterday";
  return new Date(`${ymd}T12:00:00+05:00`).toLocaleDateString("en-GB", { weekday: "long", timeZone: "Asia/Karachi" });
}
/** "Tomorrow, 5:00 PM". */
const dayTime = (ms: number, now: number) => `${dayWord(pkDate(ms), now)}, ${formatClock(ms)}`;

/** The same inside a sentence: "tomorrow, 5:00 PM". */
const lowDay = (s: string) => s.replace(/^(Today|Tomorrow|Yesterday)/, (w) => w.toLowerCase());

/** WhatsApp to Hamza with the ask already written, so a missed test can still be sat. */
export const reopenLink = (title: string, username: string) =>
  waTextLink(`Hi Hamza, I missed the test "${title}". Could you reopen it for me?${username ? ` (${displayName(username)})` : ""}`);

/** Tests opening in the next two days: when, and the latest start that still gives the full time. */
export function comingTestRows(tests: Test[], now: number): HomeRow[] {
  const coming = tests
    .filter((t) => +new Date(t.opensAt) > now && +new Date(t.opensAt) - now <= COMING_MS)
    .sort((a, b) => +new Date(a.opensAt) - +new Date(b.opensAt));
  // Its questions stay hidden until it opens, so upload time being set is what says it takes photos.
  const latest = new Map(startTimes(coming.map((t) => ({ id: t.id, opensAt: t.opensAt, closesAt: t.closesAt, minutes: sittingMinutes({ ...t, photos: true }) }))).flatMap((g) => Object.entries(g.starts)));
  return coming.map((t) => {
    const opens = +new Date(t.opensAt);
    const by = latest.get(t.id);
    // A window with no slack has no "start by": it starts when it opens.
    const slack = by !== undefined && by - opens >= 10 * 60_000;
    return {
      key: `coming-${t.id}`,
      href: "/tests",
      title: t.title,
      meta: `Opens ${lowDay(dayTime(opens, now))}.${slack ? ` Start by ${pkDate(by) === pkDate(opens) ? formatClock(by) : lowDay(dayTime(by, now))}.` : " Be ready when it opens."}`,
      cta: "See test",
      quiet: true,
    };
  });
}

/** Tests that closed in the last three days without a paper from them. */
export function missedTestRows(db: Database, student: Student, now: number): HomeRow[] {
  return testsForStudent(db, student)
    .filter((t) => {
      const ago = now - +new Date(t.closesAt);
      return ago > SETTLE_MS && ago < MISSED_MS && !submissionFor(db, student.id, t.id);
    })
    .sort((a, b) => +new Date(b.closesAt) - +new Date(a.closesAt))
    .map((t) => ({
      key: `missed-${t.id}`,
      href: reopenLink(t.title, student.username),
      title: t.title,
      meta: `You missed this test. It closed ${lowDay(dayTime(+new Date(t.closesAt), now))}.`,
      cta: "Ask me to reopen it",
      ctaShort: "Ask me",
      quiet: true,
      outside: true,
      ask: { id: t.id, title: t.title },
    }));
}

export interface MissedRecording {
  key: string;
  date: string;
  subject: string;
  closesAt: number;
  /** The chapter taught, when known. */
  chapter?: string;
  /** Has three questions with it (lib/recording-check.ts): opens on Recordings. */
  lesson?: boolean;
}

/** At most this many classes on Home, the soonest to close first; the rest are one line. */
const CLASS_ROWS = 2;

/** Classes they weren't in and haven't watched, while the recording is open to them. */
export function missedClassRows(list: MissedRecording[], now: number): HomeRow[] {
  const sorted = [...list].sort((a, b) => a.closesAt - b.closesAt);
  // Never "1 more": three rows cost the same as two and a line.
  const shown = sorted.length <= CLASS_ROWS + 1 ? sorted : sorted.slice(0, CLASS_ROWS);
  const rows: HomeRow[] = shown.map((r) => {
    const day = dayWord(r.date, now);
    return {
      key: `rec-${r.key}`,
      href: r.lesson ? "/recordings" : `/classes?watch=${encodeURIComponent(r.key)}`,
      // A week ago today is "last Friday", since "on Friday" would read as today.
      title: `You missed ${r.subject.replace(/ Studies$/, "")} ${/^(Today|Yesterday)$/.test(day) ? day.toLowerCase() : r.date === addDays(pkDate(now), -7) ? `last ${day}` : `on ${day}`}`,
      meta: `${r.chapter ? `${r.chapter}. ` : ""}Open until ${pkDate(r.closesAt) === pkDate(now) ? lowDay(dayTime(r.closesAt, now)) : formatWhen(new Date(r.closesAt).toISOString())}`,
      cta: r.lesson ? "Catch up" : "Watch",
    };
  });
  const more = sorted.length - shown.length;
  if (more) rows.push({ key: "rec-more", href: "/recordings", title: `${more} more classes to catch up on`, meta: "Their recordings are still open for you", cta: "See all", quiet: true });
  return rows;
}
