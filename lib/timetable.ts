import type { ClassItem, Student, SubjectItem } from "@/types";
import type { Database } from "@/lib/data/seed";
import { subjectsAtLevel } from "@/lib/levels";

/**
 * The weekly timetable and date helpers (Pakistan time). Hamza edits the
 * schedule in Admin → Classes (saved on the server, see app/api/schedule);
 * DEFAULT_SCHEDULE is the starting point and the fallback. Pure, so both the
 * pages and the server (Google automation) use the same slots.
 */
/** Hour (Pakistan time) when the day's Meet links are made, before the first class at 3:00. */
export const LINKS_AT_HOUR = 13;
/** How long a class recording stays open to students after the class ends. */
export const RECORDING_HOURS = 48;
/** How early the Join button wakes up. */
export const JOIN_EARLY_MIN = 5;

export type LevelKey = "A2" | "AS" | "O";
export type SubjectKey = "Economics" | "Business" | "Accounting";

export interface Slot {
  level: LevelKey;
  subject: SubjectKey;
  /** "HH:MM", Pakistan time. */
  start: string;
  end: string;
}

export const LEVEL_LABEL: Record<LevelKey, string> = { A2: "A2", AS: "AS", O: "IGCSE / O Level" };
/** The same names as students read them in the portal and in alerts. */
export const STUDENT_LEVEL_LABEL: Record<LevelKey, string> = { ...LEVEL_LABEL, O: "IGCSE and O Level" };
/** Two levels taught together for a day: "IG + AS". */
const LEVEL_SHORT: Record<LevelKey, string> = { O: "IG", AS: "AS", A2: "A2" };
export const jointLabel = (a: LevelKey, b: LevelKey) =>
  (["O", "AS", "A2"] as LevelKey[]).filter((l) => l === a || l === b).map((l) => LEVEL_SHORT[l]).join(" + ");
/** The level name to show for a class: its own, or "IG + AS" while it is taught together with another. */
export const levelName = (s: { level: LevelKey; cancelled?: boolean; joint?: { level: LevelKey } }, labels = LEVEL_LABEL) =>
  s.joint && !s.cancelled ? jointLabel(s.level, s.joint.level) : labels[s.level];

/** A weekly class. `days` (0 = Sunday … 6) overrides the schedule's class days. */
export interface WeekSlot extends Slot {
  days?: number[];
}

/** A change for one date: cancel a class, move it, or add an extra one. */
export interface Exception {
  date: string;
  level: LevelKey;
  subject: SubjectKey;
  cancelled?: boolean;
  /** New times for this date (or the times of an extra class). */
  start?: string;
  end?: string;
  extra?: boolean;
  /** Taught together with this other class on this date, in its room (same times, its link and recording). */
  joint?: { level: LevelKey; subject: SubjectKey; lead?: boolean };
}

export interface Schedule {
  termStarts: string;
  /** Class days, 0 = Sunday … 6 = Saturday. */
  days: number[];
  slots: WeekSlot[];
  exceptions: Exception[];
}

/**
 * A copy of the saved timetable (Hamza's, read 25 Dec 2026). Public pages show
 * these times, so it must match the portal: scripts/check-public-times.mjs
 * compares the two. IGCSE / O Level Accounting has no weekly class for now.
 */
const TIMETABLE: WeekSlot[] = [
  { level: "A2", subject: "Economics", start: "15:00", end: "15:40" },
  { level: "A2", subject: "Accounting", start: "15:40", end: "16:20" },
  { level: "A2", subject: "Business", start: "16:20", end: "17:00" },
  { level: "O", subject: "Economics", start: "17:00", end: "17:40" },
  { level: "O", subject: "Business", start: "17:40", end: "18:20" },
  { level: "AS", subject: "Economics", start: "19:00", end: "19:40" },
  { level: "AS", subject: "Business", start: "19:40", end: "20:20" },
  { level: "AS", subject: "Accounting", start: "20:20", end: "21:00" },
];

