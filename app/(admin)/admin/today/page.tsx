"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Student, Submission, Test } from "@/types";
import { useDatabase, useStore } from "@/lib/data/store";
import { useAdminFilter } from "@/lib/admin-filter";
import { useNow } from "@/hooks/useNow";
import { useToast } from "@/components/toast";
import { cohortById, eligibleStudents, testById, archivedCohortIds, isArchivedTest, isAwaitingMarking } from "@/lib/data/selectors";
import { gradeSubmission } from "@/lib/grading";
import { displayName, isTestAccount } from "@/lib/display-name";
import { pausesOf, usePausedIds } from "@/lib/paused";
import { parentTestClosing, studentTestClosing } from "@/lib/portal-messages";
import { useStudentProfiles } from "@/lib/student-profiles";
import { useActivity } from "@/lib/activity-admin";
import { isInPersonStudent } from "@/lib/in-person";
import { buildAttention, NEEDS_YOU, recordingReport } from "@/lib/attention";
import { AttentionList, type AttentionAct } from "@/components/admin/AttentionList";
import { usePushDevices } from "@/lib/push-devices";
import { AWAY_UNTIL, CONTACT_PARENT, CONTACT_STUDENT, awayUntilMap, messageWhen } from "@/lib/reminders";
import { ClassBrief } from "@/components/admin/brief/ClassBrief";
import { Face } from "@/components/admin/brief/parts";
import { kidOf, recentTests, studentsInSlot, testKeys, usualRange } from "@/lib/class-brief";
import { patchHand, useMarks } from "@/lib/mark-store";
import { StartCard } from "@/components/admin/StartCard";
import { SlippingCard } from "@/components/admin/SlippingCard";
import { WellBuiltCard } from "@/components/admin/WellBuiltCard";
import { HealthLine } from "@/components/admin/Automations";
import { NotifyCoverage } from "@/components/admin/NotifyCoverage";
import { RemindersPanel } from "@/components/admin/RemindersPanel";
import { MSG_PARENT, MSG_STUDENT, introNeeded, logMessage } from "@/lib/sent-log";
import { addDays, clock, levelName, liveSlotsOn, pkDate, slotKey, useClassLinks, useSchedule } from "@/lib/classes";
import { formatRelative } from "@/lib/time";
import { createRetest, reachOf, retestQuestions, retestTarget, weakTopics } from "@/lib/retest";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button, Card, Icon } from "@/components/ui";
import { buttonClasses } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { countPill, panelLink, panelTitle, statLabel, statNote, statTile, statValue } from "@/components/admin/surface";
import { PortalArt } from "@/components/student/PortalArt";

const DAY = 86_400_000;
// The tidied name ("ali.k2" shows as "Ali K"), never the raw username.
const nameOf = (s: Student) => displayName(s.username) || s.username;
const waTo = (e164: string | undefined, text: string) =>
  e164 ? `https://wa.me/${e164.replace(/\D/g, "")}?text=${encodeURIComponent(text)}` : null;

