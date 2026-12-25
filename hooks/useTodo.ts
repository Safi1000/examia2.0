"use client";

import { checkFor, needsCatchUp } from "@/lib/recording-check";
import type { Student } from "@/types";
import { useAuth } from "@/lib/auth-context";
import { useDatabase } from "@/lib/data/store";
import { joinedMs, testsForStudent } from "@/lib/data/selectors";
import { comingTestRows, missedClassRows, missedTestRows } from "@/lib/home-rows";
import { missedOf } from "@/lib/missed-class";
import { dueFor } from "@/lib/due";
import { gradeSubmission } from "@/lib/grading";
import { formatRelative, formatWhen } from "@/lib/time";
import { sittingMinutes, startTimes } from "@/lib/last-start";
import { closingMeta } from "@/lib/closing-meta";
import { shownPercent } from "@/lib/performance";
import { fixForHome, fixState } from "@/lib/fix-loop";
import { useFixes } from "@/lib/fix-store";
import { anythingOpen, useRecordingRows, useStudentAccess } from "@/lib/recordings";
import { openRecordings, pendingRecordings } from "@/components/student/ClassesView";
import { REVISION, labelAt, noChapters } from "@/lib/class-chapters";
import { addDays, levelOf, pkDate, slotKey, slotsForStudent, useClassLinks, useSchedule } from "@/lib/classes";

export type Todo = {
  key: string;
  href: string;
  title: string;
  meta: string;
  cta: string;
  /** A shorter word for phones, where the row is tight. */
  ctaShort?: string;
  quiet?: boolean;
  /** Said in red: the last moment to start with the full time. */
  urgent?: boolean;
  /** Opens outside the portal. */
  outside?: boolean;
  /** Asking for this missed test again (lib/reopen-ask.ts). */
  ask?: { id: string; title: string };
  focus?: { kind: "test" | "homework"; subject?: string; id: string };
};

/** Counts as something to do now, a missed test they can ask for included. The number on Home and on the alerts page. */
export const needsDoing = (x: Todo) => !x.quiet || !!x.ask;

/**
 * What a student still has to do, for Home and for the alerts page. One list,
 * worked out from the work itself, so a line goes by itself once it is done.
 */