export const DEFAULT_SCHEDULE: Schedule = { termStarts: "2026-11-02", days: [1, 2, 3, 4], slots: TIMETABLE, exceptions: [] };

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
/** A real "HH:MM" time. A time box that was cleared gives "", which must never be saved. */
export const isTime = (v: string | undefined | null): v is string => HHMM.test(v ?? "");
const LEVELS: LevelKey[] = ["A2", "AS", "O"];
const SUBJECTS: SubjectKey[] = ["Economics", "Business", "Accounting"];

/** A clean copy, or null if anything is malformed (so a bad save can't break the portal). */
export function cleanSchedule(v: unknown): Schedule | null {
  const x = v as Partial<Schedule> | null;
  if (!x || typeof x.termStarts !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(x.termStarts)) return null;
  if (!Array.isArray(x.days) || !Array.isArray(x.slots) || !Array.isArray(x.exceptions)) return null;
  const okSlot = (s: Partial<Slot>) => LEVELS.includes(s.level!) && SUBJECTS.includes(s.subject!) && HHMM.test(s.start ?? "") && HHMM.test(s.end ?? "") && s.start! < s.end!;
  const days = x.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  const slots = x.slots.filter(okSlot).slice(0, 60).map((s) => ({
    level: s.level,
    subject: s.subject,
    start: s.start,
    end: s.end,
    ...(Array.isArray(s.days) ? { days: s.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6) } : {}),
  }));
  const exceptions = x.exceptions
    .filter((e) => /^\d{4}-\d{2}-\d{2}$/.test(e?.date ?? "") && LEVELS.includes(e.level) && SUBJECTS.includes(e.subject))
    .filter((e) => e.cancelled || !e.start || (HHMM.test(e.start) && HHMM.test(e.end ?? "") && e.start < e.end!))
    .slice(-200)
    .map((e) => ({ date: e.date, level: e.level, subject: e.subject, ...(e.cancelled ? { cancelled: true } : {}), ...(e.start ? { start: e.start, end: e.end } : {}), ...(e.extra ? { extra: true } : {}),
      ...(!e.cancelled && e.start && e.joint && LEVELS.includes(e.joint.level) && SUBJECTS.includes(e.joint.subject) && !(e.joint.level === e.level && e.joint.subject === e.subject)
        ? { joint: { level: e.joint.level, subject: e.joint.subject, ...(e.joint.lead ? { lead: true } : {}) } }
        : {}),
    }));
  return { termStarts: x.termStarts, days, slots: slots as WeekSlot[], exceptions: withBreaks(days, slots as WeekSlot[], withMakeUps(slots as WeekSlot[], exceptions as Exception[])) };
}

/**
 * Weeks off, first and last day included. Every weekly class in them is off, so
 * nobody is reminded of it, marked absent for it or offered it on the booking
 * form. A class Hamza adds or moves on one of those days still runs.
 */
export const BREAKS: Array<{ from: string; to: string }> = [
  // Winter break, classes resume Monday 4 January (Hamza, 25 Dec 2026).
  { from: "2026-12-25", to: "2027-01-03" },
];
/** Is this day inside a week off? A class put back on there is saved as an extra class: clearing its change leaves it off. */
export const inBreak = (date: string) => BREAKS.some((b) => date >= b.from && date <= b.to);
function withBreaks(days: number[], slots: WeekSlot[], exceptions: Exception[]): Exception[] {
  const out = [...exceptions];
  for (const b of BREAKS)
    for (let d = b.from; d <= b.to; d = addDays(d, 1))
      for (const s of slots) {
        if (!(s.days ?? days).includes(weekday(d))) continue;
        if (out.some((e) => e.date === d && e.level === s.level && e.subject === s.subject)) continue;
        out.push({ date: d, level: s.level, subject: s.subject, cancelled: true });
      }
  return out;
}

