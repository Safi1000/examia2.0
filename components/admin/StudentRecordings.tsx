"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { Student } from "@/types";
import { useToast } from "@/components/toast";
import { Button, Modal, chipClass, filterField } from "@/components/ui";
import { RowMenu } from "@/components/admin/RowMenu";
import { cn } from "@/lib/cn";
import { displayName } from "@/lib/display-name";
import { joinedMs } from "@/lib/data/selectors";
import { CATCH_UP_CHOICES, catchUpLabel, liveOn, pkWhen, pkWhenLong, recOff, type GroupAccess } from "@/lib/recording-access";
import { useTeacherAccess, type ActBody, type StudentState, type TeacherResult } from "@/lib/recordings";

/** Joined this recently: shown here with a "New" tag, as they usually need past recordings. */
const NEW_DAYS = 14;
/** Presses of "carry on opening" before giving up (each opens a dozen or so). */
const MAX_ROUNDS = 80;

/**
 * Live classes and recordings, student by student (the Student access page):
 *   - "All of them": two big switches for every in-person (physical) student
 *     at once. Live classes start off: they see the timetable, no Join.
 *   - "One by one": a Live and a Recordings switch per student, which win
 *     over the big ones. Behind the three dots: every past recording of their
 *     levels, for them only, for as long as Hamza picks.
 * Listed by default: in-person students, new joiners and anyone already
 * changed. Any other current student is one search away.
 */
