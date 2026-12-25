"use client";

import { cohortById } from "@/lib/data/selectors";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { AttendanceStatus } from "@/types";
import { useDatabase, useStore } from "@/lib/data/store";
import { useAdminFilter, useStickyFilter } from "@/lib/admin-filter";
import { attendancePercent, archivedCohortIds, canBeSwept, countsFor } from "@/lib/data/selectors";
import { addDays, slotsForStudent } from "@/lib/timetable";
import { isInPersonStudent } from "@/lib/in-person";
import { displayName, isTestAccount } from "@/lib/display-name";
import { reasonLabel, useAccess } from "@/lib/paused";
import { useToast } from "@/components/toast";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button, Card, Select, EmptyState, Icon, Modal, filterField, segmentGroup, segmentItem } from "@/components/ui";
import { buttonClasses } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { useClassLinks, useSchedule, useScheduleLoaded } from "@/lib/classes";
import { useNow } from "@/hooks/useNow";
import { useTablet } from "@/hooks/useTablet";
import { useAuth } from "@/lib/auth-context";
import { isTa, taMayOpen } from "@/lib/staff";
import { StudentQuickLook, useRoomy } from "@/components/admin/StudentQuickLook";
import { useStudentAccess } from "@/components/admin/StudentAccess";

type Mode = "daily" | "monthly";

const STATUS: { value: AttendanceStatus; label: string; tone: string }[] = [
  { value: "present", label: "Present", tone: "border-success bg-success-soft text-success" },
  { value: "late", label: "Late", tone: "border-warning bg-warning-soft text-warning" },
  { value: "absent", label: "Absent", tone: "border-error bg-error-soft text-error" },
];

// Pakistan date, so early-morning marks never land on yesterday.
const todayISO = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(new Date());
const monthStart = (iso: string) => `${iso.slice(0, 7)}-01`;
const dayLabel = (iso: string) =>
  new Date(`${iso}T12:00:00+05:00`).toLocaleDateString("en-GB", { timeZone: "Asia/Karachi", weekday: "long", day: "numeric", month: "long" });