/**
 * Make-up days set in code: the usual classes, each level starting at the time
 * given (null keeps its usual time). Anything already saved for that class on
 * that date (a cancel, a move) wins, so the Classes page can still change them.
 */
const MAKE_UPS: Array<{ date: string; starts: Record<LevelKey, string | null> }> = [
  // Saturday 14 Nov 2026: A2 and IGCSE at their usual times, AS from 1:30 PM.
  { date: "2026-11-14", starts: { A2: null, O: null, AS: "13:30" } },
];
function withMakeUps(slots: WeekSlot[], exceptions: Exception[]): Exception[] {
  const out = [...exceptions];
  const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  for (const mu of MAKE_UPS) {
    for (const level of LEVELS) {
      const mine = slots.filter((x) => x.level === level).sort((a, b) => a.start.localeCompare(b.start));
      const seen = new Set<string>();
      const list = mine.filter((x) => !seen.has(x.subject) && seen.add(x.subject));
      if (!list.length) continue;
      const from = mu.starts[level];
      const shift = from ? mins(from) - mins(list[0].start) : 0;
      for (const x of list) {
        if (out.some((e) => e.date === mu.date && e.level === level && e.subject === x.subject)) continue;
        out.push({ date: mu.date, level, subject: x.subject, start: hhmm(mins(x.start) + shift), end: hhmm(mins(x.end) + shift), extra: true });
      }
    }
  }
  return out;
}

// The schedule in use. Pages set it once fetched (ScheduleGate), the server per run.
// Pages that show classes subscribe (useSchedule in lib/classes.ts) and re-render.
let active: Schedule = DEFAULT_SCHEDULE;
let loaded = false;
const listeners = new Set<() => void>();
export const getSchedule = () => active;
/** True once the saved timetable has been fetched (so edits never start from the default by mistake). */
export const scheduleLoaded = () => loaded;
export function setSchedule(s: Schedule | null) {
  const base = s ?? DEFAULT_SCHEDULE;
  // Make-up days and weeks off set in code apply whichever way the timetable arrived.
  active = { ...base, exceptions: withBreaks(base.days, base.slots, withMakeUps(base.slots, base.exceptions)) };
  loaded = true;
  listeners.forEach((l) => l());
}
export function subscribeSchedule(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** One change to one class on one date (null clears it). Applied on the server to the latest timetable. */
export interface DayChange {
  date: string;
  level: LevelKey;
  subject: SubjectKey;
  change: Omit<Exception, "date" | "level" | "subject"> | null;
}

/** Apply a one-day change, and drop changes older than a week (they no longer matter). */
export function applyDayChange(s: Schedule, c: DayChange, today: string): Schedule {
  const keep = s.exceptions.filter((e) => e.date >= addDays(today, -7) && !(e.date === c.date && e.level === c.level && e.subject === c.subject));
  return { ...s, exceptions: c.change ? [...keep, { date: c.date, level: c.level, subject: c.subject, ...c.change }] : keep };
}

/** Match the database class/subject rows to the timetable by name. */
export function levelOf(c: Pick<ClassItem, "name">): LevelKey | null {
  const n = c.name.toLowerCase();
  if (n.includes("a2")) return "A2";
  if (/\bas\b/.test(n)) return "AS";
  if (n.includes("igcse") || n.includes("o-level") || n.includes("o level")) return "O";
  return null;
}
export function subjectOf(s: Pick<SubjectItem, "name">): SubjectKey | null {
  const n = s.name.toLowerCase();
  if (n.startsWith("econ")) return "Economics";
  if (n.startsWith("bus")) return "Business";
  if (n.startsWith("acc")) return "Accounting";
  return null;
}

/** Today's date in Pakistan as YYYY-MM-DD. */
// One formatter, made once: building a new one per call was about 60 times slower, and the register calls this per row.
const PK_YMD = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" });
export const pkDate = (ms: number) => PK_YMD.format(ms);
export const addDays = (ymd: string, n: number) => {
  const d = new Date(`${ymd}T12:00:00+05:00`);
  d.setUTCDate(d.getUTCDate() + n);
  return pkDate(+d);
};
const weekday = (ymd: string) => new Date(`${ymd}T12:00:00+05:00`).getUTCDay();
/** Any class on this date (weekly ones from term start, or an extra one). */
export const isClassDay = (ymd: string) =>
  (ymd >= active.termStarts && active.slots.some((s) => (s.days ?? active.days).includes(weekday(ymd)))) ||
  active.exceptions.some((e) => e.date === ymd && e.extra && !e.cancelled);
/** Milliseconds for a Pakistan wall-clock time on a date. */
export const at = (ymd: string, hhmm: string) => +new Date(`${ymd}T${hhmm}:00+05:00`);
export const timeLabel = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")}`;
};
/** "15:30" → "3:30 PM". */
export const clock = (hhmm: string) => `${timeLabel(hhmm)} ${Number(hhmm.slice(0, 2)) < 12 ? "AM" : "PM"}`;
/** True on a phone set to another time zone (the Gulf): times then need saying both ways. */
const awayFromPakistan = (ms: number) =>
  typeof window !== "undefined" && Intl.DateTimeFormat().resolvedOptions().timeZone !== "Asia/Karachi" && new Date(ms).getTimezoneOffset() !== -300;
