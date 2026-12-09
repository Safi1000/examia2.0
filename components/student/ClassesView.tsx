"use client";

import { useAuth } from "@/lib/auth-context";
import { useNow } from "@/hooks/useNow";
import { useDatabase } from "@/lib/data/store";
import { joinedMs, studentById } from "@/lib/data/selectors";
import { ClassNow } from "@/components/student/ClassNow";
import { Badge, Icon, Skeleton } from "@/components/ui";
import type { Student } from "@/types";
import type { Database } from "@/lib/data/seed";
import { useSchedule, LEVEL_LABEL, levelName, RECORDING_HOURS, getSchedule, addDays, isClassDay, levelOf, pkDate, slotKey, slotsForStudent, slotsOn, span, useClassLinks } from "@/lib/classes";
import { anythingOpen, useRecordingRows, useStudentAccess, type RecordingRow } from "@/lib/recordings";
import { openUntil } from "@/lib/recording-access";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { RecordingPlayer } from "@/components/student/RecordingPlayer";
import { driveFileId, playsBetterInDrive, watchPatch } from "@/lib/watch";
import { cn } from "@/lib/cn";
import { subjectsAtLevel } from "@/lib/levels";
import { PageHeader, SectionTitle } from "@/components/student/PortalKit";
import { segmentGroup, segmentItem } from "@/components/ui/Segmented";
import { buttonClasses } from "@/components/ui/Button";
import { formatRelative } from "@/lib/time";

/**
 * The student's classes that were called off on a date. `slotsForStudent`
 * leaves them out; the timetable shows them struck through instead, so nobody
 * waits for a class that isn't on. Same level and subject rules as there.
 */
function cancelledFor(db: Database, student: Student, date: string) {
  const cohort = db.cohorts.find((c) => c.id === student.cohortId);
  const classes = student.classIds.length ? student.classIds : (cohort?.classIds ?? []);
  return slotsOn(db, date).filter((s) => {
    if (!s.cancelled || !classes.includes(s.classId)) return false;
    const subjects = subjectsAtLevel(student, s.classId, cohort?.subjectIds);
    return !subjects.length || subjects.includes(s.subjectId);
  });
}

