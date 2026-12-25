/**
 * Free trial booking. The free trial is a seat in a real class, so the visitor
 * picks their subjects, level and a class day, and is shown that class's own
 * time. The timetable is the one saved in the portal (/api/schedule), so days
 * off, cancelled classes and moved classes are already in it; if that cannot
 * load, the built in week is used, weeks off included. There is no calendar
 * backend: the choice is typed into a WhatsApp message they send, and Hamza
 * confirms it in the chat, so nothing is reserved until then. Classes are
 * online only (Google Meet or Zoom).
 */
import type { LevelName, SubjectName } from "@/lib/landing";
import { waTextLink } from "@/lib/landing";
import { DEFAULT_SCHEDULE, addDays, at, classesOn, cleanSchedule, pkDate, type LevelKey, type Schedule } from "@/lib/timetable";

export const TZ = "Asia/Karachi";

/** How far ahead visitors can pick, and the soonest (gives Hamza time to reply). */
export const DAYS_AHEAD = 14;
export const MIN_NOTICE_HOURS = 12;

const LEVEL_KEY: Record<LevelName, LevelKey> = { "O Level / IGCSE": "O", "AS Level": "AS", "A2 Level": "A2" };

/** The built in week with its weeks off, for when the saved timetable cannot load. */
export const BUILT_IN: Schedule = cleanSchedule(DEFAULT_SCHEDULE) ?? DEFAULT_SCHEDULE;

/** A timetable as it came from the server, weeks off added, or null when it is not a usable one. */
export function readSchedule(v: unknown): Schedule | null {
  const s = cleanSchedule(v);
  return s && s.slots.length ? s : null;
}

const KEEP_MS = 5 * 60_000;
let saved: { at: number; schedule: Promise<Schedule | null> } | null = null;
/** The saved timetable, or null when it cannot be read. Kept five minutes, so opening the form again does not ask twice. */
export function loadSavedSchedule(): Promise<Schedule | null> {
  if (saved && Date.now() - saved.at < KEEP_MS) return saved.schedule;
  const schedule = fetch("/api/schedule")
    .then((r) => (r.ok ? r.json() : null))
    .then(readSchedule)
    .catch(() => null);
  saved = { at: Date.now(), schedule };
  // A failed read is not kept: the next time the form opens, it tries again.
  void schedule.then((s) => {
    if (!s && saved?.schedule === schedule) saved = null;
  });
  return schedule;
}

/** One real class the visitor would sit in. Times are "HH:MM", Pakistan time. */
export interface TrialClass {
  subject: SubjectName;
  start: string;
  end: string;
}

/** The chosen subjects' classes really happening for that level on a date (yyyy-mm-dd), earliest first. */
export function trialClasses(schedule: Schedule, level: LevelName, subjects: SubjectName[], date: string): TrialClass[] {
  return classesOn(schedule, date)
    .filter((s) => !s.cancelled && s.level === LEVEL_KEY[level] && subjects.includes(s.subject))
    .map((s) => ({ subject: s.subject, start: s.start, end: s.end }))
    .sort((x, y) => x.start.localeCompare(y.start));
}

/** The chosen subjects with no class at this level at the moment: none in the week, and no extra one coming up. */
export function subjectsWithNoClass(schedule: Schedule, level: LevelName, subjects: SubjectName[], now: Date): SubjectName[] {
  const key = LEVEL_KEY[level];
  const today = pkDate(+now);
  return subjects.filter(
    (x) =>
      !schedule.slots.some((s) => s.level === key && s.subject === x && (s.days ?? schedule.days).length > 0) &&
      !schedule.exceptions.some((e) => e.extra && !e.cancelled && e.level === key && e.subject === x && e.date >= today),
  );
}

/** True when the visitor's clock already reads Pakistan time. Client only. */
export function visitorInPakistanTime(): boolean {
  return new Date().getTimezoneOffset() === -300;
}

/** "18:50" as "6:50 pm". */
export function timeLabel(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "pm" : "am"}`;
}

/** A class time in the visitor's own time zone, e.g. "Thu 5:50 pm". Client only. */
export function localTimeLabel(day: Day, hhmm: string): string {
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", hour: "numeric", minute: "2-digit", hour12: true })
    .format(at(day.key, hhmm))
    .replace(/\s?(am|pm)$/i, (x) => ` ${x.trim().toLowerCase()}`);
}
export type Who = "Student" | "Parent";
export type Board = "Cambridge" | "Pearson Edexcel" | "Not sure";

export interface Day {
  /** yyyy-mm-dd in Pakistan time. */
  key: string;
  weekday: string;
  date: string;
}

const DAY_SHORT = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "short" });
const DATE_SHORT = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "numeric", month: "short" });

/**
 * The class days a visitor can book from `now`: days the chosen classes really
 * happen (any class day until a level and subject are picked), so no weeks off
 * and no cancelled class, and with every chosen class still at least the
 * notice period away.
 */
export function upcomingDays(schedule: Schedule, now: Date, level?: LevelName | null, subjects: SubjectName[] = []): Day[] {
  const days: Day[] = [];
  const today = pkDate(+now);
  const earliest = now.getTime() + MIN_NOTICE_HOURS * 3600_000;
  for (let i = 0; i <= DAYS_AHEAD; i++) {
    const key = addDays(today, i);
    const picked = level && subjects.length > 0;
    const on = picked ? trialClasses(schedule, level, subjects, key) : classesOn(schedule, key).filter((c) => !c.cancelled);
    const starts = on.map((c) => c.start);
    // With a choice made, every chosen subject must have its class that day.
    if (!starts.length || (picked && !subjects.every((x) => on.some((c) => c.subject === x)))) continue;
    if (starts.some((t) => at(key, t) < earliest)) continue;
    const noon = at(key, "12:00");
    days.push({ key, weekday: DAY_SHORT.format(noon), date: DATE_SHORT.format(noon) });
  }
  return days;
}

/** "Accounting", "Accounting and Business", "Accounting, Business and Economics". */
export function joinSubjects(list: SubjectName[]): string {
  return list.length <= 1 ? (list[0] ?? "") : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}

/** A message asking about a class that has no weekly time at the moment. */
export const nextClassLink = (subjects: SubjectName[], level: LevelName, who: Who = "Student") =>
  waTextLink(`Hi, I'd like to join ${joinSubjects(subjects)} (${level})${who === "Parent" ? " for my child" : ""}. When is the next class?`);

export function bookingLink(b: {
  subjects: SubjectName[];
  level: LevelName;
  day: Day;
  classes: TrialClass[];
  who: Who;
  board: Board;
}): string {
  const forWhom = b.who === "Parent" ? " for my child" : "";
  const abroad = !visitorInPakistanTime();
  const times = b.classes
    .map((c) => `${c.subject} at ${timeLabel(c.start)}${abroad ? ` (my time: ${localTimeLabel(b.day, c.start)})` : ""}`)
    .join(", ");
  const text =
    `Hi, I'd like to join a class as my free trial lesson${forWhom}: ${joinSubjects(b.subjects)} (${b.level}, ${
      b.board === "Not sure" ? "board not sure yet" : `${b.board} board`
    }).` + ` Class day: ${b.day.weekday} ${b.day.date}. ${times}, Pakistan time.`;
  return waTextLink(text);
}