const localClock = (ms: number) => new Date(ms).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
/** A class time as the student should read it: "3:30 PM", or in Dubai "2:30 PM your time (3:30 PM Pakistan)". */
export const clockHere = (ymd: string, hhmm: string) =>
  awayFromPakistan(at(ymd, hhmm)) ? `${localClock(at(ymd, hhmm))} your time (${clock(hhmm)} Pakistan)` : clock(hhmm);
/** A class range the same way: "3:30 to 5:30 PM", or "2:30 PM to 4:30 PM your time (3:30 to 5:30 PM Pakistan)". */
export const spanHere = (ymd: string, a: string, b: string) =>
  awayFromPakistan(at(ymd, a)) ? `${localClock(at(ymd, a))} to ${localClock(at(ymd, b))} your time (${span(a, b)} Pakistan)` : span(a, b);
/** "3:30 to 4:10 PM", or "11:30 AM to 12:10 PM" when it crosses noon. */
export const span = (a: string, b: string) =>
  clock(a).slice(-2) === clock(b).slice(-2) ? `${timeLabel(a)} to ${clock(b)}` : `${clock(a)} to ${clock(b)}`;

export interface DaySlot extends Slot {
  date: string;
  /** Called off for this date (Hamza still sees it, students don't). */
  cancelled?: boolean;
  /** One-off: moved or extra for this date. */
  changed?: boolean;
  /** Not on the weekly timetable: added for this date only. */
  extra?: boolean;
  /**
   * Taught together with another class on this date. `follows`: this class
   * sits in the other one's room (its link, its recording); the other leads.
   */
  joint?: { level: LevelKey; subject: SubjectKey; follows: boolean };
  classId: string;
  subjectId: string;
  startMs: number;
  endMs: number;
}

type DayClass = Slot & Pick<DaySlot, "cancelled" | "changed" | "extra" | "joint">;

/**
 * A timetable's classes on a date with that date's changes applied, cancelled
 * ones included and flagged. No database needed, so the public booking form
 * reads a day exactly as the portal does.
 */