export function useTodo(student: Student | null, nowMs: number) {
  const { profile } = useAuth();
  const db = useDatabase();
  useSchedule(); // re-render when the timetable loads, so the classes below are current
  // The last few days' class links and this student's own joins (they can only read their own),
  // for a class recording still open from a class they weren't in. Read once, not polled.
  const todayPk = pkDate(nowMs);
  const { links: recLinks, joins: myJoins, joinsOk } = useClassLinks(addDays(todayPk, -3), todayPk, true, false);
  // Hamza can switch a student's recordings off (in-person students, mostly): then none is ever offered.
  const recAccess = useStudentAccess(student?.id ?? null);
  // Older recordings Hamza has opened for them (a catch-up), for the count on the Recordings row.
  const { rows: recOlder } = useRecordingRows(!!student && anythingOpen(recAccess, nowMs));
  const fixes = useFixes();
  if (!student) return null;

  const due = dueFor(db, student, nowMs);
  const fix = fixForHome(fixes, nowMs);

  // Results out in the last 3 days sit at the end of the list, quietly.
  const newResults = db.submissions
    .filter((x) => x.studentId === student.id && x.status === "released" && x.releasedAt && nowMs - +new Date(x.releasedAt) < 3 * 86_400_000)
    .sort((a, b) => +new Date(b.releasedAt!) - +new Date(a.releasedAt!))
    .flatMap((x) => {
      const t = db.tests.find((tt) => tt.id === x.testId);
      return t ? [{ key: `r-${x.id}`, href: `/results/${t.id}`, title: t.title, meta: `Result out: ${shownPercent(gradeSubmission(t, x).percent)}%`, cta: "See result", quiet: true }] : [];
    });

  // Classes they missed and haven't watched stay on the list while the recording is open to
  // them (a week, lib/missed-class.ts), with Watch opening the player on Classes straight away.
  const watched = new Set(profile.watched ?? []);
  // The Recordings shortcut: always there, saying what is waiting (Dec 2026: students could not find recordings).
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
  // Missed: what the server says (a week back), and the last few days worked out here, so a failed answer hides nothing.
  const missedKeys = new Set([
    ...(recAccess.missed ?? []),
    ...(joinsOk
      ? missedOf(
          Array.from({ length: 4 }, (_, i) => addDays(todayPk, -i)).flatMap((d) => slotsForStudent(db, student, d)),
          {
            joined: new Set(myJoins.filter((j) => j.studentId === student.id).map((j) => slotKey(j))),
            present: new Set(db.attendanceDays.filter((a) => a.studentId === student.id && a.status !== "absent").map((a) => `${a.classId ?? ""}|${a.date}`)),
            since: joinedMs(student),
          },
          nowMs,
        ).map((sl) => slotKey(sl))
      : []),
  ]);
  const classRows = missedClassRows(
    recOpen
      .map((r) => {
        const level = levelOf({ name: db.classes.find((c) => c.id === r.classId)?.name ?? "" });
        const lesson = !!level && !!checkFor({ date: r.date, level, subject: r.subject });
        const c = labelAt(recAccess.chapters ?? noChapters, r);
        return { ...r, lesson, chapter: c && c.ch !== REVISION ? c.name : undefined };
      })
      .filter((r) => missedKeys.has(r.key) && needsCatchUp(profile, r.key, r.lesson)),
    nowMs,
  );

  const subjectOf = (id?: string | null) => (id ? db.subjects.find((x) => x.id === id)?.name : undefined);
  const startBy = new Map(startTimes(due.openTests.map((t) => ({ id: t.id, opensAt: t.opensAt, closesAt: t.closesAt, minutes: sittingMinutes({ ...t, photos: t.questions.some((q) => q.type === "photo") }) }))).flatMap((g) => Object.entries(g.starts)));
  // The test missed in the last three days, and the one coming in the next two.
  const missedTests = missedTestRows(db, student, nowMs);
  const comingTests = comingTestRows(testsForStudent(db, student), nowMs);
  const todo: Todo[] = [
    ...due.openTests.map((t) => ({ key: t.id, href: `/test/${t.id}`, title: t.title, ...closingMeta(t.closesAt, startBy.get(t.id), nowMs), cta: "Start", focus: { kind: "test" as const, subject: t.subject, id: t.id } })),
    ...missedTests,
    ...comingTests,
    // Straight to that homework on the Homework page, not the top of the list.
    ...due.overdue.map((a) => ({ key: a.id, href: `/assignments#a-${a.id}`, title: a.title, meta: `Homework, overdue since ${formatWhen(a.dueAt)}`, cta: "Hand in work", ctaShort: "Hand in", focus: { kind: "homework" as const, subject: subjectOf(a.subjectId), id: a.id } })),
    // Homework due in the next 3 days counts as to do, the same rule as the Homework tab's number; later homework stays on the list, quietly.
    ...due.dueSoon.map((a) => ({ key: a.id, href: `/assignments#a-${a.id}`, title: a.title, meta: `Homework, due ${formatRelative(a.dueAt, nowMs)}`, cta: "Hand in work", ctaShort: "Hand in", quiet: +new Date(a.dueAt) - nowMs >= 3 * 86_400_000, focus: { kind: "homework" as const, subject: subjectOf(a.subjectId), id: a.id } })),
    ...classRows,
    // The topic being fixed: once its result has been opened, and again when its second go is ready.
    ...(fix ? [{ key: "fix", href: `/results/${fix.test}?fix=1`, title: fix.topic, meta: fixState(fix, nowMs) === "again" ? `${fix.goes.length === 1 ? "Second" : "Third"} go, ${fix.kind === "mcq" ? "5 new questions" : "1 new question"}` : `Fix this next, ${fix.kind === "mcq" ? "5 questions" : "1 question"}`, cta: "Start" }] : []),
    ...newResults.filter((x) => !fixes.some((f) => x.href === `/results/${f.test}`)),
  ];
  return { todo, due, recAccess, recLine, missedTests, comingTests };
}
