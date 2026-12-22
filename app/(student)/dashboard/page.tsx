"use client";

import { checkFor, needsCatchUp } from "@/lib/recording-check";

import Link from "next/link";
import { MorphTo, useFirstOpen } from "@/components/PageMorph";
import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useAuth } from "@/lib/auth-context";
import { useNow } from "@/hooks/useNow";
import { useDatabase } from "@/lib/data/store";
import { joinedMs, studentById } from "@/lib/data/selectors";
import { headlineAttendance } from "@/components/student/AttendanceCard";
import { dueFor } from "@/lib/due";
import { gradeSubmission } from "@/lib/grading";
import { AnnouncementsPanel } from "@/components/student/AnnouncementsPanel";
import { ClassNow } from "@/components/student/ClassNow";
import { NotifyCard } from "@/components/student/NotifyCard";
import { TopicChip } from "@/components/student/TopicChip";
import { Icon } from "@/components/ui";
import { buttonClasses } from "@/components/ui/Button";
import { formatClock, formatRelative, formatWhen } from "@/lib/time";
import { sittingMinutes, startTimes } from "@/lib/last-start";
import { buildStudyPlan, type PlanWeek, type StudyPlan } from "@/lib/study-plan";
import { examDateLabel, nextExam, paperName, type ExamPaper } from "@/lib/exam-dates";
import { EXAM_EVE_COPY, examEveNow, eveTakeaways, type ExamEve } from "@/lib/exam-eve";
import { performanceSnapshot, sameSubject, shownPercent, weakTopics, type Snapshot } from "@/lib/performance";
import { fixForHome, fixState } from "@/lib/fix-loop";
import { useFixes } from "@/lib/fix-store";
import { DailyFive, dailyFiveAnsweredToday, openDailyFive, useDailyFiveStatus } from "@/components/student/DailyFive";
import { paperCodeFor, syllabusProgress, topicalFor, type BookProgress } from "@/lib/syllabus-progress";
import { useTopicalIndex } from "@/components/student/SyllabusCard";
import { shelvesFor } from "@/lib/note-shelves";
import { matchChapter, readPositions, subjectOfName, type NotePos } from "@/lib/notes-library";
import { topicNotesFinder } from "@/components/student/topic-notes";
import { studentSubjects } from "@/components/student/Welcome";
import { displayName } from "@/lib/display-name";
import { cn } from "@/lib/cn";
import { DEMO } from "@/lib/demo";
import { anythingOpen, useRecordingRows, useStudentAccess } from "@/lib/recordings";
import { openRecordings, pendingRecordings } from "@/components/student/ClassesView";
import { REVISION, labelAt, noChapters } from "@/lib/class-chapters";
import { NavIcon } from "@/components/nav/NavIcons";
import { FocusOnThis } from "@/components/student/FocusOnThis";
import { IslandHeader } from "@/components/student/IslandHeader";
import { overallTarget } from "@/components/student/targets";
import { SectionTitle } from "@/components/student/PortalKit";
import type { Database } from "@/lib/data/seed";
import type { Student } from "@/types";
import { JOIN_EARLY_MIN, RECORDING_HOURS, addDays, clockHere, pkDate, slotKey, slotsForStudent, useClassLinks, useSchedule, type DaySlot } from "@/lib/classes";

// The focus timer loads only when a Home button opens it.
const FocusMode = dynamic(() => import("@/components/student/FocusMode"), { ssr: false });

/** In Pakistan time, like every other time on Home. After midnight it is not morning yet. */
function greeting(d = new Date()) {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Karachi" }).format(d));
  if (h < 4) return "Hello";
  if (h < 12) return "Morning";
  if (h < 18) return "Afternoon";
  return "Evening";
}

const PHASE_LABEL: Record<PlanWeek["phase"], string> = {
  learn: "Learn and practise",
  "past-papers": "Past papers",
  final: "Final week",
};

/**
 * Home: what to do now (class, open tests, work due), then where the student
 * stands (performance) and what this week is for (plan). Full lists live on
 * Tests, Homework and Progress, so nothing here repeats them.
 */