export function classesOn(schedule: Schedule, date: string): DayClass[] {
  const wd = weekday(date);
  const weekly: DayClass[] =
    date >= schedule.termStarts ? schedule.slots.filter((s) => (s.days ?? schedule.days).includes(wd)).map((s) => ({ ...s })) : [];
  for (const e of schedule.exceptions.filter((x) => x.date === date)) {
    const i = weekly.findIndex((s) => s.level === e.level && s.subject === e.subject);
    if (e.extra) {
      if (i < 0 && e.start && e.end) weekly.push({ level: e.level, subject: e.subject, start: e.start, end: e.end, changed: true, extra: true, cancelled: e.cancelled });
      else if (i >= 0 && e.cancelled) weekly[i].cancelled = true;
      continue;
    }
    if (i < 0) continue;
    if (e.cancelled) weekly[i].cancelled = true;
    else if (e.start && e.end) weekly[i] = { ...weekly[i], start: e.start, end: e.end, changed: true };
  }
  // Taught together: only while both are on, at the very same time (moving or
  // cancelling either one afterwards quietly ends it).
  for (const e of schedule.exceptions.filter((x) => x.date === date && x.joint && !x.joint.lead && !x.cancelled)) {
    const me = weekly.find((s) => s.level === e.level && s.subject === e.subject);
    const lead = weekly.find((s) => s.level === e.joint!.level && s.subject === e.joint!.subject);
    if (!me || !lead || me.cancelled || lead.cancelled || lead.joint || me.start !== lead.start || me.end !== lead.end) continue;
    me.joint = { level: lead.level, subject: lead.subject, follows: true };
    lead.joint = { level: me.level, subject: me.subject, follows: false };
  }
  return weekly;
}

/**
 * Every slot on a date, with that date's changes applied and joined to the
 * database ids (slots with no match are skipped). Cancelled classes are
 * included and flagged; use `liveSlotsOn` for what actually happens.
 */
export function slotsOn(db: Pick<Database, "classes" | "subjects">, date: string): DaySlot[] {
  const weekly = classesOn(active, date);
  if (!weekly.length) return [];
  const classId = new Map<LevelKey, string>();
  for (const c of db.classes) {
    const l = levelOf(c);
    if (l && !classId.has(l)) classId.set(l, c.id);
  }
  const subjectId = new Map<SubjectKey, string>();
  for (const s of db.subjects) {
    const k = subjectOf(s);
    if (k && !subjectId.has(k)) subjectId.set(k, s.id);
  }
  return weekly
    .flatMap((s) => {
      const c = classId.get(s.level);
      const sub = subjectId.get(s.subject);
      if (!c || !sub) return [];
      return [{ ...s, date, classId: c, subjectId: sub, startMs: at(date, s.start), endMs: at(date, s.end) }];
    })
    .sort((a, b) => a.startMs - b.startMs);
}

/**
 * When this level's next class in this subject starts (the next two weeks), or
 * null. Homework set after a class is due at the start of the next one.
 */
export function nextClassStart(db: Pick<Database, "classes" | "subjects">, classId: string, subjectId: string, fromMs: number): number | null {
  const today = pkDate(fromMs);
  for (let i = 0; i <= 14; i++) {
    const hit = slotsOn(db, addDays(today, i)).find((s) => !s.cancelled && s.classId === classId && s.subjectId === subjectId && s.startMs > fromMs);
    if (hit) return hit.startMs;
  }
  return null;
}

/*
 * The week in words, for the public pages. Every page that names the class days
 * or a class time takes it from here, so a timetable change reaches all of them.
 */
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const COUNT_WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven"];
/** Monday 0 … Sunday 6, so a week reads from Monday. */
const fromMonday = (d: number) => (d + 6) % 7;
const andList = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
/** The weekdays with a weekly class, Monday first (0 = Sunday … 6 = Saturday). */
export const classDays = (s: Schedule = DEFAULT_SCHEDULE) =>
  [...new Set(s.slots.flatMap((x) => x.days ?? s.days))].sort((a, b) => fromMonday(a) - fromMonday(b));
