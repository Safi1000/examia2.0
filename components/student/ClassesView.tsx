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
import { missedDates } from "@/lib/missed-class";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { checkFor, checkPatch } from "@/lib/recording-check";
import { RecordingCheck } from "./RecordingCheck";
import { driveAt } from "@/lib/recording-guide";
import { WatchScreen } from "@/components/student/watch/WatchScreen";
import { driveFileId, playsBetterInDrive, watchPatch } from "@/lib/watch";
import { ownPlayer } from "@/lib/recording-stream";
import { isWatched, minutesLeft, placePatch, placesOf, startFrom, clock, watchedShare, type Place } from "@/lib/watch-place";
import { chapterHref } from "@/lib/chapter-page";
import { bookFor, levelOfName, subjectOfName } from "@/lib/notes-library";
import { waTextLink } from "@/lib/landing";
import { cn } from "@/lib/cn";
import { subjectsAtLevel } from "@/lib/levels";
import { PageHeader, SectionTitle } from "@/components/student/PortalKit";
import { segmentGroup, segmentItem } from "@/components/ui/Segmented";
import { buttonClasses } from "@/components/ui/Button";
import { formatRelative, formatWhen } from "@/lib/time";
import { chapterLine, chapterRows, hasChapters, labelAt, noChapters, REVISION, type ChapterLabel } from "@/lib/class-chapters";
import { RecordingsByChapter, type ChapterRec } from "@/components/student/RecordingsByChapter";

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
  // Where they are in each class, from this device and their account. Read again when a class is closed.
  const studentId = session?.studentId ?? "";
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const places = useMemo(() => placesOf(studentId, profile), [studentId, profile, playingKey]);
  const keepPlace = useCallback(
    (p: Place, sec: number) => {
      if (playingKey) updateProfile((cur) => ({ ...watchPatch(playingKey, sec)(cur), ...placePatch(playingKey, p)(cur) }));
    },
    [playingKey, updateProfile],
  );
  const watch = (e: React.MouseEvent, key: string, url: string, title: string, sub: string) => {
    updateProfile(watchPatch(key, 0));
    const fileId = driveFileId(url);
    // iPhone and iPad: until the portal's own player is on, the link opens Google Drive itself (see playsBetterInDrive).
    if (!fileId || e.metaKey || e.ctrlKey || e.shiftKey || (playsBetterInDrive() && !ownPlayer())) return;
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
  // Every recording of my levels (the database gives nothing else): older ones Hamza opens,
  // chapter class numbers, and closed classes in the By chapter list.
  const { rows: olderRows, ready: rowsReady } = useRecordingRows(!!student && !access.off);

  const recordings = openRecordings(db, student, links, access, olderRows, nowMs);
  // Each recording's chapter and class number, counted over every recording of that level and subject.
  const chapterOf = useMemo(() => {
    const seen = new Set(olderRows.map((r) => r.key));
    const fresh = links.filter((l) => l.recordingUrl && !seen.has(slotKey(l))).map((l) => ({ key: slotKey(l), date: l.date, classId: l.classId, subjectId: l.subjectId }));
    return chapterRows([...olderRows, ...fresh], access.chapters ?? noChapters);
  }, [olderRows, links, access.chapters]);
  const allMine = student ? myRecordings(db, student, olderRows, recordings, today) : [];

  // Home's "Watch" on a class recording opens here with ?watch=<class key>: open that
  // recording's player straight away (once), as if Watch had been tapped on this page.
  const autoOpened = useRef(false);
  useEffect(() => {
    if (autoOpened.current || !recordings.length || typeof window === "undefined") return;
    const want = new URLSearchParams(window.location.search).get("watch");
    if (!want) return;
    // An older class they missed only joins the list once its access has loaded: wait for it.
    const r = recordings.find((x) => x.key === want);
    if (!r?.url) return;
    autoOpened.current = true;
    updateProfile(watchPatch(want, 0));
    const fileId = driveFileId(r.url);
    // iPhone and iPad without the portal's own player: straight to Google Drive, which plays the whole class.
    if (fileId && playsBetterInDrive() && !ownPlayer()) window.location.assign(r.url);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    else if (fileId) setPlaying({ key: want, fileId, url: r.url, ...playerText(r, chapterOf.get(want) ?? null) });
    else window.open(r.url, "_blank", "noopener,noreferrer");
  }, [recordings, updateProfile, chapterOf]);

  const active = playing && recordings.find(r => r.key === playing.key && r.url === playing.url);
  // openRecordings is newest first. Keep navigation inside the same course.
  const course = active ? recordings.filter(r => r.classId === active.classId && r.subjectId === active.subjectId && driveFileId(r.url)) : [];
  const position = active ? course.indexOf(active) : -1;
  function adjacent(r?: RecordingItem) {
    if (!r) return;
    const fileId = driveFileId(r.url);
    if (!fileId) return;
    const info = playerText(r, chapterOf.get(r.key) ?? null);
    return { label: `${info.title}, ${dayName(r.date)}`, open: () => {
      if (r.closesAt <= Date.now()) return;
      markOpened(r.key);
      setPlaying({ key: r.key, fileId, url: r.url, ...info });
    } };
  }
  const markOpened = (key: string) => updateProfile(watchPatch(key, 0));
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
                  {(() => {
                    // What this class is on: its chapter, so the timetable says what is being taught.
                    const c = !s.cancelled ? labelAt(access.chapters ?? noChapters, { key: slotKey(s), date: s.date, classId: s.classId, subjectId: s.subjectId }) : null;
                    return c && c.ch !== REVISION ? <span className="block text-sm text-ink-2">{chapterLine(c)}</span> : null;
                  })()}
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
      <>
      {recordings.map(r => {
        const lesson = checkFor(r);
        if (!lesson) return null;
        const info = playerText(r, chapterOf.get(r.key) ?? null);
        return <RecordingCheck key={student?.id + r.key} lesson={lesson}
          reviewLink={time => {
            const href = driveAt(r.url, time);
            return href ? <a className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-ink underline" href={href} target="_blank" rel="noreferrer"
              onClick={() => markOpened(r.key)}>Watch this part ({time}) <Icon.NewTab className="size-3.5" /></a> : null;
          }}
          opened={watched.has(r.key)} score={profile.recordingChecks?.[r.key]?.score}
          onScore={score => updateProfile(checkPatch(r.key, score, Date.now()))}
          video={<a className="inline-flex min-h-11 items-center font-semibold text-brand underline" href={r.url}
            target="_blank" rel="noopener noreferrer" onClick={e => watch(e, r.key, r.url, info.title, info.sub)}>Watch recording</a>}
        />;
      })}
      <RecordingList
        items={recordings}
        all={allMine}
        chapterOf={chapterOf}
        chaptersOn={hasChapters(access.chapters)}
        pending={pending}
        ready={ready}
        rowsReady={rowsReady}
        nowMs={nowMs}
        watched={watched}
        places={places}
        missed={new Set(access.missed ?? [])}
        onWatch={watch}
        page={!!only}
      />
      </>
      )}
      {only && (
        <Link href="/classes" className="row-link -mt-4 flex min-h-12 items-center gap-2 text-sm font-semibold text-ink-2 outline-none focus-visible:ring-2 focus-visible:ring-brand">
          Full timetable
          <Icon.ChevronRight className="h-4 w-4 shrink-0" />
        </Link>
      )}
      {playing && active && student && (
        <WatchScreen
          key={student.id + active.key}
          studentId={student.id}
          recKey={active.key}
          slot={active}
          fileId={playing.fileId}
          url={playing.url}
          title={playing.title}
          sub={playing.sub}
          from={places[active.key] ?? null}
          chapter={chapterNotes(active, chapterOf.get(active.key) ?? null)}
          previous={adjacent(course[position + 1])}
          next={adjacent(course[position - 1])}
          ask={(s) => waTextLink(`Hi, I'm stuck at ${clock(s)} in the ${active.subject} class on ${dayName(active.date)}${playing.title === active.subject ? "" : ` (${playing.title})`}. `)}
          onKeep={keepPlace}
          onTime={addTime}
          onOpened={() => markOpened(active.key)}
          onClose={closePlayer}
        />
      )}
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
  // A class they missed stays open to them for a week, so its day still has to be known here.
  const missed = new Set(access.missed ?? []);
  const from = missed.size ? missedDates(nowMs)[0] : addDays(today, -3);
  const olderOpen = anythingOpen(access, nowMs);
  // Each of my classes, and when it ended (its recording closes 48 hours later).
  const ended = new Map<string, number>();
  for (let d = from; d <= today; d = addDays(d, 1))
    for (const s of slotsForStudent(db, student, d)) {
      // Only classes from after they joined.
      if (s.endMs < joinedMs(student)) continue;
      ended.set(slotKey(s), s.endMs);
    }
  const describe = (classId: string, subjectId: string) => describeClass(db, classId, subjectId);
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
    const mine = isMine(db, student);
    for (const r of olderRows) {
      if (out.has(r.key) || r.date > today || !mine(r.classId, r.subjectId)) continue;
      const closesAt = openUntil(r.key, r.date, 0, access, nowMs);
      // endMs 0 marks a catch-up Hamza opened; a missed class is one of the recent ones.
      if (closesAt > nowMs) out.set(r.key, { ...r, closesAt, endMs: missed.has(r.key) ? (ended.get(r.key) ?? 0) : 0, ...describe(r.classId, r.subjectId) });
    }
  }
  // Newest first: by date, then the later class that day, then by subject.
  return [...out.values()].sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : b.endMs - a.endMs || a.subject.localeCompare(b.subject)));
}