const dayName = (ymd: string) => new Date(`${ymd}T12:00:00+05:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });

/** True on a phone set to another time zone (the Gulf). Pakistan is five hours ahead of UTC all year. */
const away = (ms: number) => new Date(ms).getTimezoneOffset() !== -300;
/** A moment on the phone's own clock: "6:30 PM". */
const ownClock = (ms: number) => new Date(ms).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
/** When a recording closes, on the phone's own clock: "Wed, 9:30 PM" (the same as Pakistan time in Pakistan). */
const closesLabel = (ms: number) =>
  `${new Date(ms).toLocaleDateString("en-GB", { weekday: "short" })}, ${ownClock(ms)}${away(ms) ? " your time" : ""}`;

/**
 * The student's daily timetable and the recordings of past classes. `only`:
 * the Recordings page, which is this same list without the timetable above it.
 */
export function ClassesView({ only }: { only?: "recordings" }) {
  const { session, profile, updateProfile } = useAuth();
  const watched = new Set(profile.watched ?? []);
  // A Drive recording plays here, inside the portal; any other link opens in a new tab as before.
  const [playing, setPlaying] = useState<{ key: string; fileId: string; url: string; title: string; sub: string } | null>(null);
  const playingKey = playing?.key;
  const addTime = useCallback((sec: number) => { if (playingKey) updateProfile(watchPatch(playingKey, sec)); }, [playingKey, updateProfile]);
  const closePlayer = useCallback(() => setPlaying(null), []);
  const watch = (e: React.MouseEvent, key: string, url: string, title: string, sub: string) => {
    updateProfile(watchPatch(key, 0));
    const fileId = driveFileId(url);
    // iPhone and iPad: the link opens Google Drive itself (see playsBetterInDrive).
    if (!fileId || e.metaKey || e.ctrlKey || e.shiftKey || playsBetterInDrive()) return;
    e.preventDefault();
    setPlaying({ key, fileId, url, title, sub });
  };
  const db = useDatabase();
  const nowMs = useNow();
  const student = session?.studentId ? studentById(db, session.studentId) : null;
  const today = pkDate(nowMs);
  // Recordings stay open for 2 days, so three days back covers every one still open.
  const from = addDays(today, -3);
  // Check for fresh links only around class time, not every 20 s all day.
  const nearClass = !!student && slotsForStudent(db, student, today).some((s) => nowMs >= s.startMs - 20 * 60_000 && nowMs < s.endMs);
  const { links, ready } = useClassLinks(from, today, false, nearClass);
  const severalLevels = !!student && new Set((student.classIds.length ? student.classIds : (db.cohorts.find((c) => c.id === student.cohortId)?.classIds ?? []))).size > 1;
  const schedule = useSchedule(); // re-render when the timetable loads or changes

  // The timetable is the same every class day, so show one (the next) day's slots.
  // Once today's last class has ended, tomorrow's is what matters.
  const doneToday = !!student && slotsForStudent(db, student, today).length > 0 && slotsForStudent(db, student, today).every((s) => s.endMs <= nowMs);
  let day = today < schedule.termStarts ? schedule.termStarts : doneToday ? addDays(today, 1) : today;
  const mine = (d: string) => (student ? [...slotsForStudent(db, student, d), ...cancelledFor(db, student, d)].sort((a, b) => a.startMs - b.startMs) : []);
  // The next day this student has a class. Any class day would do when everyone
  // sits every day, but a subject that runs on some days only left its students
  // looking at "once I add your level and subjects" on the days in between.
  let slots = mine(day);
  for (let i = 1, d = day; !slots.length && i <= 14; i++) {
    d = addDays(d, 1);
    const found = mine(d);
    if (found.length) {
      day = d;
      slots = found;
    }
  }
  // Nothing in the next two weeks: fall back to the next class day (and the note below).
  if (!slots.length) for (let i = 0; i < 7 && !isClassDay(day); i++) day = addDays(day, 1);

  // Hamza can open older recordings for a while (a catch-up window, or one recording).
  const access = useStudentAccess(session?.studentId ?? null);
  const olderOpen = !!student && anythingOpen(access, nowMs);
  const { rows: olderRows } = useRecordingRows(olderOpen);

  const recordings = openRecordings(db, student, links, access, olderRows, nowMs);

  // Home's "Watch" on a class recording opens here with ?watch=<class key>: open that
  // recording's player straight away (once), as if Watch had been tapped on this page.
  const autoOpened = useRef(false);
  useEffect(() => {
    if (autoOpened.current || !recordings.length || typeof window === "undefined") return;
    const want = new URLSearchParams(window.location.search).get("watch");
    if (!want) return;
    autoOpened.current = true;
    const r = recordings.find((x) => x.key === want);
    if (!r?.url) return;
    updateProfile(watchPatch(want, 0));
    const fileId = driveFileId(r.url);
    // iPhone and iPad: straight to Google Drive, which plays the whole class.
    if (fileId && playsBetterInDrive()) window.location.assign(r.url);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    else if (fileId) setPlaying({ key: want, fileId, url: r.url, title: r.subject, sub: dayName(r.date) });
    else window.open(r.url, "_blank", "noopener,noreferrer");
  }, [recordings, updateProfile]);

  const pending = student && !access.off ? pendingRecordings(db, student, links, nowMs) : [];

  if (!student) return null;

  return (
    <div className="mx-auto max-w-3xl px-5 pb-16 pt-6 sm:px-6 sm:pt-8">
      <div className="rise space-y-10">
      {only ? (
        <PageHeader title="Recordings" />
      ) : (
      <>
      <PageHeader title="Classes" eyebrow={`${dayRange(schedule.days)}, Pakistan time`}>
        {today < getSchedule().termStarts && (
          <p>
            Classes start on {new Date(`${getSchedule().termStarts}T12:00:00+05:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}.
          </p>
        )}
      </PageHeader>

      {/* Live classes off for this student (taught in person): the timetable only, no Join and no link. */}
      {access.live !== false && <ClassNow db={db} student={student} nowMs={nowMs} canJoin={access.live === true} />}

      <section>
        <SectionTitle action={<span className="font-semibold text-ink-2">{day === today ? "Today" : dayName(day)}</span>}>Your timetable</SectionTitle>
        {slots.length ? (
          <ul>
            {slots.map((s) => (
              <li key={slotKey(s)} className="flex min-h-12 items-center justify-between gap-4 py-2">
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className={cn("text-base font-semibold", s.cancelled ? "text-ink-3 line-through" : "text-ink")}>{s.subject}</span>
                    {s.cancelled ? (
                      <Badge className="px-2 text-xs">Cancelled</Badge>
                    ) : s.extra ? (
                      <Badge className="px-2 text-xs">Extra</Badge>
                    ) : s.changed ? (
                      <Badge className="px-2 text-xs">Moved</Badge>
                    ) : null}
                  </span>
                  {(severalLevels || (s.joint && !s.cancelled)) && (
                    <span className="block text-sm text-ink-3">
                      {severalLevels ? levelName(s) : ""}
                      {s.joint && !s.cancelled ? (severalLevels ? ", joint class" : "Joint class") : ""}
                    </span>
                  )}
                </span>
                <span className="shrink-0 text-right">
                  <span className={cn("block text-sm tabular-nums", s.cancelled ? "text-ink-3 line-through" : "text-ink-2")}>{span(s.start, s.end)}</span>
                  {/* The page is in Pakistan time; a phone set to another zone gets its own start time too. */}
                  {!s.cancelled && away(s.startMs) && (
                    <span className="mt-0.5 block text-sm text-ink-3 tabular-nums">
                      {ownClock(s.startMs)} to {ownClock(s.endMs)} your time
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-base text-ink-2">Your timetable shows here once I add your level and subjects.</p>
        )}
      </section>
      </>
      )}

      {access.off ? (
        <section>
          {!only && <SectionTitle>Recordings</SectionTitle>}
          <p className="text-base text-ink-2">Recordings aren&apos;t switched on for you. If you need one, message me and I&apos;ll open it.</p>
        </section>
      ) : (
      <RecordingList
        items={recordings}
        pending={pending}
        ready={ready}
        nowMs={nowMs}
        watched={watched}
        onWatch={watch}
        page={!!only}
      />
      )}
      {only && (
        <Link href="/classes" className="row-link -mt-4 flex min-h-12 items-center gap-2 text-sm font-semibold text-ink-2 outline-none focus-visible:ring-2 focus-visible:ring-brand">
          Full timetable
          <Icon.ChevronRight className="h-4 w-4 shrink-0" />
        </Link>
      )}
      {playing && <RecordingPlayer fileId={playing.fileId} url={playing.url} title={playing.title} sub={playing.sub} onTime={addTime} onClose={closePlayer} />}
      </div>
    </div>
  );
}

type RecordingItem = RecordingRow & { closesAt: number; subject: string; level: string; endMs: number };
type PendingSlot = ReturnType<typeof slotsForStudent>[number];
/** Under this long left, an unwatched recording says when it closes, in red. */
const SOON_MS = 6 * 3_600_000;

/**
 * Every recording this student can open now, newest first, from two sources:
 * the last few days' classes (each open 48 hours after it ends) and older
 * classes Hamza has opened (a catch-up window, or one recording). Shared by
 * Classes, the Recordings page and Home's Recordings row, so they always agree.
 */
export function openRecordings(db: Database, student: Student | null, links: ClassLinks, access: Access, olderRows: RecordingRow[], nowMs: number): RecordingItem[] {
  if (!student || access.off) return [];
  const today = pkDate(nowMs);
  const from = addDays(today, -3);
  const olderOpen = anythingOpen(access, nowMs);
  // Each of my classes, and when it ended (its recording closes 48 hours later).
  const ended = new Map<string, number>();
  for (let d = from; d <= today; d = addDays(d, 1))
    for (const s of slotsForStudent(db, student, d)) {
      // Only classes from after they joined.
      if (s.endMs < joinedMs(student)) continue;
      ended.set(slotKey(s), s.endMs);
    }
  const describe = (classId: string, subjectId: string) => {
    const cls = db.classes.find((c) => c.id === classId);
    const lvl = cls ? levelOf(cls) : null;
    return { subject: db.subjects.find((s) => s.id === subjectId)?.name ?? "Class", level: lvl ? LEVEL_LABEL[lvl] : (cls?.name ?? "") };
  };
  const out = new Map<string, RecordingItem>();
  for (const l of links) {
    const key = slotKey(l);
    if (!l.recordingUrl || !ended.has(key)) continue;
    const endMs = ended.get(key)!;
    const closesAt = openUntil(key, l.date, endMs + RECORDING_HOURS * 3_600_000, access, nowMs);
    if (closesAt > nowMs) out.set(key, { key, date: l.date, classId: l.classId, subjectId: l.subjectId, url: l.recordingUrl, closesAt, endMs, ...describe(l.classId, l.subjectId) });
  }
  if (olderOpen) {
    // Older recordings: my own levels and subjects only.
    const cohort = db.cohorts.find((c) => c.id === student.cohortId);
    const classes = student.classIds.length ? student.classIds : (cohort?.classIds ?? []);
    const mine = (classId: string, subjectId: string) => {
      if (!classes.includes(classId)) return false;
      const subjects = subjectsAtLevel(student, classId, cohort?.subjectIds);
      return !subjects.length || subjects.includes(subjectId);
    };
    for (const r of olderRows) {
      if (out.has(r.key) || r.date > today || !mine(r.classId, r.subjectId)) continue;
      const closesAt = openUntil(r.key, r.date, 0, access, nowMs);
      if (closesAt > nowMs) out.set(r.key, { ...r, closesAt, endMs: 0, ...describe(r.classId, r.subjectId) });
    }
  }
  // Newest first: by date, then the later class that day, then by subject.
  return [...out.values()].sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : b.endMs - a.endMs || a.subject.localeCompare(b.subject)));
}