/** The same as names, "Monday", "Tuesday" and so on. */
export const classDayNames = (s?: Schedule) => classDays(s).map((d) => DAY_NAMES[d]);
/** "Monday to Thursday", or "Monday, Wednesday and Thursday" when the days are not in a row. */
export function classDaysWords(s?: Schedule): string {
  const days = classDays(s);
  const names = classDayNames(s);
  const inARow = days.length > 2 && fromMonday(days[days.length - 1]) - fromMonday(days[0]) === days.length - 1;
  return inARow ? `${names[0]} to ${names[names.length - 1]}` : andList(names);
}
/** "four days a week". */
export const daysAWeekWords = (s?: Schedule) => `${COUNT_WORDS[classDays(s).length]} day${classDays(s).length === 1 ? "" : "s"} a week`;

/** This subject's weekly class at a level, "5:00 to 5:40 PM", or null when it has none at the moment. */
export function weeklyTime(level: LevelKey, subject: string): string | null {
  const slot = DEFAULT_SCHEDULE.slots.find((x) => x.level === level && x.subject === subject);
  return slot ? span(slot.start, slot.end) : null;
}
/** What a page says in the place of a time when there is no weekly class. */
export const nextClassWords = (subject: string) => `Message me for the next ${subject} class`;

/** Each level's weekly block, first class start to last class end, Pakistan time. A level with no classes is left out. */
export function levelBlocks() {
  return (["A2", "O", "AS"] as LevelKey[]).flatMap((level) => {
    const slots = DEFAULT_SCHEDULE.slots.filter((s) => s.level === level).sort((a, b) => a.start.localeCompare(b.start));
    if (!slots.length) return [];
    return [{ level, from: slots[0].start, to: slots.reduce((m, s) => (s.end > m ? s.end : m), ""), subjects: slots.map((s) => s.subject as string) }];
  });
}
/** One line for under a table of times, naming any class that has no weekly time just now, or null. */
export function noClassLine(): string | null {
  const gone = (["O", "AS", "A2"] as LevelKey[]).flatMap((level) =>
    [...SUBJECTS].sort().filter((x) => !weeklyTime(level, x)).map((x) => `${LEVEL_LABEL[level]} ${x}`),
  );
  if (!gone.length) return null;
  return `There is no weekly ${andList(gone)} class just now. Message me for the next one.`;
}

/**
 * The same for one subject at one level, named as the pages name it ("O Level", "IGCSE",
 * "O Level / IGCSE", "AS and A Level"), or null while it has a weekly class.
 */
export function noWeeklyClass(level: string, subject: string): string | null {
  const o = /O Level|IGCSE/.test(level);
  if ((o ? (["O"] as const) : (["AS", "A2"] as const)).some((k) => weeklyTime(k, subject))) return null;
  return `There is no weekly ${o ? "O Level and IGCSE" : "A Level"} ${subject} class just now.`;
}

/** "15:00" as "3 pm" and "15:40" as "3:40 pm", for a time inside a sentence. */
export const timeWords = (hhmm: string) => clock(hhmm).replace(":00", "").toLowerCase();
/**
 * When the first class starts and the last one ends, in words, on a clock that
 * many hours behind Pakistan: the whole day, or one level's block.
 */
export function classHours(hoursBehind = 0, level?: LevelKey): { from: string; to: string } {
  const blocks = levelBlocks().filter((b) => !level || b.level === level);
  const back = (t: string) => `${String((Number(t.slice(0, 2)) - hoursBehind + 24) % 24).padStart(2, "0")}${t.slice(2)}`;
  const from = blocks.reduce((m, b) => (b.from < m ? b.from : m), "23:59");
  const to = blocks.reduce((m, b) => (b.to > m ? b.to : m), "00:00");
  return { from: timeWords(back(from)), to: timeWords(back(to)) };
}

/** Classes that are actually happening on a date. */
export const liveSlotsOn = (db: Pick<Database, "classes" | "subjects">, date: string) => slotsOn(db, date).filter((s) => !s.cancelled);

/**
 * The slots a student sits: their own level and subjects, falling back to the
 * cohort's when the student has none set, and to all three subjects after that.
 */
