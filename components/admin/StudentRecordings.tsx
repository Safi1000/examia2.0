"use client";

import { useMemo, useRef, useState } from "react";
import type { Student } from "@/types";
import { useToast } from "@/components/toast";
import { Button, Card, Modal, chipClass, filterField } from "@/components/ui";
import { panelTitle } from "@/components/admin/surface";
import { cn } from "@/lib/cn";
import { displayName } from "@/lib/display-name";
import { joinedMs } from "@/lib/data/selectors";
import { CATCH_UP_CHOICES, catchUpLabel, pkWhen, pkWhenLong } from "@/lib/recording-access";
import type { ActBody, StudentState, TeacherResult } from "@/lib/recordings";

/** Joined this recently: shown here with a "New" tag, as they usually need past recordings. */
const NEW_DAYS = 14;
/** Presses of "carry on opening" before giving up (each opens a dozen or so). */
const MAX_ROUNDS = 80;

/**
 * Recordings for one student at a time, on the Recordings page:
 *   - a switch: recordings on or off (in-person students, mostly);
 *   - "Give past recordings": every recording of their levels so far, for them
 *     only, for as long as Hamza picks (a new joiner, a student who was ill).
 * Shown by default: in-person students, new joiners and anyone already changed.
 * Any other current student is one search away.
 */
export function StudentRecordings({
  students,
  inPerson,
  states,
  nowMs,
  ready,
  act,
}: {
  students: Student[];
  inPerson: Set<string>;
  states: Record<string, StudentState>;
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
      : students.filter((s) => inPerson.has(s.id) || isNew(s) || states[s.id]?.off || states[s.id]?.run);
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

  return (
    <Card className="mt-4 p-5 sm:p-6">
      <h2 className={panelTitle}>Each student</h2>
      <p className="mt-1 max-w-[65ch] text-base text-ink-2">
        Switch recordings off for a student, or give one student every past recording for their level.
      </p>

      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Find any student"
        aria-label="Find a student"
        className={cn(filterField, "mt-4 w-full max-w-sm text-base")}
      />

      {progress && <p className="mt-3 text-sm text-ink-2" role="status">{progress}</p>}

      {shown.length ? (
        <ul className="mt-3 divide-y divide-hairline">
          {shown.map((s) => {
            const st = states[s.id];
            const on = !st?.off;
            const run = st?.run && st.run.endsAt > nowMs ? st.run : null;
            return (
              <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-base font-semibold text-ink">{name(s)}</span>
                    {inPerson.has(s.id) && <span className="text-sm text-ink-3">In person</span>}
                    {isNew(s) && <span className="text-sm font-semibold text-brand">New</span>}
                  </span>
                  <span className="mt-0.5 block text-sm text-ink-3">
                    {!on
                      ? "Recordings off"
                      : run
                        ? `Past recordings open until ${pkWhen(run.endsAt)}${run.waiting ? `, ${run.waiting} still opening` : ""}${run.failed ? `, ${run.failed} failed` : ""}`
                        : "Recordings from their own classes, 2 days each"}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  {on && run ? (
                    <>
                      {run.failed > 0 && (
                        <Button size="sm" variant="secondary" disabled={!!busy} loading={busy === s.id} onClick={() => retry(s)}>
                          Try again
                        </Button>
                      )}
                      <Button size="sm" variant="secondary" disabled={!!busy} loading={busy === s.id} onClick={() => stop(s)}>
                        Close past recordings
                      </Button>
                    </>
                  ) : on ? (
                    <Button size="sm" variant="secondary" disabled={!!busy || !ready} loading={busy === s.id} onClick={() => setGive(s)}>
                      Give past recordings
                    </Button>
                  ) : null}
                  <Switch on={on} label={`Recordings for ${name(s)}`} disabled={!!busy || !ready} onChange={(v) => toggle(s, v)} />
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-ink-3">{q.trim() ? "No current student with that name." : "No in-person or new students right now. Search to find anyone else."}</p>
      )}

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
    </Card>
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