const describeClass = (db: Database, classId: string, subjectId: string) => {
  const cls = db.classes.find((c) => c.id === classId);
  const lvl = cls ? levelOf(cls) : null;
  return { subject: db.subjects.find((s) => s.id === subjectId)?.name ?? "Class", level: lvl ? LEVEL_LABEL[lvl] : (cls?.name ?? "") };
};

/** Is this level and subject one of mine? */
function isMine(db: Database, student: Student) {
  const cohort = db.cohorts.find((c) => c.id === student.cohortId);
  const classes = student.classIds.length ? student.classIds : (cohort?.classIds ?? []);
  return (classId: string, subjectId: string) => {
    if (!classes.includes(classId)) return false;
    const subjects = subjectsAtLevel(student, classId, cohort?.subjectIds);
    return !subjects.length || subjects.includes(subjectId);
  };
}

/**
 * Every recording of my levels and subjects, open or closed (closesAt 0), for
 * the By chapter list. The open ones carry their closing time from `open`.
 */
function myRecordings(db: Database, student: Student, rows: RecordingRow[], open: RecordingItem[], today: string): RecordingItem[] {
  const mine = isMine(db, student);
  const out = new Map(open.map((r) => [r.key, r]));
  for (const r of rows) if (!out.has(r.key) && r.date <= today && mine(r.classId, r.subjectId)) out.set(r.key, { ...r, closesAt: 0, endMs: 0, ...describeClass(db, r.classId, r.subjectId) });
  return [...out.values()];
}