function greeting(d: Date) {
  // Pakistan time, like the date under it, whatever zone the laptop or tablet is set to.
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Karachi" }).format(d));
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

/**
 * Admin home: everything that needs Hamza today on one screen, each with the
 * one action that deals with it. Read-only except "Make a retest", which goes
 * through the existing store actions. Respects the sidebar cohort filter.
 */
export default function TodayPage() {
  const db = useDatabase();
  const store = useStore();
  const router = useRouter();
  const { toast } = useToast();
  const { cohortId } = useAdminFilter();
  const nowMs = useNow();
  const profiles = useStudentProfiles(); // Groundwork cards, recordings opened, the list below
  const profilesReady = Object.keys(profiles).length > 0;
  const todayPk = pkDate(nowMs);
  const { links: classLinks } = useClassLinks(todayPk, todayPk);
  // The last week's recordings and joins, for "missed a class and hasn't opened the recording" (no polling: once, and when the tab comes back).
  // Joins go back three weeks: absences are counted per subject, and a run of misses can be longer than a week.
  const weekAgo = addDays(todayPk, -7);
  const { links: weekLinks, joins: weekJoins, ready: weekReady, joinsOk } = useClassLinks(addDays(todayPk, -21), todayPk, true, false);
  // Last time on the portal, for "not on the portal for 7 days".
  const activity = useActivity(addDays(todayPk, -14), db);
  useSchedule(); // re-render when the timetable loads or changes
  const heroClass = liveSlotsOn(db, todayPk).find((s) => nowMs < s.endMs); // all day, so the class at a glance is there whenever Hamza looks
  // Before the start card shows: when (and which level) the next class is, up to a week ahead.
  const nextClass = heroClass
    ? undefined
    : Array.from({ length: 8 }, (_, i) => liveSlotsOn(db, addDays(todayPk, i)))
        .flat()
        .find((s) => s.startMs > nowMs);
  const nextName = nextClass ? `${levelName(nextClass)} ${nextClass.subject}` : "";
  const nextLabel = nextClass
    ? `${
        nextClass.date === todayPk
          ? "today"
          : nextClass.date === addDays(todayPk, 1)
            ? "tomorrow"
            : new Date(`${nextClass.date}T12:00:00+05:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short", timeZone: "Asia/Karachi" })
      }, ${clock(nextClass.start)}`
    : null;
  // "Checked" is saved with the reminder log, so it holds on the laptop and
  // the tablet alike (older ticks made on this device still count).
  const [localChecked] = useState<Record<string, number>>(() => {
    try {
      return typeof window === "undefined" ? {} : (JSON.parse(localStorage.getItem("ht_checked") ?? "{}") as Record<string, number>);
    } catch {
      return {};
    }
  });
  const checked = useMemo(() => {
    const m: Record<string, number> = { ...localChecked };
    // A parent message sent (or marked done) from "Tell parents" counts as checked here too, so the two lists never offer the same message.
    const told = new Set(["checked", "absent_streak", "missed_test", "low_score"]);
    for (const r of db.remindersSent) if (told.has(r.kind)) m[r.studentId] = Math.max(m[r.studentId] ?? 0, +new Date(r.sentAt));
    return m;
  }, [db.remindersSent, localChecked]);
  // Tests whose full "not handed in" list has been opened (a big class would bury the page otherwise).
  const [allMissing, setAllMissing] = useState<string[]>([]);
  // Every button on the list hides the student for a week ("checked"); Message and Parent also
  // say which way Hamza got in touch (for the next step), and Away keeps them off until a day.
  const onAct = (id: string, a: AttentionAct) => {
    // Only marks that weren't there already are undone by Undo (an earlier tick today stays).
    const added: Array<[string, string]> = [];
    const mark = (kind: string, ref: string) => {
      if (!db.remindersSent.some((r) => r.studentId === id && r.kind === kind && r.ref === ref)) added.push([kind, ref]);
      store.markReminderSent(id, kind, ref);
    };
    const undo = { label: "Undo", onClick: () => added.forEach(([kind, ref]) => store.unmarkReminderSent(id, kind, ref)) };
    const st = db.students.find((x) => x.id === id);
    const who = st ? nameOf(st) : "This student";
    mark("checked", todayPk);
    if (a.kind === "student" || a.kind === "spoke") mark(CONTACT_STUDENT, todayPk);
    if (a.kind === "parent" || a.kind === "parent_knows") mark(CONTACT_PARENT, todayPk);
    // A pre-written WhatsApp was opened: logged with what it was about (History, and the first-two rule).
    if ((a.kind === "student" || a.kind === "parent") && a.what) logMessage(store, id, a.kind, a.what);
    if (a.kind === "away") {
      mark(AWAY_UNTIL, a.until);
      toast(`Away until ${new Date(`${a.until}T12:00:00+05:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}. They're off this list, parent reminders and nudges until then.`, "success", undo);
    }
    if (a.kind === "spoke" || a.kind === "parent_knows") toast(`${who} is hidden for a week.`, "success", undo);
  };
  // Who has phone reminders on: the rest get a "No phone reminders" chip.
  const pushOn = usePushDevices(db.students.map((s) => s.id));

  // The heavy sums below follow the clock in 5-minute steps, not every 30 s tick.
  const tick = Math.floor(nowMs / 300_000) * 300_000;
  // Paused students are left out of every list here until resumed.
  const pausedIds = usePausedIds();
  const data = useMemo(() => {
    // Switched-off cohorts are archived: they never show up on Today. Nor does
    // Hamza's own test account (its papers still open from Submissions).
    const off = archivedCohortIds(db);
    const inScope = (s: Student) => !off.has(s.cohortId) && !isTestAccount(s) && !pausedIds.has(s.id) && (cohortId === null || s.cohortId === cohortId);
    const testInScope = (t: Test) =>
      !isArchivedTest(db, t, off) && (cohortId === null || t.cohortId === null || t.cohortId === cohortId);
    const everyone = db.students.filter(inScope);
    // Marking and replies cover every student; the lists that chase people (who
    // needs me, who hasn't handed in, averages) leave in-person students out.
    const allIds = new Set(everyone.map((s) => s.id));
    const students = everyone.filter((s) => !isInPersonStudent(db, s));
    const studentIds = new Set(students.map((s) => s.id));
    const live = db.tests.filter((t) => t.status !== "draft" && testInScope(t));

    // The same rule as the Submissions page, so the two counts agree.
    const toMark = db.submissions
      .filter((s) => allIds.has(s.studentId) && isAwaitingMarking(db, s, off))
      .sort((a, b) => (a.submittedAt ?? "").localeCompare(b.submittedAt ?? ""));

    // Homework hand-ins still waiting for a reply, oldest first.
    const toReply = db.assignmentSubmissions
      .filter((x) => !x.feedback && allIds.has(x.studentId))
      .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));

    const handedIn = (t: Test) =>
      new Set(db.submissions.filter((s) => s.testId === t.id && s.status !== "in_progress").map((s) => s.studentId));

    const closing = live
      .filter((t) => +new Date(t.opensAt) <= tick && +new Date(t.closesAt) > tick && +new Date(t.closesAt) - tick < 2 * DAY)
      .sort((a, b) => +new Date(a.closesAt) - +new Date(b.closesAt))
      .map((t) => {
        const done = handedIn(t);
        const eligible = eligibleStudents(db, t).filter((s) => studentIds.has(s.id));
        return { test: t, eligible, missing: eligible.filter((s) => !done.has(s.id)) };
      });

    // Students who need Hamza today (lib/attention.ts has every rule and threshold).
    // Hamza's rules (2026-11-09) still hold: grade targets never put a student here.
    const recordings = recordingReport(db, {
      links: weekLinks,
      joins: weekJoins,
      profiles,
      students,
      from: weekAgo,
      to: todayPk,
      nowMs: tick,
    });
    const attention = buildAttention(db, {
      students,
      tests: live,
      nowMs: tick,
      checked,
      profiles,
      profilesReady,
      activity: activity.data,
      recordings: weekReady ? recordings : [],
      joins: weekJoins,
      awayUntil: awayUntilMap(db),
      joinsOk,
      pausesOf,
    });
    const hasResults = db.submissions.some((x) => x.status === "released" && studentIds.has(x.studentId));

    const monthAgo = tick - 30 * DAY;
    const recentPcts = db.submissions
      .filter((x) => x.status === "released" && studentIds.has(x.studentId) && +new Date(x.submittedAt ?? 0) >= monthAgo)
      .flatMap((x) => {
        const t = testById(db, x.testId);
        return t ? [gradeSubmission(t, x).percent] : [];
      });
    const avg30 = recentPcts.length ? Math.round(recentPcts.reduce((a, b) => a + b, 0) / recentPcts.length) : null;

    const weak = weakTopics(db, cohortId).map((w) => ({ ...w, available: retestQuestions(db, w.subject, w.name).length }));

    return { toMark, toReply, closing, attention, avg30, weak, studentCount: students.length, hasResults, students };
  }, [db, cohortId, tick, checked, profiles, profilesReady, weekLinks, weekJoins, weekReady, weekAgo, todayPk, activity.data, pausedIds, joinsOk]);

  const cohortName = cohortId ? cohortById(db, cohortId)?.name : null;

  function makeRetest(subject: string, topic: string) {
    const id = createRetest(store, db, { cohortId, subject, topic });
    if (!id) {
      toast("No questions on that topic yet. Add some to the question bank first.", "error");
      return;
    }
    const reach = reachOf(db, { cohortId, ...retestTarget(db, subject, topic) });
    toast(`Retest drafted for ${reach === 1 ? "1 student" : `${reach} students`}. Check it, then press Publish.`, "success");
    router.push(`/admin/tests/${id}`);
  }

  const [openTile, setOpenTile] = useState<string | null>(null);
  // Links from other pages open a list by name ("/admin/today#attention").
  useEffect(() => {
    const id = requestAnimationFrame(() => window.location.hash === "#attention" && setOpenTile("attention"));
    return () => cancelAnimationFrame(id);
  }, []);
  // The class at a glance: everyone in the next class, with their marks by question part.
  const classStudents = useMemo(() => (heroClass ? studentsInSlot(db, heroClass, data.students) : []), [db, data.students, heroClass]);
  const classTests = useMemo(() => (heroClass ? recentTests(db, heroClass.subject, tick) : []), [db, heroClass, tick]);
  const { parts, hands, ready: marksReady, failed: marksFailed } = useMarks(testKeys(classTests), data.students.map((s) => s.id));
  // Homework reasons count every subject; the summary shows this subject's own homework instead.
  const classKids = heroClass
    ? classStudents
        .map((s) => {
          const row = data.attention.problems.find((r) => r.student.id === s.id);
          return { score: row?.score ?? 0, kid: kidOf(db, s, { subject: heroClass.subject, subjectId: heroClass.subjectId, classId: s.classIds.includes(heroClass.classId) ? heroClass.classId : undefined, nowMs: tick, hand: hands[s.id], lists: parts, reasons: row?.reasons.filter((r) => !r.kind.startsWith("homework")).map((r) => r.label) }) };
        })
        .sort((a, b) => b.score - a.score || Number(!!b.kid.speak) - Number(!!a.kid.speak) || a.kid.name.localeCompare(b.kid.name))
        .map((x) => x.kid)
    : [];
  const forMe = data.students.flatMap((student) => {
    const h = hands[student.id];
    const held = Object.keys(h?.sent ?? {}).flatMap((id) => {
      const sub = db.submissions.find((x) => x.id === id && x.status === "submitted"), test = sub && testById(db, sub.testId);
      return sub && test ? [{ student, sub, test, ask: "" }] : [];
    });
    return [...held, ...(h?.ask ? [{ student, sub: undefined, test: undefined, ask: h.ask.text }] : [])];
  });
  const lookLine = (sub: Submission, test: Test) => {
    const g = gradeSubmission(test, sub), usual = usualRange(db, sub.studentId, test, sub.id);
    return `${g.awarded} of ${g.total}, ${Math.round(g.percent)}%.${usual ? ` Usual range ${usual[0]}% to ${usual[1]}%.` : ""}`;
  };

  const stats = [
    { label: "Average, last 30 days", value: data.avg30 === null ? "None yet" : `${data.avg30}%`, href: "/admin/analytics", note: null as string | null },
    { label: "New this week", value: data.attention.newcomers.length, href: "/admin/roster", note: null as string | null },
  ];

  // Behind the four tiles: the same lists as before, one opened at a time.
  const checkOn = data.attention.problems.filter((r) => r.score >= NEEDS_YOU);
  const missingNow = [...new Map(data.closing.flatMap((c) => c.missing).map((s) => [s.id, s])).values()];
  const faceOf = (s: Student) => ({ id: s.id, name: nameOf(s), photo: s.photoUrl });
  const tiles: Array<{ id: string; title: string; note: string; faces: Student[]; body: React.ReactNode }> = [
    {
      id: "to-mark",
      title: "Papers and homework",
      note: data.toMark.length + data.toReply.length ? [data.toMark.length && `${data.toMark.length} to check`, data.toReply.length && `${data.toReply.length} to reply to`].filter(Boolean).join(", ") : "All done",
      faces: [],
      body: (
        <Card id="to-mark" className="scroll-mt-24 p-5 sm:p-6">
          <h2 className={panelTitle}>To mark</h2>
          {data.toMark.length === 0 ? (
            <div className="mt-3 flex items-center gap-4">
              <PortalArt group="scenes" name="empty-nothing-to-mark" width={72} height={72} sized className="-my-1 shrink-0" imgClassName="object-contain" />
              <p className="text-base text-ink-2">{data.toReply.length ? "No test papers waiting." : "All marked. Nothing waiting."}</p>
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-hairline">
              {data.toMark.slice(0, 6).map((sub) => {
                const st = db.students.find((x) => x.id === sub.studentId);
                const t = testById(db, sub.testId);
                // Past 48 hours, the wait itself shows in amber so old papers stand out.
                const waited = sub.submittedAt ? nowMs - +new Date(sub.submittedAt) : 0;
                const days = waited > 2 * DAY ? Math.floor(waited / DAY) : 0;
                return (
                  <li key={sub.id}>
                    <Link href={`/admin/grading/${sub.id}`} className="group -mx-2 flex min-h-12 items-center justify-between gap-3 rounded-field px-2 py-2.5 transition-colors hover:bg-white/[0.025]">
                      <span className="min-w-0">
                        <span className="block truncate text-base font-semibold text-ink">{st ? nameOf(st) : "Student"}</span>
                        <span className="block truncate text-sm text-ink-2">{t?.title}</span>
                      </span>
                      <span className="shrink-0 text-right text-sm tabular-nums text-ink-3">
                        {sub.submittedAt ? new Date(sub.submittedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Karachi" }) : ""}
                        {days > 0 && <span className="block text-xs font-semibold text-ink-3">Waiting {days} {days === 1 ? "day" : "days"}</span>}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          {data.toMark.length > 6 && (
            <Link href="/admin/submissions" className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-ink-2 hover:text-ink">
              See all {data.toMark.length} <Icon.ChevronRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          )}
          {data.toReply.length > 0 && (
            <>
              <h3 className="label-quiet mt-5 border-t border-hairline pt-4 text-ink-3">Homework to reply to</h3>
              <ul className="mt-1 divide-y divide-hairline">
                {Object.entries(
                  data.toReply.reduce<Record<string, number>>((m, x) => ((m[x.assignmentId] = (m[x.assignmentId] ?? 0) + 1), m), {}),
                )
                  .slice(0, 4)
                  .map(([aid, n]) => (
                    <li key={aid}>
                      <Link href={`/admin/assignments?open=${aid}`} className="-mx-2 flex min-h-12 items-center justify-between gap-3 rounded-field px-2 py-2.5 transition-colors hover:bg-white/[0.025]">
                        <span className="min-w-0 truncate text-base font-semibold text-ink">{db.assignments.find((a) => a.id === aid)?.title ?? "Homework"}</span>
                        <span className={countPill}>{n} to reply</span>
                      </Link>
                    </li>
                  ))}
              </ul>
            </>
          )}
        </Card>
      ),
    },
    {
      id: "attention",
      title: "Check on",
      note: checkOn.length ? `${checkOn.length} ${checkOn.length === 1 ? "student" : "students"}` : "Nobody today",
      faces: checkOn.map((r) => r.student),
      body: (
        <AttentionList
          data={data.attention}
          studentCount={data.studentCount}
          nowMs={nowMs}
          loadingMore={!profilesReady || weekReady === null || (activity.data === null && !activity.error)}
          pushOn={pushOn}
          onAct={onAct}
        />
      ),
    },
    {
      id: "closing",
      title: "Closing in 48 hours",
      note: data.closing.length ? `${data.closing.length} ${data.closing.length === 1 ? "test" : "tests"}, ${missingNow.length} not handed in` : "No tests",
      faces: missingNow,
      body: (
        <Card id="closing" className="scroll-mt-24 p-5 sm:p-6">
          <h2 className={panelTitle}>Closing in the next 48 hours</h2>
          {data.closing.length === 0 ? (
            <p className="mt-2 text-base text-ink-2">No tests closing soon.</p>
          ) : (
            <ul className="mt-2 divide-y divide-hairline">
              {data.closing.map(({ test, eligible, missing }) => (
                <li key={test.id} className="py-3 first:pt-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <Link href={`/admin/tests/${test.id}`} className="inline-flex min-h-11 items-center text-base font-semibold text-ink underline-offset-4 hover:underline">{test.title}</Link>
                    <span className="shrink-0 text-sm tabular-nums text-ink-3">Closes {formatRelative(test.closesAt, nowMs)}</span>
                  </div>
                  <p className="text-sm tabular-nums text-ink-2">
                    {eligible.length - missing.length} of {eligible.length} handed in
                  </p>
                  {missing.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {(allMissing.includes(test.id) ? missing : missing.slice(0, 12)).map((s) => {
                        // To the student if we have their number, else to the parent (worded for them).
                        const link = s.phone
                          ? waTo(s.phone, studentTestClosing({ id: s.id, username: s.username, intro: introNeeded(db, s.id, "student"), title: test.title, when: messageWhen(test.closesAt, nowMs) }))
                          : waTo(s.whatsapp, parentTestClosing({ id: s.id, username: s.username, intro: introNeeded(db, s.id, "parent"), title: test.title, when: messageWhen(test.closesAt, nowMs) }));
                        // Reminded today (saved with the message log, so every device shows it): a quiet tick, still tappable.
                        const reminded = db.remindersSent.some((r) => r.studentId === s.id && (r.kind === MSG_STUDENT || r.kind === MSG_PARENT) && r.ref === `test_closing:${todayPk}`);
                        return link ? (
                          <a key={s.id} href={link} target="_blank" rel="noopener noreferrer" onClick={() => logMessage(store, s.id, s.phone ? "student" : "parent", "test_closing")} className={cn("inline-flex min-h-9 items-center rounded-full border border-border-strong px-3 text-sm font-semibold transition-colors hover:border-ink-3 hover:bg-surface-2 max-md:min-h-11", reminded ? "text-ink-3" : "text-ink")}>
                            {reminded ? `${nameOf(s)}, reminded` : `Remind ${nameOf(s)}`}
                          </a>
                        ) : (
                          <span key={s.id} className="inline-flex min-h-9 items-center rounded-full bg-surface-2 px-3 text-sm text-ink-3" title="No number saved">
                            {nameOf(s)}
                          </span>
                        );
                      })}
                      {missing.length > 12 && !allMissing.includes(test.id) && (
                        <button
                          type="button"
                          onClick={() => setAllMissing((v) => [...v, test.id])}
                          className="inline-flex min-h-9 items-center rounded-full px-3 text-sm font-semibold text-ink-2 transition-colors hover:text-ink max-md:min-h-11"
                        >
                          Show {missing.length - 12} more
                        </button>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      ),
    },
    {
      id: "parents",
      title: "Parents",
      note: "Messages to send",
      faces: [],
      body: (
        <>
          <RemindersPanel joins={weekJoins} joinsOk={joinsOk} />
        </>
      ),
    },
  ];

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8">
      <PageHeader
        title={`${greeting(new Date(nowMs))}, Hamza`}
        subtitle={`${new Date(nowMs).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Karachi" })}${cohortName ? `, ${cohortName}` : ""}`}
      />

      {/* Only shows when something needs you: Google, the timer, a missing link or recording. */}
      <HealthLine />

      {/* Today's next class until it ends, with the class at a glance until it begins. */}
      {heroClass && (
        <StartCard slot={heroClass} url={classLinks.find((l) => slotKey(l) === slotKey(heroClass))?.meetUrl ?? null} nowMs={nowMs}>
          {marksReady || marksFailed ? <ClassBrief kids={classKids} /> : <p role="status" className="w-full text-sm text-ink-3">Getting the class ready…</p>}
        </StartCard>
      )}
      {nextLabel && (
        <Link href="/admin/classes" className={cn(panelLink, "mb-4 flex min-h-14 items-center justify-between gap-3 px-5 py-3 text-base text-ink-2")}>
          {/* A quiet label, then one clean line: the class, the day and the time. */}
          <span className="min-w-0">
            <span className="label-quiet block text-ink-3">Next class</span>
            <span className="mt-0.5 block text-base text-ink-2">
              {/* Phones: the class on one line, the day and time under it (never "A2" alone on a line). */}
              <span className="block whitespace-nowrap font-semibold text-ink sm:inline">{nextName}</span>
              <span className="block whitespace-nowrap tabular-nums sm:ml-3 sm:inline">{nextLabel}</span>
            </span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-sm text-ink-3">Classes <Icon.ChevronRight className="h-3.5 w-3.5" aria-hidden /></span>
        </Link>
      )}

      {/* Papers the assistant held back, and what only Hamza can decide. */}
      {forMe.map(({ student, sub, test, ask }) => (
        <Card key={`${student.id}${sub?.id ?? ""}`} className="mb-3 flex flex-wrap items-center gap-3 p-4 sm:px-6">
          <Face k={faceOf(student)} />
          <p className="min-w-0 flex-1 text-base font-semibold text-ink">
            {sub && test ? `Look at ${nameOf(student)}'s ${test.title} before it goes out` : nameOf(student)}
            <span className="block text-sm font-normal text-ink-2">{sub && test ? lookLine(sub, test) : ask}</span>
          </p>
          {sub ? (
            <Link href={`/admin/grading/${sub.id}`} className={buttonClasses({ variant: "secondary", size: "sm" })}>Open paper</Link>
          ) : (
            <Button size="sm" variant="secondary" onClick={() => patchHand(student.id, { ask: "" })}>Done</Button>
          )}
        </Card>
      ))}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.filter((t) => t.id === openTile || !["All done", "Nobody today", "No tests"].includes(t.note)).map((t) => (
          <button key={t.id} type="button" aria-expanded={openTile === t.id} onClick={() => setOpenTile(openTile === t.id ? null : t.id)} className={cn(panelLink, "flex flex-col items-start gap-1 p-4 text-left sm:p-5", openTile === t.id && "bg-surface-2")}>
            <span className="text-base font-semibold text-ink">{t.title}</span>
            <span className="text-sm tabular-nums text-ink-2">{t.note}</span>
            {t.faces.length > 0 && <span className="mt-2 flex items-center gap-1">{t.faces.slice(0, 5).map((s) => <Face key={s.id} k={faceOf(s)} size={24} />)}</span>}
          </button>
        ))}
      </div>
      {openTile && openTile !== "rest" && <div className="mt-4 space-y-4">{tiles.find((t) => t.id === openTile)?.body}</div>}

      <button type="button" aria-expanded={openTile === "rest"} onClick={() => setOpenTile(openTile === "rest" ? null : "rest")} className="mt-3 inline-flex min-h-11 items-center px-1 text-sm font-semibold text-ink-3 hover:text-ink">
        {openTile === "rest" ? "Show less" : "Show everything else"}
      </button>
      {openTile === "rest" && (
        <div className="space-y-4">
          <NotifyCoverage />
      {/* At a glance */}
      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <a key={s.label} href={s.href} className={cn(panelLink, statTile)}>
            <p className={statLabel}>{s.label}</p>
            <p className={statValue}>{s.value}</p>
            {s.note && <p className={statNote}>{s.note}</p>}
          </a>
        ))}
      </div>
        {/* Weak topics → retest */}
        <Card className="p-5 sm:p-6 lg:col-span-2">
          <h2 className={panelTitle}>Weakest topics</h2>
          <p className="mt-1 max-w-[65ch] text-sm text-ink-3">From released results{cohortName ? ` in ${cohortName}` : ""}. A retest is drafted from your question bank and past tests, and stays hidden until you publish it.</p>
          {data.weak.length === 0 ? (
            <p className="mt-3 text-base text-ink-2">{data.hasResults ? "No topic is under 70%." : "No results released yet."}</p>
          ) : (
            <ul className="mt-4 grid divide-y divide-hairline border-t border-hairline md:grid-cols-3 md:divide-x md:divide-y-0">
              {data.weak.map((w) => (
                <li key={`${w.subject}|${w.name}`} className="flex flex-col py-4 md:px-5 md:first:pl-0 md:last:pr-0">
                  <p className="text-sm text-ink-3">{w.subject}</p>
                  <p className="text-base font-semibold text-ink">{w.name}</p>
                  <div className="mt-3 h-1 overflow-hidden rounded-full bg-surface-2" aria-hidden>
                    <div className={cn("h-full rounded-full", w.percent < 50 ? "bg-error" : "bg-warning")} style={{ width: `${Math.max(4, Math.round(w.percent))}%` }} />
                  </div>
                  <p className="mb-4 mt-1.5 text-sm tabular-nums text-ink-2">{Math.round(w.percent)}% of marks</p>
                  <Button
                    size="sm"
                    variant="secondary"
                    className="mt-auto self-start"
                    disabled={w.available === 0}
                    onClick={() => makeRetest(w.subject, w.name)}
                  >
                    <Icon.Refresh className="h-4 w-4" />
                    {w.available === 0 ? "No questions yet" : `Make a retest, ${w.available} ${w.available === 1 ? "question" : "questions"}`}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
          <WellBuiltCard db={db} profiles={profiles} nowMs={nowMs} cohortId={cohortId} />
          <SlippingCard db={db} profiles={profiles} nowMs={nowMs} cohortId={cohortId} />
        </div>
      )}
    </div>
  );
}
