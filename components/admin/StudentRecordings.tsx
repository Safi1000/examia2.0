"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import type { Student } from "@/types";
import { useToast } from "@/components/toast";
import { Button, Modal, chipClass, filterField, segmentGroup, segmentItem } from "@/components/ui";
import { BulkBar, RowCheck } from "@/components/admin/BulkBar";
import { RowMenu } from "@/components/admin/RowMenu";
import { cn } from "@/lib/cn";
import { displayName } from "@/lib/display-name";
import { joinedMs } from "@/lib/data/selectors";
import { addDays, pkDate } from "@/lib/timetable";
import { CATCH_UP_CHOICES, REACH_CHOICES, catchUpLabel, liveOn, pkWhen, pkWhenLong, recOff, type GroupAccess } from "@/lib/recording-access";
import { useTeacherAccess, type ActBody, type RecordingRow, type StudentState, type TeacherResult } from "@/lib/recordings";

/** Joined this recently: a "New" tag and first in their list, as they usually need past recordings. */
const NEW_DAYS = 14;
/** Presses of "carry on opening" before giving up (each opens a dozen or so). */
const MAX_ROUNDS = 80;

/** "12 Dec" from a Pakistan date. */
const shortDay = (ymd: string) => new Date(`${ymd}T12:00:00+05:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Karachi" });

/**
 * Live classes and recordings, student by student (the Student access page).
 *   - Online and In person are two separate lists. A new online student is
 *     only ever in Online.
 *   - Each student has a Live and a Recordings switch. In person also has two
 *     big switches that set all of them at once; a student's own switch wins.
 *   - Tick one or more students and give them recordings: the last few days or
 *     everything, for as long as Hamza picks, for them only.
 * Searching looks through both lists, and ticks stay while Hamza searches.
 */
export function StudentRecordings({
  students,
  inPerson,
  states,
  group,
  nowMs,
  ready,
  act,
  recordings,
  recordingsReady,
}: {
  students: Student[];
  inPerson: Set<string>;
  states: Record<string, StudentState>;
  group: GroupAccess;
  nowMs: number;
  ready: boolean;
  act: (action: string, body?: ActBody, total?: number) => Promise<TeacherResult>;
  /** The recordings of one student's own levels and subjects, newest first. */
  recordings: (s: Student) => RecordingRow[];
  recordingsReady: boolean;
}) {
  const { toast } = useToast();
  const [tab, setTab] = useState<"online" | "inperson">("online");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const busyRef = useRef(false);
  const [progress, setProgress] = useState<string | null>(null);
  /** Ticked students. Kept while searching, so several can be found one after another. */
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [give, setGive] = useState<Student[] | null>(null);
  const [days, setDays] = useState<number>(3);
  const [hours, setHours] = useState<number>(48);

  const name = (s: Student) => displayName(s.username);
  const isNew = (s: Student) => nowMs - joinedMs(s) < NEW_DAYS * 86_400_000;
  const words = q.trim().toLowerCase();
  const physical = students.filter((s) => inPerson.has(s.id));
  const shown = students
    .filter((s) => (words ? name(s).toLowerCase().includes(words) || s.username.toLowerCase().includes(words) : inPerson.has(s.id) === (tab === "inperson")))
    // New joiners first, as they usually need something, then by name.
    .toSorted((a, b) => Number(isNew(b)) - Number(isNew(a)) || name(a).localeCompare(name(b)));
  const picked = students.filter((s) => ticked.has(s.id));
  const tick = (s: Student, on: boolean) =>
    setTicked((now) => {
      const next = new Set(now);
      if (on) next.add(s.id);
      else next.delete(s.id);
      return next;
    });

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

  // ---- Giving recordings ---------------------------------------------------------
  // What the chosen days hold for each chosen student: their own levels and subjects only.
  const since = days ? addDays(pkDate(nowMs), -days) : "";
  const plan = (give ?? []).map((s) => ({ s, rows: recordings(s).filter((r) => r.date >= since) }));
  const can = plan.filter((p) => p.rows.length);
  const cannot = plan.filter((p) => !p.rows.length);
  const wasOff = can.filter((p) => recOff(states[p.s.id], inPerson.has(p.s.id), group));
  const covered = [...new Set(can.flatMap((p) => p.rows.map((r) => r.date)))].sort();

  function start() {
    const list = can.map((p) => p.s);
    const totals = new Map(can.map((p) => [p.s.id, p.rows.length]));
    setGive(null);
    if (!list.length) return;
    void once("give", async () => {
      const problems: { name: string; why: string }[] = [];
      let refused = 0;
      let endsAt = 0;
      for (const [i, s] of list.entries()) {
        const at = list.length > 1 ? `${name(s)}, ${i + 1} of ${list.length} students` : name(s);
        setProgress(`Opening recordings for ${at}. Keep this page open.`);
        let r = await act("student-open", { studentId: s.id, hours, days }, totals.get(s.id));
        for (let n = 0; n < MAX_ROUNDS && !r.error; n++) {
          const run = r.students?.[s.id]?.run;
          if (!run?.waiting) break;
          setProgress(`Opening recordings for ${at}: ${run.total - run.waiting - run.failed} of ${run.total} done. Keep this page open.`);
          r = await act("student-continue", { studentId: s.id });
        }
        if (r.error) {
          problems.push({ name: name(s), why: r.error.replace(/\.$/, "") });
          continue;
        }
        const run = r.students?.[s.id]?.run;
        if (run) {
          endsAt = run.endsAt;
          refused += run.failed;
        }
      }
      const done = list.length - problems.length;
      setQ(""); // back to the list, where each student's line now says what they have
      // Whoever didn't work stays ticked, ready to try again.
      setTicked(new Set(list.filter((s) => problems.some((p) => p.name === name(s))).map((s) => s.id)));
      const who = done === 1 && list.length === 1 ? name(list[0]) : `${done} ${done === 1 ? "student" : "students"}`;
      const what = days ? `recordings from the ${reachLabel(days).toLowerCase()}` : "every past recording";
      const ok = done ? `${who} can watch ${what} until ${pkWhen(endsAt)}.` : "";
      const bad = problems.length ? `Didn't work for ${problems.map((p) => `${p.name} (${p.why})`).join(", ")}.` : "";
      const google = refused ? `Google refused ${refused}; use "Try again" behind the three dots.` : "";
      toast([ok, bad, google].filter(Boolean).join(" "), bad || google ? "error" : "success");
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

  const inPersonCount = physical.length;
  const colHead = "w-[52px] text-center text-xs text-ink-3";

  return (
    <div className="max-w-2xl">
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div className={segmentGroup} role="group" aria-label="Which students">
          {([["online", "Online", students.length - inPersonCount], ["inperson", "In person", inPersonCount]] as const).map(([id, label, n]) => (
            <button
              key={id}
              type="button"
              aria-pressed={!words && tab === id}
              onClick={() => {
                setTab(id);
                setQ("");
              }}
              className={segmentItem(!words && tab === id)}
            >
              {label} <span className="ml-1.5 tabular-nums text-ink-3">{n}</span>
            </button>
          ))}
        </div>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Find any student"
          aria-label="Find a student"
          className={cn(filterField, "min-w-0 flex-1 basis-52 text-base")}
        />
      </div>

      {!words && tab === "inperson" && (
        <section aria-label="All in person students" className="mb-8">
          <div className="flex items-center justify-between gap-4 py-2">
            <span>
              <span className="block text-base font-semibold text-ink">Live classes for all of them</span>
              <span className="mt-0.5 block text-sm text-ink-3">
                {group.live ? "On. They get Join like everyone else." : "Off. They see the timetable, no Join."}
                {inPersonCount > 0 && liveCount !== (group.live ? inPersonCount : 0) && <span className="block tabular-nums">{liveCount} of {inPersonCount} can join right now.</span>}
              </span>
            </span>
            <Switch on={group.live} label="Live classes for every in person student" disabled={!!busy || !ready} onChange={(v) => pressAll("live", v)} />
          </div>
          <div className="flex items-center justify-between gap-4 py-2">
            <span>
              <span className="block text-base font-semibold text-ink">Recordings for all of them</span>
              <span className="mt-0.5 block text-sm text-ink-3">
                {group.rec ? "On. Their own classes, 2 days each." : "Off. They see no recordings."}
                {inPersonCount > 0 && recCount !== (group.rec ? inPersonCount : 0) && <span className="block tabular-nums">{recCount} of {inPersonCount} have recordings right now.</span>}
              </span>
            </span>
            <Switch on={group.rec} label="Recordings for every in person student" disabled={!!busy || !ready} onChange={(v) => pressAll("rec", v)} />
          </div>
          {!inPersonCount && (
            <p className="mt-2 text-sm text-ink-3">
              No student is marked in person yet.{" "}
              <Link href="/admin/roster" className="inline-flex min-h-11 items-center font-semibold text-ink underline decoration-ink-3/60 underline-offset-4">
                Mark them on the Roster
              </Link>
            </p>
          )}
        </section>
      )}

      {progress && !ticked.size && <p className="mb-3 text-sm text-ink-2" role="status">{progress}</p>}
      {shown.length ? (
        <section aria-label={words ? "Students found" : tab === "online" ? "Online students" : "In person students"}>
          <div className="flex items-center gap-1 pr-11">
            <span className="flex-1 text-sm text-ink-3">{ticked.size ? "" : "Tick students to give them recordings"}</span>
            <span aria-hidden className={colHead}>Live</span>
            <span aria-hidden className={cn(colHead, "w-[76px]")}>Recordings</span>
          </div>
          <ul>
            {shown.map((s) => {
              const st = states[s.id];
              const here = inPerson.has(s.id);
              const live = liveOn(st, here, group);
              const on = !recOff(st, here, group);
              const run = st?.run && st.run.endsAt > nowMs ? st.run : null;
              const tag = [words ? (here ? "In person" : "Online") : "", isNew(s) ? "New" : ""].filter(Boolean).join(", ");
              return (
                <li key={s.id} className="flex items-center gap-1 py-0.5">
                  <div className="flex min-h-11 min-w-0 flex-1 items-center gap-3.5">
                    <RowCheck checked={ticked.has(s.id)} onChange={(v) => tick(s, v)} label={`Choose ${name(s)}`} />
                    {/* The name ticks the box too (the box itself is what the keyboard and screen readers use). */}
                    <span className="min-w-0 flex-1 cursor-pointer" onClick={() => tick(s, !ticked.has(s.id))}>
                      <span className="flex flex-wrap items-baseline gap-x-2">
                        <span className="min-w-0 max-w-full truncate text-base font-semibold text-ink">{name(s)}</span>
                        {tag && <span className="text-sm text-ink-3">{tag}</span>}
                      </span>
                      {on && run && (
                        <span className="block text-sm text-ink-3">
                          {run.from ? `Recordings from ${shortDay(run.from)} on` : "Every past recording"}, until {pkWhen(run.endsAt)}
                          {run.waiting ? `, ${run.waiting} still opening` : ""}
                          {run.failed ? `, ${run.failed} failed` : ""}
                        </span>
                      )}
                    </span>
                  </div>
                  <Switch on={live} label={`Live classes for ${name(s)}`} disabled={!!busy || !ready} onChange={(v) => toggleLive(s, v)} />
                  <span className="flex w-[76px] justify-center">
                    <Switch on={on} label={`Recordings for ${name(s)}`} disabled={!!busy || !ready} onChange={(v) => toggle(s, v)} />
                  </span>
                  <RowMenu
                    label={`More for ${name(s)}`}
                    items={[
                      { label: "Give recordings", disabled: !!busy || !ready || !recordingsReady, onSelect: () => setGive([s]) },
                      ...(on && run && run.failed > 0 ? [{ label: "Try again", disabled: !!busy, onSelect: () => retry(s) }] : []),
                      ...(on && run ? [{ label: "Close past recordings", disabled: !!busy, onSelect: () => stop(s) }] : []),
                    ]}
                  />
                </li>
              );
            })}
          </ul>
        </section>
      ) : (
        <p className="text-sm text-ink-3">{words ? "No current student with that name." : tab === "online" ? "No online students yet." : ""}</p>
      )}

      <BulkBar
        count={picked.length}
        onClear={() => setTicked(new Set())}
        busy={busy}
        status={busy === "give" ? progress : picked.length <= 3 ? picked.map(name).join(", ") : null}
        actions={[{ id: "give", label: "Give recordings", primary: true, disabled: !ready || !recordingsReady, run: () => setGive(picked) }]}
      />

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
        title={give ? `Give recordings to ${give.length <= 2 ? give.map(name).join(" and ") : `${give.length} students`}` : ""}
        footer={
          <>
            <Button variant="secondary" onClick={() => setGive(null)}>Cancel</Button>
            <Button disabled={!can.length} onClick={start}>Open for {catchUpLabel(hours)}</Button>
          </>
        }
      >
        <div className="space-y-5 text-sm text-ink-2">
          <div>
            <p className="mb-2 font-semibold text-ink">Which classes</p>
            <ReachPicker days={days} onChange={setDays} />
          </div>
          <div>
            <p className="mb-2 font-semibold text-ink">They can watch for</p>
            <DurationPicker hours={hours} onChange={setHours} />
          </div>
          {can.length > 0 && (
            <p>
              Classes from {shortDay(covered[0])}{covered.length > 1 ? ` to ${shortDay(covered[covered.length - 1])}` : ""}, their own subjects only. Closes by itself on{" "}
              <span className="font-semibold text-ink">{pkWhenLong(nowMs + hours * 3_600_000)}</span>. Nobody else gets anything.
            </p>
          )}
          {cannot.length > 0 && <p>No recordings from those days for {cannot.length > 4 ? `${cannot.length} of them` : cannot.map((p) => name(p.s)).join(", ")}.</p>}
          {wasOff.length > 0 && <p>Recordings are off for {wasOff.length > 4 ? `${wasOff.length} of them` : wasOff.map((p) => name(p.s)).join(", ")}. This switches them on.</p>}
        </div>
      </Modal>
    </div>
  );
}

const reachLabel = (days: number) => REACH_CHOICES.find((c) => c.days === days)?.label ?? `Last ${days} days`;

/** Which classes: the last 2 days, 3 days, week, or everything. */
export function ReachPicker({ days, onChange }: { days: number; onChange: (d: number) => void }) {
  return (
    <div role="radiogroup" aria-label="Which classes" className="flex flex-wrap gap-2">
      {REACH_CHOICES.map((c) => (
        <button key={c.days} type="button" role="radio" aria-checked={days === c.days} onClick={() => onChange(c.days)} className={chipClass(days === c.days)}>
          {c.label}
        </button>
      ))}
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