export function slotsForStudent(db: Database, student: Student, date: string): DaySlot[] {
  const cohort = db.cohorts.find((c) => c.id === student.cohortId);
  const classes = student.classIds.length ? student.classIds : (cohort?.classIds ?? []);
  return liveSlotsOn(db, date).filter((s) => {
    if (!classes.includes(s.classId)) return false;
    // Two levels (AS and A2): only the subjects they take at this one.
    const subjects = subjectsAtLevel(student, s.classId, cohort?.subjectIds);
    return !subjects.length || subjects.includes(s.subjectId);
  });
}

export const slotKey = (s: { date: string; classId: string; subjectId: string }) => `${s.date}|${s.classId}|${s.subjectId}`;

/** Only links that are real https addresses get saved. */
export const looksLikeLink = (v: string) => /^https:\/\/\S+$/.test(v.trim());

/**
 * What was pasted, as a link: the first https address inside it (a copied
 * WhatsApp line like "Join here: https://meet.google.com/abc"), or a bare
 * "meet.google.com/abc" with https:// put in front. Anything else comes back
 * trimmed, for `looksLikeLink` to judge.
 */
export function tidyLink(v: string): string {
  const t = v.trim();
  const found = t.match(/https:\/\/[^\s<>"']+/i)?.[0];
  if (found) return found.replace(/[),.;]+$/, "");
  // A Meet address without https:// inside a copied line ("Join: meet.google.com/abc-defg-hij").
  const meet = t.match(/\bmeet\.google\.com\/[a-z0-9-]+/i)?.[0];
  if (meet) return `https://${meet}`;
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+\/\S+$/i.test(t) ? `https://${t}` : t;
}

/** A class's own whiteboard page: one per class and subject on the weekly timetable. */
export interface ClassBoardPage {
  id: string;
  title: string;
  classId: string;
  subjectId: string;
}

/** Each class's whiteboard page id ("k-<class>-<subject>"), the same one its lessons open. */
export const classPageId = (classId: string, subjectId: string) => `k-${classId}-${subjectId}`.replace(/[^a-z0-9-]/gi, "");

/**
 * Every class on the weekly timetable as a whiteboard page, so each one is there to write on before
 * its first lesson. Listed in the order the classes run in the day (by start time: the saved list
 * keeps its old order when times are swapped). Classes with no match in the database are skipped.
 * IGCSE Accounting has a page even while it is not on the timetable, after the other IGCSE classes.
 * Only a page: the countdown and the page that opens by itself read the timetable, so they start
 * once the class is added there (and it then takes its place by time, with the same page).
 */
export function classBoardPages(db: Pick<Database, "classes" | "subjects">): ClassBoardPage[] {
  const classId = new Map<LevelKey, string>();
  for (const c of db.classes) {
    const l = levelOf(c);
    if (l && !classId.has(l)) classId.set(l, c.id);
  }
  const subjectId = new Map<SubjectKey, string>();
  for (const s of db.subjects) {
    const k = subjectOf(s);
    if (k && !subjectId.has(k)) subjectId.set(k, s.id);
  }
  const out: ClassBoardPage[] = [];
  const seen = new Set<string>();
  const listed: Array<Pick<Slot, "level" | "subject">> = active.slots.toSorted((a, b) => a.start.localeCompare(b.start));
  if (!listed.some((s) => s.level === "O" && s.subject === "Accounting")) {
    const lastO = listed.findLastIndex((s) => s.level === "O");
    listed.splice(lastO < 0 ? listed.length : lastO + 1, 0, { level: "O", subject: "Accounting" });
  }
  for (const s of listed) {
    const c = classId.get(s.level);
    const sub = subjectId.get(s.subject);
    if (!c || !sub) continue;
    const id = classPageId(c, sub);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ id, title: `${LEVEL_LABEL[s.level]} ${s.subject}`, classId: c, subjectId: sub });
  }
  return out;
}