export default function DashboardPage() {
  // Home is opened many times a day: its entrance plays once, then it is simply there.
  const enter = useFirstOpen("home") ? "rise" : "";
  const { session, profile } = useAuth();
  const db = useDatabase();
  const nowMs = useNow();
  useSchedule(); // re-render when the timetable loads, so the class check below is current
  const student = session?.studentId ? studentById(db, session.studentId) : null;
  // The last few days' class links and this student's own joins (they can only read their own),
  // for a class recording still open from a class they weren't in. Read once, not polled.
  const todayPk = pkDate(nowMs);
  const { links: recLinks, joins: myJoins } = useClassLinks(addDays(todayPk, -3), todayPk, true, false);
  // Hamza can switch a student's recordings off (in-person students, mostly): then Home never offers one.
  const recAccess = useStudentAccess(session?.studentId ?? null);
  // Older recordings Hamza has opened for them (a catch-up), for the count on the Recordings row.
  const { rows: recOlder } = useRecordingRows(!!student && anythingOpen(recAccess, nowMs));

  const due = useMemo(() => (student ? dueFor(db, student, nowMs) : null), [db, student, nowMs]);
  const fixes = useFixes();
  const fix = fixForHome(fixes, nowMs);
  const tests = { open: due?.openTests ?? [], next: due?.nextTest ?? null };

  // Plan and performance are the heavy sums on Home: work them
  // out once per data change (or every 5 minutes), not on every tick.
  const hourBucket = Math.floor(nowMs / 300_000);
  const heavy = useMemo(() => {
    if (!student) return { plan: null, perf: null, books: [] };
    const at = hourBucket * 300_000;
    return { plan: buildStudyPlan(db, student, at), perf: performanceSnapshot(db, student), books: syllabusProgress(db, student) };
  }, [db, student, hourBucket]);

  if (!student || !heavy.plan) return null;

  const dueSoon = due?.dueSoon ?? [];
  const overdue = due?.overdue ?? [];

  const { plan, perf, books } = heavy;
  // This month's attendance (last month's until three classes are marked), the same figure Progress shows, and syllabus covered.
  const att = headlineAttendance(db, student.id, nowMs);
  const attendance = att.percent != null && att.monthName ? { percent: att.percent, month: att.monthName } : null;
  // Chapters covered across their subjects: the same count Progress shows per subject.
  const chapters = books.reduce((a, b) => ({ covered: a.covered + b.covered, total: a.total + b.total }), { covered: 0, total: 0 });
  const syllabus = chapters.total ? chapters : null;
  // Their target beside the grade, when every subject has the same one.
  const target = perf ? overallTarget(profile.targets, student, perf.bySubject.map((x) => x.subject)) : undefined;
  const week = plan.weeks.find((w) => w.isCurrent) ?? null;

  // Exam eve: from 6 pm the evening before one of their own papers, the hero is the calm card.
  const eve = demoEve(plan.papers, nowMs) ?? examEveNow(plan.papers, nowMs);

  // One line that answers "what do I do now?".
  const first = tests.open[0];
  const status = first
    ? `${tests.open.length === 1 ? "One test" : `${tests.open.length} tests`} to do. ${first.title} closes ${formatRelative(first.closesAt, nowMs)}.`
    : overdue.length
      ? `${overdue.length === 1 ? `${overdue[0].title} is` : `${overdue.length} pieces of homework are`} overdue. Hand ${overdue.length === 1 ? "it" : "them"} in when you can.`
      : dueSoon.length
      ? `${dueSoon[0].title} is due ${formatRelative(dueSoon[0].dueAt, nowMs)}.`
      : tests.next
        ? `Nothing due. Next test opens ${formatWhen(tests.next.opensAt)}.`
        : "You're all caught up.";

  // Results out in the last 3 days sit at the end of the list, quietly.
  const newResults = db.submissions
    .filter((x) => x.studentId === student.id && x.status === "released" && x.releasedAt && nowMs - +new Date(x.releasedAt) < 3 * 86_400_000)
    .sort((a, b) => +new Date(b.releasedAt!) - +new Date(a.releasedAt!))
    .flatMap((x) => {
      const t = db.tests.find((tt) => tt.id === x.testId);
      return t ? [{ key: `r-${x.id}`, href: `/results/${t.id}`, title: t.title, meta: `Result out: ${shownPercent(gradeSubmission(t, x).percent)}%`, cta: "See result", quiet: true }] : [];
    });

  // Class recordings still open (2 days after class) from a class they didn't join and haven't
  // opened: one row each, with Watch opening the player on Classes straight away.
  const watched = new Set(profile.watched ?? []);
  // The Recordings row under the hero: always there, saying what is waiting (Dec 2026: students could not find recordings).
  const recOpen = openRecordings(db, student, recLinks, recAccess, recOlder, nowMs);
  // The count is the last few days' classes only: a catch-up Hamza opened can hold months of them.
  const recLeft = recOpen.filter((r) => r.endMs > 0 && !watched.has(r.key)).length;
  const recLine = recLeft
    ? `${recLeft} to watch`
    : pendingRecordings(db, student, recLinks, nowMs).length
      ? "Today\u2019s is on its way"
      : recOpen.some((r) => r.endMs === 0)
        ? "Past classes are open for you"
        : recOpen.length
        ? "All opened"
        : "Each one shows up after class";
  const joinedKeys = new Set(myJoins.filter((j) => j.studentId === student.id).map((j) => slotKey(j)));
  const presentDays = new Set(db.attendanceDays.filter((a) => a.studentId === student.id && a.status !== "absent").map((a) => `${a.classId ?? ""}|${a.date}`));
  const recLink = new Map(recLinks.filter((l) => l.recordingUrl).map((l) => [slotKey(l), l]));
  const recordingTodo = Array.from({ length: 4 }, (_, i) => addDays(todayPk, -i))
    .flatMap((d) => slotsForStudent(db, student, d))
    .filter((sl) => {
      const key = slotKey(sl);
      const closes = sl.endMs + RECORDING_HOURS * 3_600_000;
      return (
        !recAccess.off &&
        sl.endMs <= nowMs &&
        closes > nowMs &&
        sl.startMs >= joinedMs(student) &&
        recLink.has(key) &&
        needsCatchUp(profile, key, !!checkFor(sl)) &&
        !joinedKeys.has(key) &&
        !presentDays.has(`${sl.classId}|${sl.date}`) &&
        !presentDays.has(`|${sl.date}`)
      );
    })
    .sort((a, b) => a.endMs - b.endMs)
    .map((sl) => {
      const closes = sl.endMs + RECORDING_HOURS * 3_600_000;
      return {
        key: `rec-${slotKey(sl)}`,
        href: checkFor(sl) ? "/recordings" : `/classes?watch=${encodeURIComponent(slotKey(sl))}`,
        // The chapter is the name when it is known; the subject stays in the line under it.
        title: (() => {
          const c = labelAt(recAccess.chapters ?? noChapters, { key: slotKey(sl), date: sl.date, classId: sl.classId, subjectId: sl.subjectId });
          return c && c.ch !== REVISION ? c.name : `${sl.subject} class recording`;
        })(),
        meta: `${(() => {
          const c = labelAt(recAccess.chapters ?? noChapters, { key: slotKey(sl), date: sl.date, classId: sl.classId, subjectId: sl.subjectId });
          return c && c.ch !== REVISION ? `${sl.subject.replace(/ Studies$/, "")} ${c.ch} recording. ` : "";
        })()}Class on ${new Date(sl.startMs).toLocaleDateString("en-GB", { weekday: "short", timeZone: "Asia/Karachi" })}, open until ${new Date(closes).toLocaleString("en-GB", { weekday: "short", hour: "numeric", minute: "2-digit", hour12: true })}`,
        cta: checkFor(sl) ? "Catch up" : "Watch",
      };
    });

  const subjectOf = (id?: string | null) => (id ? db.subjects.find((x) => x.id === id)?.name : undefined);
  type Todo = { key: string; href: string; title: string; meta: string; cta: string; /** A shorter word for phones, where the row is tight. */ ctaShort?: string; quiet?: boolean; /** Said in red: the last moment to start with the full time. */ urgent?: boolean; focus?: { kind: "test" | "homework"; subject?: string; id: string } };
  const startBy = new Map(startTimes(tests.open.map((t) => ({ id: t.id, opensAt: t.opensAt, closesAt: t.closesAt, minutes: sittingMinutes({ ...t, photos: t.questions.some((q) => q.type === "photo") }) }))).flatMap((g) => Object.entries(g.starts)));
  const todo: Todo[] = [
    ...tests.open.map((t) => ({ key: t.id, href: `/test/${t.id}`, title: t.title, ...closingMeta(t.closesAt, startBy.get(t.id), nowMs), cta: "Start", focus: { kind: "test" as const, subject: t.subject, id: t.id } })),
    // Straight to that homework on the Homework page, not the top of the list.
    ...overdue.map((a) => ({ key: a.id, href: `/assignments#a-${a.id}`, title: a.title, meta: `Homework, overdue since ${formatWhen(a.dueAt)}`, cta: "Hand in work", ctaShort: "Hand in", focus: { kind: "homework" as const, subject: subjectOf(a.subjectId), id: a.id } })),
    // Homework due in the next 3 days counts as to do, the same rule as the Homework tab's number; later homework stays on the list, quietly.
    ...dueSoon.map((a) => ({ key: a.id, href: `/assignments#a-${a.id}`, title: a.title, meta: `Homework, due ${formatRelative(a.dueAt, nowMs)}`, cta: "Hand in work", ctaShort: "Hand in", quiet: +new Date(a.dueAt) - nowMs >= 3 * 86_400_000, focus: { kind: "homework" as const, subject: subjectOf(a.subjectId), id: a.id } })),
    ...recordingTodo,
    // The topic being fixed: once its result has been opened, and again when its second go is ready.
    ...(fix ? [{ key: "fix", href: `/results/${fix.test}?fix=1`, title: fix.topic, meta: fixState(fix, nowMs) === "again" ? `${fix.goes.length === 1 ? "Second" : "Third"} go, ${fix.kind === "mcq" ? "5 new questions" : "1 new question"}` : `Fix this next, ${fix.kind === "mcq" ? "5 questions" : "1 question"}`, cta: "Start" }] : []),
    ...newResults.filter((x) => !fixes.some((f) => x.href === `/results/${f.test}`)),
  ];
  const toDoCount = todo.filter((x) => !x.quiet).length;
  // A class about to start or running shows its gold Join button on the class
  // card: then that is the one gold action on Home, and everything else stays outlined.
  // Only a student who can join has a class to drop everything for.
  const classOn = recAccess.live === true && slotsForStudent(db, student, pkDate(nowMs)).some((sl) => nowMs >= sl.startMs - JOIN_EARLY_MIN * 60_000 && nowMs < sl.endMs);
  // On exam eve the hero's "Ten minute last look" is the gold one; with nothing due,
  // the hero's next step is. Otherwise one gold button on the list: the most urgent item.
  const caughtUp = todo.length === 0;
  const heroGold = !classOn && (eve?.kind === "eve" || (caughtUp && !eve));
  const lead = classOn || heroGold ? undefined : todo.find((x) => !x.quiet)?.key;
  const name = displayName(student.username).split(" ")[0];

  return (
    // Phones and tablets: one column. Laptops: what to do now on the left, how
    // the week is going on the right (the same order, read left then right).
    <div className="mx-auto max-w-3xl px-5 pb-16 pt-4 sm:px-6 sm:pt-8 lg:max-w-6xl">
      <div className="space-y-10 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,22.5rem)] lg:items-start lg:gap-x-8 lg:space-y-0">
      {/* One entrance for the page: each block rises in, 70ms apart.
          Phones read the day's work first: hero, To do, Your classes, reminders, notices,
          so the gold Start sits on the first screen. From 768px up the reminder card
          goes back above To do (md:order), as it always was on laptops. */}
      <div className={`${enter} flex flex-col gap-10`}>
        {/* The greeting and the next class are one thought: 12px apart, then the usual gap to the next section. */}
        <div className="space-y-3 md:order-1">
          <HomeHero studentId={student.id} totalMinutes={profile.focus?.totalMinutes}>
            {eve ? (
              <ExamEveCard eve={eve} db={db} student={student} gold={!classOn} />
            ) : (
              <>
                <HeroGreeting name={name} />
                {caughtUp ? (
                  <CaughtUpStep db={db} student={student} books={books} perf={perf} nowMs={nowMs} nextTest={tests.next ? formatWhen(tests.next.opensAt) : null} gold={!classOn} />
                ) : (
                  <p className="mt-3 max-w-[40ch] text-base leading-relaxed text-pretty text-ink-2">{status}</p>
                )}
              </>
            )}
          </HomeHero>
          <ClassNow db={db} student={student} nowMs={nowMs} nextOnPhone={false} canJoin={recAccess.live === true} />
          {!recAccess.off && (
            <Link href="/recordings" className="surface surface-link flex min-h-14 items-center gap-3.5 rounded-card px-5 py-3 outline-none focus-visible:ring-2 focus-visible:ring-brand sm:px-6">
              <NavIcon.Recordings className="h-5 w-5 shrink-0 text-ink-2" />
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold text-ink">Recordings</span>
                <span className="block text-sm text-ink-3 tabular-nums">{recLine}</span>
              </span>
              <Icon.ChevronRight className="h-4 w-4 shrink-0 text-ink-3" />
            </Link>
          )}
        </div>

        {todo.length > 0 && (
          <section aria-labelledby="todo-title" className="md:order-3">
            <SectionTitle id="todo-title" count={toDoCount}>
              {todo.some((x) => x.focus) ? "To do" : "New for you"}
            </SectionTitle>
            <ul className="surface divide-y divide-hairline overflow-hidden rounded-card">
              {todo.map((x) => (
                // The whole row opens the item (a stretched link); "Focus on this" sits on top of it.
                // Phones: the title gets the full width, with the date and buttons on the line under it.
                // Wider screens: title and date on the left, buttons on the right.
                <li
                  key={x.key}
                  className="row-link relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-5 py-4 [grid-template-areas:'title_title'_'meta_meta'_'actions_actions'] sm:gap-y-0.5 sm:px-6 sm:[grid-template-areas:'title_actions'_'meta_actions']"
                >
                  <Link
                    href={x.href}
                    className="line-clamp-2 break-words text-base font-semibold text-ink [grid-area:title] after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand"
                  >
                    {x.title}
                    <span className="sr-only">, {x.cta}</span>
                  </Link>
                  <span className={cn("block text-sm tabular-nums [grid-area:meta]", x.urgent ? "font-semibold text-error" : "text-ink-3")}>{x.meta}</span>
                  <span className="flex items-center justify-end gap-3 max-sm:mt-1 [grid-area:actions]">
                    {/* One Focus button on the list: on the lead row only. */}
                    {x.focus && x.key === lead && <FocusOnThis kind={x.focus.kind} title={x.title} subject={x.focus.subject} href={x.href} id={x.focus.id} />}
                    <span
                      aria-hidden
                      className={buttonClasses({ variant: x.key === lead ? "primary" : "secondary", size: "sm", className: "shrink-0" })}
                    >
                      {x.ctaShort ? (
                        <>
                          <span className="sm:hidden">{x.ctaShort}</span>
                          <span className="hidden sm:inline">{x.cta}</span>
                        </>
                      ) : (
                        x.cta
                      )}{" "}
                      <Icon.ChevronRight className="h-4 w-4" />
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Phones: Classes has no tab of its own (it lives on Home, like the phone app). */}
        <YourClasses db={db} student={student} nowMs={nowMs} />
        {/* Hidden when the card has nothing to say, so it leaves no gap. */}
        <div className="empty:hidden md:order-2">
          <NotifyCard />
        </div>

        {/* Hamza's notices: high up, but one line each so the day's work stays in view. */}
        <div className="empty:hidden md:order-4">
          <AnnouncementsPanel student={student} />
        </div>
      </div>

      <div className={`${enter} space-y-10`}>
        {/* Daily 5: five quick past paper questions from covered chapters. Gone, card and all, before any chapter is out. */}
        <section aria-label="Study" className="not-has-[li]:hidden">
          <ul className="surface divide-y divide-hairline overflow-hidden rounded-card">
            <DailyFive books={books} />
          </ul>
        </section>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
          <PerformanceCard perf={perf} attendance={attendance} syllabus={syllabus} target={target} />
          <PlanCard week={week} plan={plan} nowMs={nowMs} workOn={perf && perf.marked >= 3 ? perf.weakest : []} />
        </div>
      </div>
      </div>
    </div>
  );
}

/**
 * Phones only: the next few classes, then a row to the full timetable. A class
 * about to start or running is the card above (ClassNow, with Join), so it
 * is not listed again here.
 */
function YourClasses({ db, student, nowMs }: { db: Database; student: Student; nowMs: number }) {
  const today = pkDate(nowMs);
  const next: DaySlot[] = [];
  for (let d = today, i = 0; next.length < 3 && i < 21; d = addDays(d, 1), i++) {
    for (const sl of slotsForStudent(db, student, d)) {
      if (sl.startMs - JOIN_EARLY_MIN * 60_000 > nowMs && next.length < 3) next.push(sl);
    }
  }
  const dayWord = (ymd: string) =>
    ymd === today
      ? "Today"
      : ymd === addDays(today, 1)
        ? "Tomorrow"
        : new Date(`${ymd}T12:00:00+05:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Karachi" });
  return (
    <section aria-labelledby="classes-title" className="md:hidden">
      <SectionTitle id="classes-title">Your classes</SectionTitle>
      <ul className="surface divide-y divide-hairline overflow-hidden rounded-card">
        {next.length === 0 && <li className="px-5 py-4 text-base text-ink-2">No classes in the next three weeks.</li>}
        {next.map((sl) => (
          <li key={slotKey(sl)} className="flex items-center justify-between gap-3 px-5 py-3.5">
            <span className="min-w-0 truncate text-base font-semibold text-ink">{sl.subject}</span>
            <span className="shrink-0 text-sm text-ink-2 tabular-nums">
              {dayWord(sl.date)}, <span className="whitespace-nowrap">{clockHere(sl.date, sl.start)}</span>
            </span>
          </li>
        ))}
        <li>
          <Link href="/classes" className="row-link flex min-h-12 items-center justify-between gap-3 px-5 py-3 text-sm font-semibold text-ink-2 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand">
            Full timetable
            <Icon.ChevronRight className="h-4 w-4 shrink-0" />
          </Link>
        </li>
      </ul>
    </section>
  );
}

/** A test's line on the list. In the hour before the last start that still gives the full time, that time leads. */
function closingMeta(closesAt: string, startBy: number | undefined, nowMs: number): { meta: string; urgent?: boolean } {
  if (startBy === undefined || nowMs < startBy - 3_600_000 || nowMs > startBy) return { meta: `Test, closes ${formatRelative(closesAt, nowMs)}` };
  return { meta: `Start by ${formatClock(startBy)}. Closes at ${formatClock(+new Date(closesAt))}.`, urgent: true };
}

/** The part of the day, for the greeting and the header picture. */
function partOfDay(d = new Date()) {
  // Preview only (npm run dev:demo): ?tod=dawn|day|dusk|night shows that picture.
  if (DEMO && typeof window !== "undefined") {
    const t = new URLSearchParams(window.location.search).get("tod");
    if (t === "dawn" || t === "day" || t === "dusk" || t === "night") return t;
  }
  const h = d.getHours();
  if (h >= 5 && h < 8) return "dawn";
  if (h >= 8 && h < 17) return "day";
  if (h >= 17 && h < 20) return "dusk";
  return "night";
}

/**
 * The greeting band at the top of Home: the student's own island, which gains a
 * piece for every full focus block (IslandHeader), lit for the time of day.
 */
function HomeHero({ studentId, totalMinutes, children }: { studentId: string; totalMinutes: number | undefined; children: React.ReactNode }) {
  return (
    <IslandHeader studentId={studentId} totalMinutes={totalMinutes} timeOfDay={partOfDay()}>
      {children}
    </IslandHeader>
  );
}

function HeroGreeting({ name }: { name: string }) {
  return (
    <>
      <p className="label-quiet text-ink-2">
        {new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Karachi" })}
      </p>
      <h1 className="mt-2 break-words text-title font-bold tracking-[-0.025em] text-ink [text-shadow:0_2px_18px_rgba(0,0,0,0.35)] sm:text-title-lg">
        {greeting()}, {name}.
      </h1>
    </>
  );
}

const heroLine = "mt-3 max-w-[40ch] text-base leading-relaxed text-pretty text-ink-2";
const heroButton = (gold: boolean) => buttonClasses({ variant: gold ? "primary" : "secondary", size: "lg", fullWidth: true, className: "mt-5 sm:w-auto" });

/**
 * Nothing due: one sentence and one button for the best next thing, picked from
 * what Home already knows, in this order: today's Daily 5, the weakest topic,
 * the chapter they were reading, then a focus block.
 */
function CaughtUpStep({ db, student, books, perf, nowMs, nextTest, gold }: { db: Database; student: Student; books: BookProgress[]; perf: Snapshot | null; nowMs: number; nextTest: string | null; gold: boolean }) {
  const d5 = useDailyFiveStatus();
  const index = useTopicalIndex();
  const shelves = useMemo(() => shelvesFor(db, student), [db, student]);
  const notesFor = useMemo(() => topicNotesFinder(db, student), [db, student]);
  // Where they were in each note, kept on this device. Home renders only in the browser.
  const [positions] = useState<Record<string, NotePos>>(() => (typeof window === "undefined" ? {} : readPositions()));
  const [focusOpen, setFocusOpen] = useState(false);
  const { profile } = useAuth();

  // Until today's set has loaded, go by what is known: chapters covered, and answers saved today.
  const covered = books.some((b) => b.chapters.some((c) => c.out));
  const d5Available = d5.ready ? d5.available : covered;
  const answered = d5.ready ? d5.answered : dailyFiveAnsweredToday(nowMs);
  const d5Done = d5.ready ? d5.total > 0 && d5.answered >= d5.total : answered >= 5;
  const weak = perf && perf.marked >= 3 ? perf.weakest[0] : undefined;

  const step = ((): { line: string; sub?: string; label: string; href?: string; onClick?: () => void } => {
    if (d5Available && !d5Done) {
      return answered > 0
        ? { line: "Nothing due. Finish today's Daily 5?", sub: "Pick up where you left off.", label: "Finish Daily 5", onClick: openDailyFive }
        : { line: "Nothing due. Five quick questions?", sub: "From topics you've covered. About 3 minutes.", label: "Start Daily 5", onClick: openDailyFive };
    }
    if (weak) {
      // The same place Progress's "Practise" goes: that topic's past paper questions, else its notes, else Study.
      const subj = subjectOfName(weak.subject);
      for (const sh of shelves) {
        if (!sh.book || !subj || sh.book.subject !== subj) continue;
        const ch = matchChapter(sh.book, weak.name);
        const t = ch && !ch.unit ? topicalFor(index, paperCodeFor(sh.book), ch.num) : null;
        if (t) return { line: `Nothing due. Your weakest topic is ${weak.name} at ${weak.percent}%.`, label: `Practise ${weak.name}`, href: t.href };
      }
      const notes = notesFor(weak.subject, weak.name);
      return { line: `Nothing due. Your weakest topic is ${weak.name} at ${weak.percent}%.`, label: notes ? `Read the notes on ${weak.name}` : "Open your study list", href: notes?.href ?? "/study" };
    }
    // The note they were last reading (the same rule as Notes' "Carry on reading").
    const readable = new Map<string, string>();
    for (const sh of shelves) {
      for (const [slot, list] of sh.byChapter) {
        const chapter = sh.book?.units.flatMap((u) => u.chapters).find(([n]) => n === slot)?.[1];
        for (const n of list) if (!readable.has(n.id)) readable.set(n.id, chapter || n.title);
      }
      for (const n of sh.more) if (!readable.has(n.id)) readable.set(n.id, n.title);
    }
    const resume = Object.entries(positions)
      .filter(([id, p]) => readable.has(id) && p.page > 1 && p.page < p.pages && nowMs - p.at < 45 * 864e5)
      .sort((a, b) => b[1].at - a[1].at)[0];
    if (resume) {
      return { line: `Nothing due. You stopped on page ${resume[1].page} of ${readable.get(resume[0])}.`, label: "Carry on reading", href: `/notes?open=${encodeURIComponent(resume[0])}&page=${resume[1].page}` };
    }
    return { line: "Nothing due. Good time for one focus block.", label: "Start a focus block", onClick: () => setFocusOpen(true) };
  })();

  return (
    <>
      <p className={cn(heroLine, "font-semibold text-ink")}>{step.line}</p>
      {(step.sub || nextTest) && (
        <p className="mt-1 max-w-[40ch] text-sm leading-relaxed text-pretty text-ink-2">
          {step.sub}
          {step.sub && nextTest ? " " : ""}
          {nextTest ? `Next test opens ${nextTest}.` : ""}
        </p>
      )}
      {step.href ? (
        <Link href={step.href} className={heroButton(gold)}>
          {step.label}
        </Link>
      ) : (
        <button type="button" onClick={step.onClick} className={heroButton(gold)}>
          {step.label}
        </button>
      )}
      {/* On body, like every Focus opener: the page entrance's transform would trap a fixed screen. */}
      {focusOpen &&
        createPortal(
          <FocusMode subjects={studentSubjects(db, student)} me={{ id: student.id, name: student.username, avatar: profile.avatar }} onClose={() => setFocusOpen(false)} />,
          document.body,
        )}
    </>
  );
}

/**
 * Exam eve: the evening before one of their papers, a calm card in place of the
 * greeting. Three things the examiners keep saying about that syllabus, their
 * own two weakest topics in that subject, and one ten minute focus block. After
 * 10 pm only the sleep line; on the morning of the paper, the morning line.
 */
function ExamEveCard({ eve, db, student, gold }: { eve: ExamEve; db: Database; student: Student; gold: boolean }) {
  const { profile } = useAuth();
  const [open, setOpen] = useState(false);
  const paper = eve.papers[0];
  const lines = eve.kind === "eve" ? eveTakeaways(paper) : [];
  // Their own weakest topics in that subject, from their marked tests (none when not known).
  const glance = useMemo(
    () => (eve.kind === "eve" ? weakTopics(db, student).filter((t) => eve.papers.some((p) => sameSubject(t.subject, p.subject))).slice(0, 2).map((t) => t.topic) : []),
    [db, student, eve],
  );

  if (eve.kind !== "eve") {
    return (
      <h1 className="max-w-[32ch] text-xl font-bold leading-snug tracking-[-0.015em] text-ink text-pretty [text-shadow:0_2px_18px_rgba(0,0,0,0.35)] sm:text-title">
        {eve.kind === "morning" ? EXAM_EVE_COPY.morning : eve.today ? EXAM_EVE_COPY.sleepToday : EXAM_EVE_COPY.sleep}
      </h1>
    );
  }
  return (
    <>
      <h1 className="break-words text-title font-bold tracking-[-0.025em] text-ink [text-shadow:0_2px_18px_rgba(0,0,0,0.35)]">Tomorrow: {eve.name}.</h1>
      {lines.length > 0 && (
        <>
          <p className="mt-3 text-sm text-ink-2">{EXAM_EVE_COPY.takeawaysIntro}</p>
          <ul className="mt-2.5 max-w-[44ch] space-y-2">
            {lines.map((l) => (
              <li key={l} className="grid grid-cols-[0.875rem_minmax(0,1fr)] gap-2 text-base leading-snug text-ink-2">
                <span aria-hidden className="mt-2 h-1.5 w-1.5 rounded-full bg-brand" />
                <span>{l}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {glance.length > 0 && (
        <p className="mt-4 text-base text-ink-2">
          {glance.length === 2 ? "Your two to glance at: " : "One to glance at: "}
          <span className="font-semibold text-ink">{glance.join(", ")}</span>.
        </p>
      )}
      <button type="button" onClick={() => setOpen(true)} className={heroButton(gold)}>
        {EXAM_EVE_COPY.button}
      </button>
      {open &&
        createPortal(
          <FocusMode
            subjects={studentSubjects(db, student)}
            mission={{ subject: paper.subject, topic: `${eve.name} last look`, minutes: 10, tag: "Exam eve", item: { kind: "test", title: `${eve.name} last look` } }}
            me={{ id: student.id, name: student.username, avatar: profile.avatar }}
            onClose={() => setOpen(false)}
          />,
          document.body,
        )}
    </>
  );
}

/** Preview only (npm run dev:demo): ?eve=eve|sleep|morning shows that exam eve moment for their next paper. */
function demoEve(papers: ExamPaper[], nowMs: number): ExamEve | null {
  if (!DEMO || typeof window === "undefined") return null;
  const k = new URLSearchParams(window.location.search).get("eve");
  if (k !== "eve" && k !== "sleep" && k !== "morning") return null;
  const p = nextExam(papers, nowMs) ?? papers[0];
  return p ? { kind: k, papers: [p], name: paperName(p) } : null;
}

/** A card's title with its "see more" link on the same line, to keep the card short. */
function CardHead({ title, more }: { title: string; more: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <p className="text-lg font-bold tracking-[-0.01em] text-ink">{title}</p>
      <span className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-ink-2">
        {more} <Icon.ChevronRight className="h-4 w-4" />
      </span>
    </div>
  );
}

/**
 * One strip: grade, attendance and syllabus covered, plus the topics to work
 * on. The trend, the line chart and each subject against its target live on
 * Progress, one tap away.
 */
function PerformanceCard({ perf, attendance, syllabus, target }: { perf: Snapshot | null; attendance: { percent: number; month: string } | null; syllabus: { covered: number; total: number } | null; target?: string }) {
  const graded = !!perf && perf.marked >= 3;
  return (
    <MorphTo page="progress">
    <Link href="/progress" className="surface surface-link block rounded-card p-5 sm:p-6">
      <CardHead title="How you're doing" more="Progress" />
      {!graded && (
        <p className="mt-2 text-base text-ink-2">
          {perf ? `${perf.marked} of 3 tests marked. ` : ""}Your grade shows here after three marked tests.
        </p>
      )}
      {(graded || attendance != null || syllabus != null) && (
        <dl className="mt-3 grid grid-cols-3 gap-3">
          {graded && (
            <div>
              <dt className="text-xs text-ink-3">Grade</dt>
              <dd className="mt-0.5 flex items-baseline gap-1.5 tabular-nums">
                <span className="text-lg font-bold text-ink">{perf.grade}</span>
                <span className="text-xs text-ink-2">{shownPercent(perf.recent)}% avg</span>
              </dd>
              {target && <dd className="mt-0.5 text-xs text-ink-3">Target {target}</dd>}
            </div>
          )}
          {attendance != null && (
            <div>
              <dt className="text-xs text-ink-3">Attendance</dt>
              <dd className={cn("mt-0.5 text-lg font-bold tabular-nums", attendance.percent >= 75 ? "text-ink" : "text-error")}>{Math.round(attendance.percent)}%</dd>
              <dd className="mt-0.5 text-xs text-ink-3">{attendance.month}</dd>
            </div>
          )}
          {syllabus != null && (
            <div>
              <dt className="text-xs text-ink-3">Topic tracker</dt>
              <dd className="mt-0.5 flex items-baseline gap-1 tabular-nums">
                <span className="text-lg font-bold text-ink">{syllabus.covered}</span>
                <span className="text-xs text-ink-2">of {syllabus.total} chapters</span>
              </dd>
            </div>
          )}
        </dl>
      )}
      {graded && perf.weakest.length > 0 && (
        <p className="mt-3 line-clamp-2 text-sm text-ink-2">
          Work on:{" "}
          {perf.weakest.map((w, i) => (
            <span key={`${w.subject}|${w.name}`}>
              {i > 0 && ", "}
              <span className="font-semibold text-ink">{w.name}</span> <span className="text-ink-3">{w.percent}%</span>
            </span>
          ))}
        </p>
      )}
    </Link>
    </MorphTo>
  );
}

const topicKey = (t: { subject: string; name: string }) => `${t.subject.trim().toLowerCase()}|${t.name.trim().toLowerCase()}`;

function PlanCard({ week, plan, nowMs, workOn }: { week: PlanWeek | null; plan: StudyPlan; nowMs: number; workOn: Array<{ subject: string; name: string }> }) {
  const daysLeft = plan.daysLeft;
  // This student's own next paper (Cambridge's timetable), when their papers are known.
  const paper = nextExam(plan.papers, nowMs);
  const first = paper && plan.papers[0] === paper;
  // This week's topics are often the same as "Work on" just above (both start
  // from the weakest topics): then the chips would only repeat it, so they show
  // only when the week brings a topic that line does not already name.
  const shown = new Set(workOn.map(topicKey));
  const topics = week?.topics ?? [];
  const newTopics = topics.some((t) => !shown.has(topicKey(t)));
  return (
    <MorphTo page="plan">
    <Link href="/plan" className="surface surface-link block rounded-card p-5 sm:p-6">
      <CardHead title="This week" more="My plan" />
      {paper ? (
        // The countdown to their own paper: the number, then which paper and the day it is sat.
        <div className="mt-3 flex items-center gap-4">
          <p className="min-w-[2ch] text-title font-bold leading-none tracking-[-0.025em] text-ink tabular-nums">{daysLeft}</p>
          <p className="min-w-0 text-sm leading-snug text-ink-2">
            <span className="block">
              {daysLeft === 0 ? "Today:" : `${daysLeft === 1 ? "day" : "days"} to your ${first ? "first" : "next"} paper`}
            </span>
            <span className="block truncate font-semibold text-ink">
              {paperName(paper)}
              <span className="font-normal text-ink-3">, {examDateLabel(paper.date, nowMs)}</span>
            </span>
          </p>
        </div>
      ) : plan.papers.length > 0 ? (
        // Every paper is behind them.
        <p className="mt-2 text-base text-ink-2">Your exams are done. Well done.</p>
      ) : (
        <p className="mt-2 text-sm text-ink-2 tabular-nums">
          <span className="font-bold text-ink">{daysLeft}</span> {daysLeft === 1 ? "day" : "days"} to exams
        </p>
      )}
      {week && (
        <p className={cn("text-sm text-ink-2 tabular-nums", paper ? "mt-3 border-t border-hairline pt-3" : "mt-1")}>
          {PHASE_LABEL[week.phase]}
          {week.tests.length > 0 && <>. {week.tests.length === 1 ? "1 test" : `${week.tests.length} tests`} this week.</>}
        </p>
      )}
      {topics.length === 0 ? (
        <p className="mt-1.5 text-base text-ink-2">Revise this week&apos;s class topics from your notes.</p>
      ) : (
        newTopics && (
          <div className="mt-3 flex flex-wrap gap-2">
            {topics.map((t) => (
              <TopicChip key={topicKey(t)} t={t} />
            ))}
          </div>
        )
      )}
    </Link>
    </MorphTo>
  );
}