/**
 * My classes that ended in the last 3 hours with no recording yet: Meet takes
 * 30 to 60 minutes to save one, so say it is coming rather than show nothing.
 */
export function pendingRecordings(db: Database, student: Student, links: ClassLinks, nowMs: number) {
  return slotsForStudent(db, student, pkDate(nowMs))
    .filter((s) => nowMs >= s.endMs && nowMs < s.endMs + 3 * 3_600_000)
    .filter((s) => !links.some((l) => slotKey(l) === slotKey(s) && l.recordingUrl))
    .reverse();
}

type ClassLinks = ReturnType<typeof useClassLinks>["links"];
type Access = ReturnType<typeof useStudentAccess>;

/** "Business Studies" is "Business" on a switch, so three subjects fit a phone. */
const shortSubject = (s: string) => s.replace(/ Studies$/, "");
/** Monday of the week a date falls in, as YYYY-MM-DD. */
const weekStart = (ymd: string) => addDays(ymd, -((new Date(`${ymd}T12:00:00+05:00`).getUTCDay() + 6) % 7));
const longDay = (ymd: string) => new Date(`${ymd}T12:00:00+05:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" });

/**
 * Every recording the student can open now, grouped by day, newest first.
 * The closing rule is said once, above the list. The newest class not yet
 * watched carries the one gold Watch; watched ones get a quiet tick. The
 * latest two class days show; anything older folds away by week, then month,
 * and opens when tapped. No boxes: space does the separating.
 */
function RecordingList({
  items,
  pending,
  ready,
  nowMs,
  watched,
  onWatch,
  page,
}: {
  /** The Recordings page: no "Recordings" heading above the list (the page title is that). */
  page?: boolean;
  items: RecordingItem[];
  pending: PendingSlot[];
  ready: boolean | null;
  nowMs: number;
  watched: Set<string>;
  onWatch: (e: React.MouseEvent, key: string, url: string, title: string, sub: string) => void;
}) {
  const [subject, setSubject] = useState<string | null>(null);
  const [openFolds, setOpenFolds] = useState<Set<string>>(new Set());
  const subjects = [...new Set(items.map((i) => i.subject))].sort();
  const chosen = subject && subjects.includes(subject) ? subject : null;
  const list = items.filter((i) => !chosen || i.subject === chosen);
  const twoLevels = new Set(items.map((i) => i.classId)).size > 1;
  const today = pkDate(nowMs);

  // Days, newest first.
  const days: Array<{ date: string; rows: RecordingItem[] }> = [];
  for (const r of list) {
    if (days[days.length - 1]?.date !== r.date) days.push({ date: r.date, rows: [] });
    days[days.length - 1].rows.push(r);
  }
  // The latest two class days stay open; the rest fold by week, then by month.
  const SHOWN = 2;
  const shown = days.slice(0, SHOWN);
  const folds: Array<{ name: string; count: number; days: typeof days }> = [];
  const thisWeek = weekStart(today);
  const lastWeek = addDays(thisWeek, -7);
  const foldName = (d: string) => {
    if (d >= thisWeek) return "Earlier this week";
    if (d >= lastWeek) return "Last week";
    if (d.slice(0, 7) === today.slice(0, 7)) return "Earlier this month";
    return new Date(`${d}T12:00:00+05:00`).toLocaleDateString("en-GB", d.slice(0, 4) === today.slice(0, 4) ? { month: "long" } : { month: "long", year: "numeric" });
  };
  for (const d of days.slice(SHOWN)) {
    const name = foldName(d.date);
    if (folds[folds.length - 1]?.name !== name) folds.push({ name, count: 0, days: [] });
    const f = folds[folds.length - 1];
    f.days.push(d);
    f.count += d.rows.length;
  }
  const dayLabel = (d: string) => (d === today ? "Today" : d === addDays(today, -1) ? "Yesterday" : longDay(d));
  // The one gold button: the newest recording not watched yet.
  const nextUp = list.find((r) => !watched.has(r.key))?.key;

  // A catch-up window Hamza opened: say until when, once.
  const catchUpEnds = Math.max(0, ...items.filter((i) => i.endMs === 0).map((i) => i.closesAt));
  const sub = catchUpEnds ? `Past classes are open until ${closesLabel(catchUpEnds)}` : "Each recording stays open for 2 days after class";

  const row = (r: RecordingItem) => {
    const seen = watched.has(r.key);
    const soon = !seen && r.closesAt - nowMs < SOON_MS;
    return (
      <li key={r.key}>
        <a
          href={r.url}
          target="_blank"
          rel="noreferrer"
          onClick={(e) => onWatch(e, r.key, r.url, r.subject, dayName(r.date))}
          className="row-link -mx-3 flex min-h-12 items-center justify-between gap-4 rounded-tile px-3 py-2 outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          <span className="min-w-0">
            <span className="block text-base font-semibold text-ink">{r.subject}</span>
            {(twoLevels && r.level) || soon ? (
              <span className="block text-sm text-ink-3 tabular-nums">
                {twoLevels && r.level ? r.level : ""}
                {twoLevels && r.level && soon ? ", " : ""}
                {soon && <span className="font-semibold text-error">closes {formatRelative(new Date(r.closesAt).toISOString(), nowMs)}</span>}
              </span>
            ) : null}
          </span>
          {seen ? (
            <span className="inline-flex shrink-0 items-center gap-1.5 text-sm text-ink-3">
              <Icon.Check className="h-4 w-4" /> Watched
            </span>
          ) : r.key === nextUp ? (
            <span className={buttonClasses({ size: "sm" })}>Watch</span>
          ) : (
            <Icon.ChevronRight className="h-4 w-4 shrink-0 text-ink-3" />
          )}
        </a>
      </li>
    );
  };
  const dayBlock = (d: { date: string; rows: RecordingItem[] }, first?: boolean) => (
    <div key={d.date}>
      <p className="label-quiet mb-1 text-ink-3">{dayLabel(d.date)}</p>
      <ul>
        {first &&
          d.date === today &&
          pending.map((p) => (
            <li key={slotKey(p)} className="flex min-h-12 items-center justify-between gap-4 py-2">
              <span className="text-base font-semibold text-ink-2">{p.subject}</span>
              <span className="text-sm text-ink-3">On its way</span>
            </li>
          ))}
        {d.rows.map(row)}
      </ul>
    </div>
  );
  // Classes that just ended with nothing recorded yet today: they still get a "Today" group.
  const pendingAlone = pending.length > 0 && shown[0]?.date !== today;

  return (
    <section>
      {page ? <p className="text-sm text-ink-3">{sub}</p> : <SectionTitle sub={sub}>Recordings</SectionTitle>}
      {subjects.length > 1 && (
        <div className={cn(segmentGroup, "mt-5 flex w-full")} role="group" aria-label="Subject">
          <button type="button" className={cn(segmentItem(!chosen), "flex-auto !px-1.5")} aria-pressed={!chosen} onClick={() => setSubject(null)}>
            All
          </button>
          {subjects.map((s) => (
            <button key={s} type="button" className={cn(segmentItem(chosen === s), "flex-auto !px-1.5")} aria-pressed={chosen === s} onClick={() => setSubject(s)}>
              {shortSubject(s)}
            </button>
          ))}
        </div>
      )}
      {items.length || pending.length ? (
        <div className="mt-7 space-y-7">
          {pendingAlone && (
            <div>
              <p className="label-quiet mb-1 text-ink-3">Today</p>
              <ul>
                {pending.map((p) => (
                  <li key={slotKey(p)} className="flex min-h-12 items-center justify-between gap-4 py-2">
                    <span className="text-base font-semibold text-ink-2">{p.subject}</span>
                    <span className="text-sm text-ink-3">On its way</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {shown.map((d, i) => dayBlock(d, i === 0))}
          {folds.length > 0 && (
            <div>
              <p className="label-quiet mb-1 text-ink-3">Earlier</p>
              {folds.map((f) => {
                const open = openFolds.has(f.name);
                return (
                  <div key={f.name}>
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() =>
                        setOpenFolds((prev) => {
                          const next = new Set(prev);
                          if (open) next.delete(f.name);
                          else next.add(f.name);
                          return next;
                        })
                      }
                      className="row-link -mx-3 flex min-h-12 w-[calc(100%+1.5rem)] items-center justify-between gap-4 rounded-tile px-3 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-brand"
                    >
                      <span className="text-base font-medium text-ink-2">
                        {f.name}
                        <span className="ml-2 text-sm font-normal text-ink-3 tabular-nums">{f.count}</span>
                      </span>
                      <Icon.ChevronRight className={cn("h-4 w-4 shrink-0 text-ink-3 transition-transform duration-200", open ? "-rotate-90" : "rotate-90")} />
                    </button>
                    {open && <div className="space-y-6 pb-4 pl-3 pt-3">{f.days.map((d) => dayBlock(d))}</div>}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : ready === null ? (
        // Still fetching: a placeholder, not "No recordings" for a moment and then a list.
        <Skeleton className="mt-6 h-12 w-full rounded-tile" />
      ) : ready === false ? (
        <p className="mt-6 text-base text-ink-2">Couldn&apos;t load your recordings. Check your internet, then open this page again.</p>
      ) : (
        <p className="mt-6 text-base text-ink-2">Each class recording appears here after class.</p>
      )}
    </section>
  );
}

/** [1,2,3,4,5] → "Monday to Friday"; other sets are listed. */
function dayRange(days: number[]) {
  const names = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const d = days.toSorted((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  const consecutive = d.every((x, i) => i === 0 || (d[i - 1] + 1) % 7 === x);
  if (d.length > 2 && consecutive) return `${names[d[0]]} to ${names[d[d.length - 1]]}`;
  return d.map((x) => names[x].slice(0, 3)).join(", ");
}