/** The notes page for the chapter a class was on, when it is known. */
function chapterNotes(r: { subject: string; level: string }, c: { label: ChapterLabel; n: number } | null) {
  if (!c || c.label.ch === REVISION) return undefined;
  const book = bookFor(levelOfName(r.level), subjectOfName(r.subject));
  return book ? { href: chapterHref(book.key, c.label.ch), name: c.label.name } : undefined;
}

type ChapterOf = Map<string, { label: ChapterLabel; n: number } | null>;

/** The player's two lines: the chapter, then subject, class number and day. */
function playerText(r: { subject: string; date: string }, c: { label: ChapterLabel; n: number } | null) {
  if (!c) return { title: r.subject, sub: dayName(r.date) };
  if (c.label.ch === REVISION) return { title: `${shortSubject(r.subject)} revision`, sub: dayName(r.date) };
  return { title: c.label.name, sub: `${shortSubject(r.subject)} ${c.label.ch}, class ${c.n}, ${dayName(r.date)}` };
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
  all,
  chapterOf,
  chaptersOn,
  pending,
  ready,
  rowsReady,
  nowMs,
  watched,
  places,
  missed,
  onWatch,
  page,
}: {
  /** The Recordings page: no "Recordings" heading above the list (the page title is that). */
  page?: boolean;
  items: RecordingItem[];
  /** Every recording of mine, open or closed (closesAt 0), for By chapter. */
  all: RecordingItem[];
  chapterOf: ChapterOf;
  /** Chapters came with the access (off while they are teacher only): no By chapter without them. */
  chaptersOn: boolean;
  pending: PendingSlot[];
  ready: boolean | null;
  rowsReady: boolean | null;
  nowMs: number;
  watched: Set<string>;
  /** Where they are in each class they started in the portal's own player. */
  places: Record<string, Place>;
  /** The classes they weren't in: open to them for a week, and said so on the row. */
  missed: Set<string>;
  onWatch: (e: React.MouseEvent, key: string, url: string, title: string, sub: string) => void;
}) {
  const [subject, setSubject] = useState<string | null>(null);
  const [openFolds, setOpenFolds] = useState<Set<string>>(new Set());
  const [pickedChapter, setByChapter] = useViewChoice();
  const byChapter = chaptersOn && pickedChapter;
  const subjects = [...new Set((byChapter ? all : items).map((i) => i.subject))].sort();
  // By chapter shows one subject at a time (no "All"): the newest recording's subject first.
  const newestSubject = [...all].sort((a, b) => (a.date < b.date ? 1 : -1))[0]?.subject ?? null;
  const chosen = subject && subjects.includes(subject) ? subject : byChapter ? newestSubject : null;
  const list = items.filter((i) => !chosen || i.subject === chosen);
  const twoLevels = new Set((byChapter ? all : items).map((i) => i.classId)).size > 1;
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
  // The class they stopped partway through, latest first: carrying on with it is the one gold button.
  const partway = items
    .filter((r) => r.closesAt > nowMs && startFrom(places[r.key] ?? null) > 0 && !isWatched(places[r.key]))
    .sort((a, b) => places[b.key].at - places[a.key].at)[0];
  // Otherwise it is the newest recording not watched yet.
  const nextUp = partway ? undefined : list.find((r) => !watched.has(r.key))?.key;

  // A catch-up window Hamza opened: say until when, once.
  const catchUpEnds = Math.max(0, ...items.filter((i) => i.endMs === 0).map((i) => i.closesAt));
  const sub = catchUpEnds ? `Past classes are open until ${closesLabel(catchUpEnds)}` : "Each recording stays open for 2 days after class";

  const watchIt = (e: React.MouseEvent, r: { key: string; url: string; subject: string; date: string }) => {
    const t = playerText(r, chapterOf.get(r.key) ?? null);
    onWatch(e, r.key, r.url, t.title, t.sub);
  };
  const row = (r: RecordingItem) => {
    const seen = watched.has(r.key);
    const soon = !seen && r.closesAt - nowMs < SOON_MS;
    const c = chapterOf.get(r.key) ?? null;
    // The chapter is the name; the subject, chapter number and class number go underneath.
    const named = c && c.label.ch !== REVISION;
    const under = [named ? `${shortSubject(r.subject)} ${c.label.ch}, class ${c.n}` : c ? `${shortSubject(r.subject)} revision` : "", twoLevels ? r.level : ""].filter(Boolean).join(", ");
    return (
      <li key={r.key}>
        <a
          href={r.url}
          target="_blank"
          rel="noreferrer"
          onClick={(e) => watchIt(e, r)}
          className="row-link -mx-3 flex min-h-12 items-center justify-between gap-4 rounded-tile px-3 py-2 outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          <span className="min-w-0">
            <span className="block text-base font-semibold leading-snug text-ink">{named ? c.label.name : r.subject}</span>
            {under || soon ? (
              <span className="block text-sm text-ink-3 tabular-nums">
                {under}
                {under && soon ? ", " : ""}
                {soon && <span className="font-semibold text-error">closes {formatRelative(new Date(r.closesAt).toISOString(), nowMs)}</span>}
              </span>
            ) : null}
            {!seen && !soon && missed.has(r.key) && <span className="block text-sm text-ink-2 tabular-nums">Missed. Open until {formatWhen(new Date(r.closesAt).toISOString())}</span>}
          </span>
          {seen ? (
            <Progress place={places[r.key]} />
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
      {partway && (
        <a
          href={partway.url}
          target="_blank"
          rel="noreferrer"
          onClick={(e) => watchIt(e, partway)}
          className="mt-5 flex items-center justify-between gap-4 rounded-card bg-surface px-5 py-4 outline-none transition-colors hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-brand"
        >
          <span className="min-w-0">
            <span className="block text-lg font-bold leading-snug tracking-tight text-ink">{playerText(partway, chapterOf.get(partway.key) ?? null).title}</span>
            <span className="mt-0.5 block text-sm text-ink-2 tabular-nums">
              You stopped at {clock(places[partway.key].s)}, {minutesLeft(places[partway.key])} min left
            </span>
          </span>
          <span className={buttonClasses({ size: "sm", className: "shrink-0" })}>Carry on</span>
        </a>
      )}
      {chaptersOn && all.length > 0 && (
        <div className={cn(segmentGroup, "mt-5 flex w-full")} role="group" aria-label="Show recordings">
          <button type="button" className={cn(segmentItem(!byChapter), "flex-1")} aria-pressed={!byChapter} onClick={() => setByChapter(false)}>
            Latest
          </button>
          <button type="button" className={cn(segmentItem(byChapter), "flex-1")} aria-pressed={byChapter} onClick={() => setByChapter(true)}>
            By chapter
          </button>
        </div>
      )}
      {subjects.length > 1 && (
        <div className={cn(segmentGroup, "mt-3 flex w-full")} role="group" aria-label="Subject">
          {!byChapter && (
            <button type="button" className={cn(segmentItem(!chosen), "flex-auto !px-1.5")} aria-pressed={!chosen} onClick={() => setSubject(null)}>
              All
            </button>
          )}
          {subjects.map((s) => (
            <button key={s} type="button" className={cn(segmentItem(chosen === s), "flex-auto !px-1.5")} aria-pressed={chosen === s} onClick={() => setSubject(s)}>
              {shortSubject(s)}
            </button>
          ))}
        </div>
      )}
      {byChapter ? (
        rowsReady === null && !all.length ? (
          <Skeleton className="mt-6 h-12 w-full rounded-tile" />
        ) : (
          <RecordingsByChapter
            items={all
              .filter((r) => !chosen || r.subject === chosen)
              .map((r): ChapterRec => ({ key: r.key, date: r.date, url: r.url, subject: r.subject, level: r.level, pair: `${r.classId}|${r.subjectId}`, closesAt: r.closesAt > nowMs ? r.closesAt : 0, chapter: chapterOf.get(r.key) ?? null }))}
            watched={watched}
            progress={(key) => <Progress place={places[key]} />}
            nextUp={nextUp}
            twoLevels={twoLevels}
            onWatch={(e, r) => watchIt(e, r)}
          />
        )
      ) : items.length || pending.length ? (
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
      ) : all.length ? (
        <p className="mt-6 text-base text-ink-2">
          {chaptersOn ? "No class is open to watch right now. Older classes are under By chapter." : "No class is open to watch right now. If you need an older one, message me and I'll open it."}
        </p>
      ) : (
        <p className="mt-6 text-base text-ink-2">Each class recording appears here after class.</p>
      )}
    </section>
  );
}

/** How far they are in a class they opened: "21 min left", "Watched", or "Opened" when it played elsewhere. */
function Progress({ place }: { place?: Place }) {
  const some = place && watchedShare(place) > 0.02;
  if (some && !isWatched(place)) return <span className="shrink-0 text-sm text-ink-2 tabular-nums">{minutesLeft(place)} min left</span>;
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-sm text-ink-3">
      <Icon.Check className="h-4 w-4" /> {some ? "Watched" : "Opened"}
    </span>
  );
}

/** Latest or By chapter, remembered on this device so the list opens the way the student left it. */
const VIEW_KEY = "ht_rec_view";
function useViewChoice(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(false);
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (localStorage.getItem(VIEW_KEY) === "chapter") setOn(true);
    } catch {}
  }, []);
  const set = useCallback((v: boolean) => {
    setOn(v);
    try {
      localStorage.setItem(VIEW_KEY, v ? "chapter" : "latest");
    } catch {}
  }, []);
  return [on, set];
}

/** [1,2,3,4,5] → "Monday to Friday"; other sets are listed. */
function dayRange(days: number[]) {
  const names = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const d = days.toSorted((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  const consecutive = d.every((x, i) => i === 0 || (d[i - 1] + 1) % 7 === x);
  if (d.length > 2 && consecutive) return `${names[d[0]]} to ${names[d[d.length - 1]]}`;
  return d.map((x) => names[x].slice(0, 3)).join(", ");
}