export function StudentRecordings({
  students,
  inPerson,
  states,
  group,
  nowMs,
  ready,
  act,
}: {
  students: Student[];
  inPerson: Set<string>;
  states: Record<string, StudentState>;
  group: GroupAccess;
  nowMs: number;
  ready: boolean;
  act: (action: string, body?: ActBody, total?: number) => Promise<TeacherResult>;
}) {
  const { toast } = useToast();
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const busyRef = useRef(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [give, setGive] = useState<Student | null>(null);
  const [hours, setHours] = useState<number>(168);

  const isNew = (s: Student) => nowMs - joinedMs(s) < NEW_DAYS * 86_400_000;
  const shown = useMemo(() => {
    const words = q.trim().toLowerCase();
    const list = words
      ? students.filter((s) => displayName(s.username).toLowerCase().includes(words) || s.username.toLowerCase().includes(words))
      : students.filter((s) => inPerson.has(s.id) || isNew(s) || states[s.id]?.off || states[s.id]?.run || states[s.id]?.live === false);
    // In person first, then new joiners, then by name.
    const rank = (s: Student) => (inPerson.has(s.id) ? 0 : isNew(s) ? 1 : 2);
    return list.toSorted((a, b) => rank(a) - rank(b) || displayName(a.username).localeCompare(displayName(b.username))).slice(0, 40);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [students, inPerson, states, q, nowMs]);

  async function once(id: string, job: () => Promise<void>) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(id);
    try {
      await job();
    } finally {
      busyRef.current = false;
      setBusy(null);
      setProgress(null);
    }
  }

  const name = (s: Student) => displayName(s.username);

  function toggle(s: Student, on: boolean) {
    void once(s.id, async () => {
      const r = await act("student-set", { studentId: s.id, on });
      if (r.error) toast(r.error, "error");
      else toast(on ? `Recordings are on for ${name(s)}.` : `Recordings are off for ${name(s)}. They won't see any in the portal.`, "success");
    });
  }

  function toggleLive(s: Student, on: boolean) {
    void once(s.id, async () => {
      const r = await act("student-live", { studentId: s.id, on });
      if (r.error) toast(r.error, "error");
      else toast(on ? `${name(s)} can join live classes.` : `Live classes are off for ${name(s)}. They see the timetable, with no Join.`, "success");
    });
  }

  // In-person students whose own switch differs from what the big switch is about to set: it resets them, so ask first.
  const physical = students.filter((s) => inPerson.has(s.id));
  const liveCount = physical.filter((s) => liveOn(states[s.id], true, group)).length;
  const recCount = physical.filter((s) => !recOff(states[s.id], true, group)).length;
  const [askAll, setAskAll] = useState<{ kind: "live" | "rec"; on: boolean; change: number } | null>(null);
  function pressAll(kind: "live" | "rec", on: boolean) {
    const own = physical.filter((s) => (kind === "live" ? typeof states[s.id]?.live === "boolean" : states[s.id]?.off || states[s.id]?.recOn)).length;
    if (own) setAskAll({ kind, on, change: own });
    else setAll(kind, on);
  }

  function setAll(kind: "live" | "rec", on: boolean) {
    setAskAll(null);
    void once(`all-${kind}`, async () => {
      const r = await act("group-set", { kind, on, inPerson: [...inPerson] });
      const what = kind === "live" ? "Live classes" : "Recordings";
      if (r.error) toast(r.error, "error");
      else toast(`${what} are ${on ? "on" : "off"} for every in person student.`, "success");
    });
  }

  function start() {
    const s = give;
    setGive(null);
    if (!s) return;
    void once(s.id, async () => {
      let r = await act("student-open", { studentId: s.id, hours }, 30);
      for (let i = 0; i < MAX_ROUNDS && !r.error; i++) {
        const run = r.students?.[s.id]?.run;
        if (!run?.waiting) break;
        setProgress(`Opening ${name(s)}'s recordings in Google Drive: ${run.total - run.waiting - run.failed} of ${run.total} done. Keep this page open.`);
        r = await act("student-continue", { studentId: s.id });
      }
      if (r.error) return toast(r.error, "error");
      const run = r.students?.[s.id]?.run;
      if (!run) return;
      toast(
        run.failed
          ? `${name(s)} can watch past recordings until ${pkWhen(run.endsAt)}. Google refused ${run.failed}; press "Try again" on their row.`
          : `${name(s)} can watch all ${run.total} past recordings until ${pkWhen(run.endsAt)}.`,
        run.failed ? "error" : "success",
      );
    });
  }

  function retry(s: Student) {
    void once(s.id, async () => {
      let r = await act("student-retry", { studentId: s.id });
      for (let i = 0; i < MAX_ROUNDS && !r.error && r.students?.[s.id]?.run?.waiting; i++) r = await act("student-continue", { studentId: s.id });
      if (r.error) toast(r.error, "error");
    });
  }

  function stop(s: Student) {
    void once(s.id, async () => {
      let r = await act("student-close", { studentId: s.id });
      for (let i = 0; i < MAX_ROUNDS && !r.error && r.closing && r.closing > 0; i++) r = await act("sweep");
      if (r.error) toast(r.error, "error");
      else toast(`Past recordings closed for ${name(s)}.`, "success");
    });
  }

  const inPersonCount = students.filter((s) => inPerson.has(s.id)).length;
  const colHead = "w-[52px] text-center text-xs text-ink-3";

  return (
    <div className="grid gap-x-16 gap-y-12 lg:grid-cols-2">
      <section aria-labelledby="acc-all">
        <h2 id="acc-all" className="label-quiet mb-2 text-ink-3">
          All in person students{inPersonCount ? ` (${inPersonCount})` : ""}
        </h2>
        <div className="flex items-center justify-between gap-4 py-3">
          <span>
            <span className="block text-lg font-semibold text-ink">Live classes</span>
            <span className="mt-0.5 block text-sm text-ink-3">
              {group.live ? "On. They get Join like everyone else." : "Off. They see the timetable, no Join."}
              {inPersonCount > 0 && liveCount !== (group.live ? inPersonCount : 0) && <span className="block tabular-nums">{liveCount} of {inPersonCount} can join right now.</span>}
            </span>
          </span>
          <Switch on={group.live} label="Live classes for every in person student" disabled={!!busy || !ready} onChange={(v) => pressAll("live", v)} />
        </div>
        <div className="flex items-center justify-between gap-4 py-3">
          <span>
            <span className="block text-lg font-semibold text-ink">Recordings</span>
            <span className="mt-0.5 block text-sm text-ink-3">
              {group.rec ? "On. Their own classes, 2 days each." : "Off. They see no recordings."}
              {inPersonCount > 0 && recCount !== (group.rec ? inPersonCount : 0) && <span className="block tabular-nums">{recCount} of {inPersonCount} have recordings right now.</span>}
            </span>
          </span>
          <Switch on={group.rec} label="Recordings for every in person student" disabled={!!busy || !ready} onChange={(v) => pressAll("rec", v)} />
        </div>
        <p className="mt-3 max-w-[44ch] text-sm text-ink-3">
          {inPersonCount
            ? "A big switch sets all of them at once. After that, a student's own switch wins."
            : "No student is marked in person yet. Mark them on the Roster and they appear here, with live classes off."}
        </p>
        {!inPersonCount && (
          <Link href="/admin/roster" className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-ink underline decoration-ink-3/60 underline-offset-4">
            Open the Roster
          </Link>
        )}
      </section>

      <section aria-labelledby="acc-one">
        <h2 id="acc-one" className="label-quiet mb-2 text-ink-3">
          One by one
        </h2>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Find any student"
          aria-label="Find a student"
          className={cn(filterField, "mb-3 w-full text-base")}
        />
        {progress && <p className="mb-2 text-sm text-ink-2" role="status">{progress}</p>}
        {shown.length ? (
          <>
            <div className="flex items-center justify-end gap-1 pr-11" aria-hidden>
              <span className={colHead}>Live</span>
              <span className={cn(colHead, "w-[76px]")}>Recordings</span>
            </div>
            <ul>
              {shown.map((s) => {
                const st = states[s.id];
                const physical = inPerson.has(s.id);
                const live = liveOn(st, physical, group);
                const on = !recOff(st, physical, group);
                const run = st?.run && st.run.endsAt > nowMs ? st.run : null;
                return (
                  <li key={s.id} className="flex items-center gap-1 py-0.5">
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-baseline gap-x-2">
                        <span className="min-w-0 max-w-full truncate text-base font-semibold text-ink">{name(s)}</span>
                        {!physical && isNew(s) && <span className="text-sm text-ink-3">New</span>}
                        {!physical && !isNew(s) && <span className="text-sm text-ink-3">Online</span>}
                      </span>
                      {on && run && (
                        <span className="block text-sm text-ink-3">
                          Past recordings until {pkWhen(run.endsAt)}
                          {run.waiting ? `, ${run.waiting} still opening` : ""}
                          {run.failed ? `, ${run.failed} failed` : ""}
                        </span>
                      )}
                    </span>
                    <Switch on={live} label={`Live classes for ${name(s)}`} disabled={!!busy || !ready} onChange={(v) => toggleLive(s, v)} />
                    <span className="flex w-[76px] justify-center">
                      <Switch on={on} label={`Recordings for ${name(s)}`} disabled={!!busy || !ready} onChange={(v) => toggle(s, v)} />
                    </span>
                    <RowMenu
                      label={`More for ${name(s)}`}
                      items={[
                        ...(on && run
                          ? [
                              ...(run.failed > 0 ? [{ label: "Try again", disabled: !!busy, onSelect: () => retry(s) }] : []),
                              { label: "Close past recordings", disabled: !!busy, onSelect: () => stop(s) },
                            ]
                          : [{ label: "Give past recordings", disabled: !!busy || !ready || !on, onSelect: () => setGive(s) }]),
                      ]}
                    />
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <p className="text-sm text-ink-3">{q.trim() ? "No current student with that name." : "No in person or new students right now. Search to find anyone."}</p>
        )}
      </section>

      <Modal
        open={!!askAll}
        onClose={() => setAskAll(null)}
        title={askAll ? `Switch ${askAll.kind === "live" ? "live classes" : "recordings"} ${askAll.on ? "on" : "off"} for all ${inPersonCount}?` : ""}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAskAll(null)}>Cancel</Button>
            <Button onClick={() => askAll && setAll(askAll.kind, askAll.on)}>Switch {askAll?.on ? "on" : "off"} for all</Button>
          </>
        }
      >
        <p className="text-sm text-ink-2">
          {askAll?.change === 1 ? "1 student has their own setting. It" : `${askAll?.change ?? 0} students have their own setting. They`} will follow this too. You can change any one student again afterwards.
        </p>
      </Modal>

      <Modal
        open={!!give}
        onClose={() => setGive(null)}
        title={give ? `Give ${name(give)} past recordings?` : ""}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setGive(null)}>Cancel</Button>
            <Button onClick={start}>Open for {catchUpLabel(hours)}</Button>
          </>
        }
      >
        <div className="space-y-4 text-sm text-ink-2">
          <div>
            <p className="mb-2 font-semibold text-ink">For how long</p>
            <DurationPicker hours={hours} onChange={setHours} />
          </div>
          <p>
            Only {give ? name(give) : "this student"} sees every past recording of their level and subjects, until{" "}
            <span className="font-semibold text-ink">{pkWhenLong(nowMs + hours * 3_600_000)}</span> (Pakistan time). Then it closes by itself.
          </p>
          <p>Opening them in Google Drive can take a minute. Keep this page open until it says done.</p>
        </div>
      </Modal>
    </div>
  );
}

/**
 * The same two switches for one student, small enough for the student's quick
 * look: Live classes and Recordings. Loads its own state, so it works anywhere.
 */
export function AccessSwitches({ student, inPerson }: { student: Student; inPerson: boolean }) {
  const { toast } = useToast();
  const { state, act } = useTeacherAccess();
  const [busy, setBusy] = useState(false);
  const st = state?.students[student.id];
  const group = state?.group ?? { live: false, rec: true };
  const live = liveOn(st, inPerson, group);
  const rec = !recOff(st, inPerson, group);
  const who = displayName(student.username);
  const set = async (action: "student-live" | "student-set", on: boolean, done: string) => {
    if (busy) return;
    setBusy(true);
    const r = await act(action, { studentId: student.id, on });
    setBusy(false);
    toast(r.error ?? done, r.error ? "error" : "success");
  };
  const line = "flex items-center justify-between gap-3";
  return (
    <div>
      <div className={line}>
        <span className="text-sm text-ink-2">Live classes</span>
        <Switch on={live} label={`Live classes for ${who}`} disabled={busy || !state?.ready} onChange={(v) => void set("student-live", v, v ? `${who} can join live classes.` : `Live classes are off for ${who}. They see the timetable, with no Join.`)} />
      </div>
      <div className={line}>
        <span className="text-sm text-ink-2">Recordings</span>
        <Switch on={rec} label={`Recordings for ${who}`} disabled={busy || !state?.ready} onChange={(v) => void set("student-set", v, v ? `Recordings are on for ${who}.` : `Recordings are off for ${who}. They won't see any in the portal.`)} />
      </div>
    </div>
  );
}

/** 1 day, 2 days, 3 days, 1 week, 2 weeks. */
export function DurationPicker({ hours, onChange }: { hours: number; onChange: (h: number) => void }) {
  return (
    <div role="radiogroup" aria-label="For how long" className="flex flex-wrap gap-2">
      {CATCH_UP_CHOICES.map((c) => (
        <button key={c.hours} type="button" role="radio" aria-checked={hours === c.hours} onClick={() => onChange(c.hours)} className={chipClass(hours === c.hours)}>
          {c.label}
        </button>
      ))}
    </div>
  );
}

/** An on/off switch: gold when on. */
function Switch({ on, label, disabled, onChange }: { on: boolean; label: string; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={cn(
        "relative inline-flex h-11 w-[52px] shrink-0 items-center justify-center rounded-full disabled:opacity-50",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
      )}
    >
      <span className={cn("absolute h-7 w-12 rounded-full border transition-colors duration-200", on ? "border-brand bg-brand" : "border-border-strong bg-surface-2")} />
      <span
        className={cn(
          "absolute top-1/2 h-[22px] w-[22px] -translate-y-1/2 rounded-full shadow-sm transition-[left,background-color] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]",
          on ? "left-[27px] bg-on-brand" : "left-[5px] bg-ink-3",
        )}
      />
    </button>
  );
}