export default function AttendancePage() {
  const db = useDatabase();
  const store = useStore();
  const { toast } = useToast();
  const { cohortId } = useAdminFilter();
  useSchedule(); // re-render when the timetable loads: class times decide who "Mark the rest" may sweep
  // Until Hamza's timetable has arrived, "no class this day" can't be judged: nobody is left out for it.
  const scheduleLoaded = useScheduleLoaded();
  const nowMs = useNow();

  const [mode, setMode] = useState<Mode>("daily");
  // The class stays picked while Hamza moves around the console (as the other pages' filters do).
  const [pickedClass, setPickedClass] = useStickyFilter("attendance-class");
  const classId = pickedClass[0] ?? "";
  const setClassId = (id: string) => setPickedClass(id ? [id] : []);
  const [date, setDate] = useState(todayISO);
  // "Mark the rest": asked first, then undoable (from the toast, or the line under the counts).
  const [sweepAsk, setSweepAsk] = useState<{ status: AttendanceStatus; ids: string[]; classId: string | null; date: string } | null>(null);
  const [lastSweep, setLastSweep] = useState<{ status: AttendanceStatus; count: number; classId: string | null; date: string; undo: () => void } | null>(null);

  // A mark tapped off by a second tap: its row says so, with Undo, until they are marked again.
  const [cleared, setCleared] = useState<{ studentId: string; date: string; label: string; undo: () => void } | null>(null);

  // Paused (on a break, fees due) and left (finished or dropped out). A left student is always paused too.
  const access = useAccess();
  // The teaching tablet: a name opens the roster's quick look, and held wide the register is two columns.
  const { session } = useAuth();
  const staff = isTa(session);
  // An assistant gets it only with the Roster switched on for them: it is the same page in small.
  const namesOpen = useTablet() !== null && (!staff || taMayOpen("/admin/roster", session));
  const roomy = useRoomy();
  const router = useRouter();
  const [peek, setPeek] = useState<string | null>(null);
  const accessActions = useStudentAccess();
  const pausedIds = access.paused;
  const leftIds = access.left;
  const students = useMemo(() => {
    const off = archivedCohortIds(db);
    return (
      db.students
        .filter((s) => !off.has(s.cohortId))
        // Students who finished or dropped out have no register any more.
        .filter((s) => !leftIds[s.id])
        // In-person students have no register.
        .filter((s) => !isInPersonStudent(db, s))
        .filter((s) => (cohortId ? s.cohortId === cohortId : true))
        // Their own classes, else their cohort's (the same rule the portal uses).
        .filter((s) => (classId ? (s.classIds.length ? s.classIds : (cohortById(db, s.cohortId)?.classIds ?? [])).includes(classId) : true))
        // Paused students go to the bottom, so the register reads as the students who are here.
        .sort((a, b) => Number(pausedIds.has(a.id)) - Number(pausedIds.has(b.id)) || a.username.localeCompare(b.username))
    );
  }, [db, cohortId, classId, leftIds, pausedIds]);

  const month = monthStart(date);
  // Who tapped Join on this day (and when), so the register shows who actually came.
  const { joins } = useClassLinks(date, date, true, date === todayISO());

  if (db.students.length === 0) {
    return (
      <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8">
        <PageHeader title="Attendance" />
        <EmptyState icon={<Icon.Users />} title="No students yet" />
      </div>
    );
  }

  return (
    <div className={cn("mx-auto w-full px-5 py-8 sm:px-8", roomy ? "max-w-none" : "max-w-6xl")}>
      <PageHeader
        title="Attendance"
        subtitle={
          mode === "daily"
            ? "Filled in by itself from Join taps: late after 10 minutes, absent after class if they never joined. Tap to change any mark."
            : "One percentage per student"
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className={segmentGroup}>
          {(["daily", "monthly"] as Mode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              aria-pressed={mode === m}
              className={cn(segmentItem(mode === m), "capitalize")}
            >
              {m}
            </button>
          ))}
        </div>

        <Select value={classId} onChange={(e) => setClassId(e.target.value)} compact wrapperClassName="min-w-0 flex-1 basis-48 max-sm:basis-full sm:max-w-64" aria-label="Level">
          <option value="">All levels</option>
          {db.classes.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </Select>

        {/* The date and its two arrows stay together as one control, whatever the screen width. */}
        <div className="flex shrink-0 items-center gap-2">
          {mode === "daily" && (
            <button type="button" onClick={() => setDate(addDays(date, -1))} aria-label="Previous day" className="flex h-10 w-10 shrink-0 max-md:h-11 max-md:w-11 items-center justify-center rounded-full border border-field text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink max-md:h-11 max-md:w-11 any-pointer-coarse:h-11 any-pointer-coarse:w-11">
              <Icon.ChevronLeft className="h-4 w-4" />
            </button>
          )}
          <input
            type={mode === "daily" ? "date" : "month"}
            value={mode === "daily" ? date : date.slice(0, 7)}
            // The picker's Clear button sends an empty value: keep the last real date, or marks would be saved with no day.
            // A typed future date is ignored too: `max` only limits the picker, not the keyboard.
            onChange={(e) => e.target.value && e.target.value <= e.target.max && setDate(mode === "daily" ? e.target.value : `${e.target.value}-01`)}
            max={mode === "daily" ? todayISO() : todayISO().slice(0, 7)}
            className={filterField}
            aria-label={mode === "daily" ? "Date" : "Month"}
          />
          {mode === "daily" && (
            <button type="button" disabled={date >= todayISO()} onClick={() => setDate(addDays(date, 1))} aria-label="Next day" className="flex h-10 w-10 shrink-0 max-md:h-11 max-md:w-11 items-center justify-center rounded-full border border-field text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink disabled:opacity-40 max-md:h-11 max-md:w-11 any-pointer-coarse:h-11 any-pointer-coarse:w-11">
              <Icon.ChevronRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* The date written the console's way ("Friday 20 November"); the box itself follows the device. */}
      {mode === "daily" && <p className="mb-3 text-sm font-semibold text-ink-2">{dayLabel(date)}</p>}

      {students.length === 0 ? (
        <EmptyState icon={<Icon.Users />} title="Nobody in this class" message="Pick another class or cohort." />
      ) : mode === "daily" ? (
        // Called as functions, not <Components />: declared inside this page, they would
        // remount on every save and drop the focus from the next field.
        DailyRegister({ students, classId: classId || null, date })
      ) : (
        MonthlySheet({ students, month, onSaved: () => toast("Attendance saved.", "success") })
      )}

      <Modal
        open={!!sweepAsk}
        onClose={() => setSweepAsk(null)}
        title={sweepAsk ? `Mark ${sweepAsk.ids.length} ${sweepAsk.ids.length === 1 ? "student" : "students"} ${sweepAsk.status}?` : ""}
        description={
          sweepAsk
            ? `Everyone not marked yet on ${dayLabel(sweepAsk.date)}${sweepAsk.classId ? ` in ${db.classes.find((c) => c.id === sweepAsk.classId)?.name ?? "this class"}` : ""} will be marked ${sweepAsk.status}.`
            : ""
        }
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setSweepAsk(null)}>Cancel</Button>
            <Button variant={sweepAsk?.status === "absent" ? "danger" : "primary"} onClick={confirmSweep}>
              {sweepAsk ? `Mark ${sweepAsk.ids.length} ${sweepAsk.status}` : "Mark"}
            </Button>
          </>
        }
      >
        <p className="text-base text-ink-2">You can undo this straight after.</p>
      </Modal>

      {namesOpen && (
        <StudentQuickLook
          studentId={peek}
          order={students.map((s) => s.id)}
          onMove={setPeek}
          onClose={() => setPeek(null)}
          staff={staff}
          access={access}
          actions={
            staff
              ? undefined
              : {
                  edit: (s) => router.push(`/admin/roster?edit=${s.id}`),
                  pause: (s) => { setPeek(null); accessActions.askPause([s]); },
                  resume: (s) => accessActions.resume([s]),
                  leave: (s) => { setPeek(null); accessActions.askLeave([s]); },
                  bringBack: (s) => accessActions.bringBack([s]),
                  farewell: (s) => { setPeek(null); accessActions.sendFarewell([s]); },
                }
          }
        />
      )}
      {namesOpen && !staff && accessActions.ui}
    </div>
  );

  function confirmSweep() {
    if (sweepAsk) doSweep(sweepAsk);
  }
  /** Marks everyone listed at once, with Undo straight after. */
  function doSweep(ask: { status: AttendanceStatus; ids: string[]; classId: string | null; date: string }) {
    const { status, ids, classId: cls, date: day } = ask;
    setSweepAsk(null);
    const undoMarks = store.markAttendanceMany(ids, cls, day, status);
    let undone = false;
    const undo = () => {
      if (undone) return;
      undone = true;
      const back = undoMarks();
      setLastSweep(null);
      toast(back === ids.length ? `${back} put back to not marked.` : `${back} put back to not marked. ${ids.length - back} changed by hand since stay as they are.`, "success");
    };
    setLastSweep({ status, count: ids.length, classId: cls, date: day, undo });
    toast(`${ids.length} marked ${status}.`, "success", { label: "Undo", onClick: undo });
  }

  function DailyRegister({
    students,
    classId,
    date,
  }: {
    students: typeof db.students;
    classId: string | null;
    date: string;
  }) {
    // A mark made elsewhere that day (e.g. a Join tap, filed under the level) counts too, and
    // tapping edits that row, so a day never ends up with two different marks.
    const markOf = (id: string) =>
      db.attendanceDays.find((a) => a.studentId === id && a.classId === classId && a.date === date) ??
      db.attendanceDays.find((a) => a.studentId === id && a.date === date);
    const firstJoin = (id: string) =>
      joins
        .filter((j) => j.studentId === id && (!classId || j.classId === classId))
        .sort((x, y) => x.joinedAt.localeCompare(y.joinedAt))[0];
    // Before a student joined (or on their joining day, for a class that had already
    // started) they are not swept up by "Mark the rest", and a mark there is not counted.
    // Tapping still works, so a wrong mark can always be changed by hand.
    const sweepable = (s: (typeof students)[number]) =>
      canBeSwept(s, date, slotsForStudent(db, s, date).filter((sl) => !classId || sl.classId === classId).map((sl) => sl.startMs));
    // No class of theirs on the timetable this day (a weekend, a cancelled day, a level with no lesson):
    // never swept up by "Mark the rest". Tapping still works for a class held off the timetable.
    const noClass = (s: (typeof students)[number]) => scheduleLoaded && !slotsForStudent(db, s, date).some((sl) => !classId || sl.classId === classId);
    const rows = students.map((s) => {
      const mark = markOf(s.id);
      const paused = pausedIds.has(s.id);
      return { s, mark, join: firstJoin(s.id), before: !sweepable(s), noClass: noClass(s), paused, counted: !!mark && countsFor(s, date, mark.status) };
    });
    // Paused students don't decide whether the day had a class.
    const here = rows.filter((r) => !r.paused);
    const dayOff = here.length > 0 && here.every((r) => r.noClass);
    // The test account's and paused students' marks stay out of the day's counts.
    const count = (st: AttendanceStatus) => here.filter((r) => r.counted && r.mark?.status === st && !isTestAccount(r.s)).length;
    // Hamza's own test account keeps its row (tap to mark it) but is never
    // counted as "not marked" or swept up by "Mark the rest".
    // Paused students keep their row too (at the bottom), but are never swept up either.
    const unmarked = here.filter((r) => !r.mark && !r.before && !r.noClass && !isTestAccount(r.s));
    const pausedCount = rows.length - here.length;
    // "8:55 PM", written like every other time in the console.
    const clock = (at: string | number) =>
      new Date(at).toLocaleTimeString("en-GB", { timeZone: "Asia/Karachi", hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s?(am|pm)\b/i, (_, m: string) => ` ${m.toUpperCase()}`);
    // Before their class has started, "Didn't tap Join" would be unfair: say when the class is instead.
    const classStart = (s: (typeof students)[number]) =>
      Math.min(...slotsForStudent(db, s, date).filter((sl) => !classId || sl.classId === classId).map((sl) => sl.startMs));
    // Present goes straight in (Undo is right there); absent is asked first.
    const markRest = (status: AttendanceStatus) => {
      const ask = { status, ids: unmarked.map((r) => r.s.id), classId, date };
      if (status === "present") doSweep(ask);
      else setSweepAsk(ask);
    };
    // A tap marks; a second tap on the lit mark takes it off again.
    const tapMark = (s: (typeof students)[number], mark: ReturnType<typeof markOf>, opt: (typeof STATUS)[number]) => {
      if (mark?.status !== opt.value) return store.setAttendance(s.id, mark ? mark.classId : classId, date, opt.value);
      const putBack = store.clearAttendance(mark.id);
      setCleared({ studentId: s.id, date, label: opt.label, undo: () => { putBack(); setCleared(null); } });
    };
    const undoable = lastSweep && lastSweep.classId === classId && lastSweep.date === date ? lastSweep : null;

    return (
      <>
        {/* The day at a glance, and one tap for everyone not marked yet. */}
        <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <span className="font-semibold tabular-nums text-success">{count("present")} present</span>
          <span className="font-semibold tabular-nums text-warning">{count("late")} late</span>
          <span className="font-semibold tabular-nums text-error">{count("absent")} absent</span>
          <span className="tabular-nums text-ink-3">{dayOff ? "No class on this day" : `${unmarked.length} not marked`}</span>
          {pausedCount > 0 && <span className="tabular-nums text-ink-3">{pausedCount} paused, not counted</span>}
          {unmarked.length > 0 && (
            <span className="flex gap-2 max-sm:w-full max-sm:flex-col max-sm:[&>button]:w-full sm:ml-auto sm:flex-wrap">
              <button type="button" onClick={() => markRest("present")} className={buttonClasses({ variant: "secondary", size: "sm" })}>
                Mark the rest present
              </button>
              <button type="button" onClick={() => markRest("absent")} className={buttonClasses({ variant: "secondary", size: "sm" })}>
                Mark the rest absent
              </button>
            </span>
          )}
        </div>
        {undoable && (
          <p className="mb-3 flex flex-wrap items-center gap-x-2 text-sm text-ink-2" role="status">
            <span>
              {undoable.count} {undoable.count === 1 ? "student" : "students"} marked {undoable.status} for this day.
            </span>
            <button type="button" onClick={undoable.undo} className="min-h-10 any-pointer-coarse:min-h-11 font-semibold text-ink underline underline-offset-4">
              Undo
            </button>
          </p>
        )}
        <div className={roomy && rows.length > 1 ? "grid grid-cols-2 items-start gap-6" : undefined}>
        {/* Two columns read down the left, then down the right. */}
        {(roomy && rows.length > 1 ? [rows.slice(0, Math.ceil(rows.length / 2)), rows.slice(Math.ceil(rows.length / 2))] : [rows]).map((part, col) => (
        <Card key={col} className="divide-y divide-hairline overflow-hidden p-0">
          {part.map(({ s, mark, join, before, counted, paused, noClass }) => (
            <div key={s.id} className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-3 transition-colors hover:bg-white/[0.02]", paused && "opacity-60")}>
              <span className="relative min-w-36 flex-1">
                {namesOpen ? (
                  // The whole of the words is the button; Undo stays its own, above it.
                  <button
                    type="button"
                    onClick={() => setPeek(s.id)}
                    aria-haspopup="dialog"
                    className="block w-full truncate text-left text-base font-semibold text-ink before:absolute before:-inset-y-2 before:inset-x-0 before:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                  >
                    {displayName(s.username)}
                  </button>
                ) : (
                  <span className="block truncate text-base font-semibold text-ink">{displayName(s.username)}</span>
                )}
                {/* In the row itself, so nothing moves under the finger. */}
                {cleared && !mark && cleared.studentId === s.id && cleared.date === date && (
                  <span role="status" className="block text-sm text-ink-2">
                    {cleared.label} taken off.{" "}
                    <button type="button" onClick={cleared.undo} aria-label={`Undo: ${displayName(s.username)} ${cleared.label.toLowerCase()}`} className="relative -mx-3 -my-3 px-3 py-3 font-semibold text-ink underline underline-offset-4">
                      Undo
                    </button>
                  </span>
                )}
                <span className={cn("block text-sm tabular-nums text-ink-3", cleared && !mark && cleared.studentId === s.id && cleared.date === date && "hidden")}>
                  {paused
                    ? `Paused${access.reasons[s.id] ? `, ${reasonLabel(access.reasons[s.id])}` : ""}. Not counted.`
                    : join
                      ? `Joined ${clock(join.joinedAt)}`
                      : noClass && !mark
                        ? "No class this day"
                        : Number.isFinite(classStart(s)) && nowMs < classStart(s)
                          ? `Class at ${clock(classStart(s))}`
                          : "Didn't tap Join"}
                  {!paused && (mark && !counted ? ", added to the portal after this class, so this mark is not counted" : before ? ", added to the portal after this class" : !mark && !noClass ? ", not marked yet" : "")}
                </span>
              </span>
              {/* On a phone the three marks take their own full-width line, so the name is never squeezed. */}
              <div className="flex gap-1.5 max-sm:w-full">
                {STATUS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => tapMark(s, mark, opt)}
                    aria-pressed={mark?.status === opt.value}
                    aria-label={`${opt.label}: ${displayName(s.username)}`}
                    className={cn(
                      "h-11 min-w-[4.5rem] rounded-full border px-3.5 text-sm font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand max-sm:flex-1",
                      mark?.status === opt.value ? opt.tone : "border-border-strong bg-surface text-ink-2 hover:bg-surface-2",
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </Card>
        ))}
        </div>
        <p className="mt-3 text-sm text-ink-3">Days with no mark are left out of the monthly percentage (late counts as half).</p>
      </>
    );
  }

  function MonthlySheet({
    students,
    month,
    onSaved,
  }: {
    students: typeof db.students;
    month: string;
    onSaved: () => void;
  }) {
    return (
      <Card className="divide-y divide-hairline p-0">
        {students.map((s) => {
          // Pre-filled from the daily register when it was kept, still editable.
          const value = attendancePercent(db, s.id, month);
          const fromRegister = !db.attendanceMonths.some((a) => a.studentId === s.id && a.month === month);
          return (
            <div key={s.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
              <span className="min-w-0 flex-1 truncate text-base font-semibold text-ink">{displayName(s.username)}</span>
              {pausedIds.has(s.id) && (
                <span className="text-sm text-ink-3">paused{access.reasons[s.id] ? `, ${reasonLabel(access.reasons[s.id])}` : ""}</span>
              )}
              {fromRegister && value != null && (
                <span className="text-sm text-ink-3">from the register</span>
              )}
              <input
                key={`${s.id}-${month}`}
                type="number"
                min={0}
                max={100}
                defaultValue={value ?? ""}
                onBlur={(e) => {
                  const v = e.target.value.trim();
                  // Only a real change becomes a typed figure; tabbing past leaves it live.
                  if (v === "" || Number(v) === value) return;
                  store.setMonthlyAttendance(s.id, month, Math.max(0, Math.min(100, Math.round(Number(v)))));
                  onSaved();
                }}
                placeholder="%"
                aria-label={`${displayName(s.username)} attendance percent`}
                className="h-11 w-24 rounded-field border border-field bg-surface px-3 text-center text-base font-semibold tabular-nums text-ink transition-colors hover:border-ink-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              />
              <span className="text-sm text-ink-3">%</span>
            </div>
          );
        })}
      </Card>
    );
  }
}
