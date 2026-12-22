"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { Submission, Test } from "@/types";
import { useDatabase } from "@/lib/data/store";
import { archivedCohortIds, isArchivedTest, isAwaitingMarking, testById } from "@/lib/data/selectors";
import { displayName, isTestAccount } from "@/lib/display-name";
import { usePausedIds } from "@/lib/paused";
import { useNow } from "@/hooks/useNow";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button, Modal } from "@/components/ui";
import { buttonClasses } from "@/components/ui/Button";
import { useToast } from "@/components/toast";
import { cn } from "@/lib/cn";
import { PASS, partsOf, pct, type Hand, type PartList, type Stage } from "@/lib/mark-data";
import { patchHand, useMarks } from "@/lib/mark-store";
import { SET, againAt, dayName, fixState, type Fix } from "@/lib/fix-loop";
import { answerFix, useFixBoard } from "@/lib/fix-board";
import { AnswerToCheck } from "@/components/admin/AnswerToCheck";
import { kidOf, testKeys, type Kid } from "@/lib/class-brief";
import { Face, Faces, KidView, tone } from "@/components/admin/brief/parts";
import { sameSubject } from "@/lib/performance";
import { isPending, owedFor, toReply } from "@/lib/homework";
import { formatWhen } from "@/lib/time";
import { SetHomework } from "@/components/admin/SetHomework";

const STAGES: Array<{ id: Stage; name: string }> = [
  { id: "fix", name: "Needs a fix" },
  { id: "task", name: "Working on it" },
  { id: "retry", name: "Try again" },
  { id: "done", name: "Got it" },
];
const DAY = 86_400_000;
type Row = Kid & { subject: string; topic: string; stage: Stage; got: number; of: number; key: string; /** The questions given after a result (lib/fix-loop.ts). */ loop?: Fix };

/**
 * Where the assistant starts: papers to check, homework to reply to, the last
 * test question by question, and every student on the way from a weak topic to
 * getting it. Hamza may open it too.
 */
export default function TodoPage() {
  const db = useDatabase();
  const { toast } = useToast();
  const tick = Math.floor(useNow() / 300_000) * 300_000;
  const paused = usePausedIds();
  const [open, setOpen] = useState<Row | null>(null);
  const [map, setMap] = useState(false);
  const [setting, setSetting] = useState(false);
  const [everyone, setEveryone] = useState(false);
  const [mark, setMark] = useState("");
  const [saving, setSaving] = useState("");
  const [asking, setAsking] = useState<string | null>(null);

  const base = useMemo(() => {
    const off = archivedCohortIds(db);
    const students = db.students.filter((s) => !off.has(s.cohortId) && !isTestAccount(s) && !paused.has(s.id));
    const ids = new Set(students.map((s) => s.id));
    const tests = db.tests.filter((t) => t.status !== "draft" && !isArchivedTest(db, t, off) && +new Date(t.closesAt) > tick - 120 * DAY).sort((a, b) => b.closesAt.localeCompare(a.closesAt));
    const papers = db.submissions.filter((s) => ids.has(s.studentId) && isAwaitingMarking(db, s, off)).sort((a, b) => (a.submittedAt ?? "").localeCompare(b.submittedAt ?? ""));
    return { students, tests, papers };
  }, [db, paused, tick]);
  const { parts, hands, ready, failed } = useMarks(testKeys(base.tests), base.students.map((s) => s.id));

  const off = archivedCohortIds(db);
  const { fixes, questions } = useFixBoard();
  const waiting = base.papers.filter((p) => !hands[p.studentId]?.sent[p.id]);
  const held = base.papers.length - waiting.length;

  // One card for each student and subject: the topic being fixed, or the weakest one with enough marks behind it.
  const rows: Row[] = useMemo(() => {
    if (!ready) return [];
    const subjects = [...new Set(base.tests.map((t) => t.subject))].filter((s, i, all) => all.findIndex((x) => sameSubject(x, s)) === i);
    return base.students.flatMap((s) => {
      const hand = hands[s.id];
      let fixed = false;
      return subjects.flatMap((subject) => {
        const kid = kidOf(db, s, { subject, nowMs: tick, hand, lists: parts });
        // The questions a student is given after a result say where they are; a task the assistant set by hand comes first.
        const loop = loopFor(fixes[s.id], subject, tick), byHand = hand?.fix && hand.fix.stage !== "done" && kid.topics.some((x) => x.name === hand.fix!.topic);
        if (loop && !(byHand && !loop.goes.length)) return [{ ...kid, subject, topic: loop.topic, stage: stageOf(loop, tick), got: loop.of - loop.lost, of: loop.of, key: `${s.id}${subject}`, loop }];
        const t = hand?.fix && kid.topics.find((x) => x.name === hand.fix!.topic);
        if (hand?.fix && t && !fixed) {
          fixed = true;
          return [{ ...kid, subject, topic: t.name, stage: hand.fix.stage, got: t.got, of: t.of, key: `${s.id}${subject}` }];
        }
        return kid.weak && pct(kid.weak) < 70 ? [{ ...kid, subject, topic: kid.weak.name, stage: "fix" as Stage, got: kid.weak.got, of: kid.weak.of, key: `${s.id}${subject}` }] : [];
      });
    });
  }, [ready, base, hands, parts, db, tick, fixes]);

  const mapped = ready ? base.tests.find((t) => sheetsOf(t, db.submissions, hands, parts)) : undefined;
  const table = mapped ? sheetsOf(mapped, db.submissions, hands, parts)! : null;
  const faceOf = (id: string): Kid => {
    const s = base.students.find((x) => x.id === id);
    return { ...EMPTY, id, name: s ? displayName(s.username) || s.username : "Student", photo: s?.photoUrl };
  };
  const facesOf = (ids: string[]) => [...new Set(ids)].map(faceOf);
  const line = "flex min-h-14 items-center gap-3 rounded-tile px-3 py-2 transition-colors hover:bg-white/[0.035]";
  // One line for each test and each homework, the longest waiting first.
  const papersBy = [...new Set(waiting.map((p) => p.testId))].flatMap((id) => {
    const test = testById(db, id);
    return test ? [{ test, list: waiting.filter((p) => p.testId === id) }] : [];
  });
  const homework = db.assignments
    .filter((a) => !(a.cohortId && off.has(a.cohortId)) && isPending(db, a, tick))
    .map((a) => {
      const handed = db.assignmentSubmissions.filter((x) => x.assignmentId === a.id && base.students.some((s) => s.id === x.studentId)).length, owed = owedFor(db, a, off).filter((s) => !paused.has(s.id)).length;
      return { a, replies: toReply(db, a.id).length, owed, all: handed + owed };
    })
    .sort((x, y) => Number(y.replies > 0) - Number(x.replies > 0) || x.a.dueAt.localeCompare(y.a.dueAt));
  // Only the students whose next step is the assistant's; the rest are busy with theirs.
  const needs = rows.filter((k) => nextStep(k, tick)).sort((a, b) => Number(toCheck(b, tick)) - Number(toCheck(a, tick)) || pct(a) - pct(b));

  /** Moves a student on, always with the topic it is about. */
  function move(r: Row, stage: Stage, more: { task?: string; retry?: number } = {}) {
    const was = r.hand?.fix?.topic === r.topic ? r.hand.fix : undefined;
    patchHand(r.id, { fix: { topic: r.topic, stage, task: more.task ?? was?.task ?? "", ...(more.retry === undefined ? {} : { retry: more.retry }), at: "" } });
    setOpen(null);
    setMark("");
  }

  /** A written answer checked, or a topic sorted out in class. */
  async function answer(r: Row, label: string, what: { go: number; ok: boolean } | { closed: true }) {
    setSaving(label);
    try {
      const f = await answerFix(r.id, r.loop!.test, what), now = fixState(f, tick);
      toast(now === "done" ? `${r.name} has got it.` : now === "help" ? `${r.name} needs help with this in class.` : `${r.name} gets a new question in 3 days.`, "success");
      setOpen(null);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't save. Try again.", "error");
    } finally {
      setSaving("");
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8">
      <PageHeader title="To do" actions={<><Button variant={waiting[0] ? "secondary" : "primary"} onClick={() => setSetting(true)}>Set homework</Button>{waiting[0] && <Link href={`/admin/grading/${waiting[0].id}`} className={buttonClasses()}>Check next paper</Link>}</>} />
      {failed && <p role="status" className="mb-4 text-sm font-semibold text-warning">The question marks can&apos;t be reached right now. The rest works as usual.</p>}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section aria-label="Papers to check" className="surface rounded-card p-5">
          <h2 className="text-lg font-bold text-ink">Papers to check</h2>
          {!papersBy.length && <p className="mt-1 text-base text-ink-2">All checked.</p>}
          <ul className="-mx-3 mt-2">
            {papersBy.map(({ test, list }) => (
              <li key={test.id}>
                <Link href={`/admin/grading/${list[0].id}`} className={line}>
                  <span className="min-w-0 flex-1"><span className="block truncate text-base font-semibold text-ink">{test.title}</span><span className="block text-sm tabular-nums text-ink-2">{list.length === 1 ? "1 paper" : `${list.length} papers`}{waited(list[0].submittedAt, tick)}</span></span>
                  <Faces ks={facesOf(list.map((p) => p.studentId))} />
                </Link>
              </li>
            ))}
          </ul>
          {held > 0 && <p className="mt-2 text-sm text-ink-3">{held} with Hamza</p>}
        </section>
        <section aria-label="Homework" className="surface rounded-card p-5">
          <h2 className="text-lg font-bold text-ink">Homework</h2>
          {!homework.length && <p className="mt-1 text-base text-ink-2">Nothing waiting.</p>}
          <ul className="-mx-3 mt-2">
            {homework.map(({ a, replies, owed, all }) => (
              <li key={a.id}>
                <Link href={`/admin/assignments?open=${a.id}`} className={line}>
                  <span className="min-w-0 flex-1"><span className="block truncate text-base font-semibold text-ink">{a.title}</span><span className="block text-sm tabular-nums text-ink-2">{all - owed} of {all} handed in, {+new Date(a.dueAt) > tick ? "due" : "closed"} {formatWhen(a.dueAt)}</span></span>
                  {replies > 0 && <span className="shrink-0 text-sm font-semibold tabular-nums text-brand">{replies} to reply</span>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="mb-3 mt-9 flex flex-wrap items-center justify-between gap-x-5">
        <h2 className="text-xl font-bold tracking-[-0.015em] text-ink">Students who need you</h2>
        <span className="flex gap-5 text-sm font-semibold text-ink-3">
          {table && <button type="button" onClick={() => setMap(true)} className="min-h-11 hover:text-ink">Last test by question</button>}
          {rows.length > 0 && <button type="button" aria-expanded={everyone} onClick={() => setEveryone(!everyone)} className="min-h-11 hover:text-ink">{everyone ? "Show fewer" : "Show everyone"}</button>}
        </span>
      </div>
      {!ready && !failed ? (
        <p role="status" className="text-sm text-ink-3">Getting the marks…</p>
      ) : !everyone ? (
        needs.length ? (
          <ul className="surface rounded-card p-2">
            {needs.slice(0, 6).map((k) => (
              <li key={k.key}>
                <button type="button" onClick={() => setOpen(k)} className="flex min-h-14 w-full items-center gap-3 rounded-tile px-3 py-2 text-left transition-colors hover:bg-white/[0.035]">
                  <Face k={k} size={28} />
                  <span className="min-w-0 flex-1"><span className="block text-base font-semibold leading-tight text-ink">{k.name}</span><span className="block truncate text-sm text-ink-3">{k.topic}</span></span>
                  <span className={cn("shrink-0 text-sm", toCheck(k, tick) ? "font-semibold text-brand" : "text-ink-2")}>{nextStep(k, tick)}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="text-base text-ink-2">Nobody right now.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {STAGES.map((s) => {
            const ks = rows.filter((k) => k.stage === s.id).sort((a, b) => Number(toCheck(b, tick)) - Number(toCheck(a, tick)) || pct(a) - pct(b));
            return (
              <section key={s.id} aria-label={s.name} className="rounded-card bg-white/[0.025] p-3">
                <h3 className={cn("mb-2 flex items-center gap-2 px-1.5 py-1 text-sm font-semibold", s.id === "done" ? "text-success" : "text-ink-2")}>{s.name}<span className="ml-auto tabular-nums text-ink-3">{ks.length}</span></h3>
                <ul className="max-h-[34rem] space-y-2 overflow-y-auto">
                  {ks.map((k) => {
                    const again = k.hand?.fix?.topic === k.topic ? k.hand.fix.retry : undefined;
                    const go = k.loop?.kind === "mcq" ? k.loop.goes.at(-1) : undefined;
                    const p = go ? (go.right! / SET) * 100 : again === undefined || k.loop ? pct(k) : again * 10;
                    return (
                      <li key={k.key}>
                        <button type="button" onClick={() => setOpen(k)} className="surface block w-full rounded-tile p-3 text-left transition-colors hover:bg-surface-2">
                          <span className="flex items-center gap-2.5"><Face k={k} size={28} /><span className="min-w-0"><span className="block text-base font-semibold leading-tight text-ink">{k.name}</span><span className="block text-balance text-sm leading-snug text-ink-3">{k.topic}</span></span></span>
                          <span className="relative mt-3 block h-1.5 rounded-full bg-white/[0.1]"><span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${p}%`, background: tone(p) }} /><span title="Pass line, 70%" className="absolute -inset-y-1 left-[70%] w-0.5 bg-ink-3" /></span>
                          <span className="mt-1.5 flex justify-between text-sm tabular-nums text-ink-3"><span>{go ? `${GO[k.loop!.goes.length - 1]}, ${go.right} of ${SET}` : again === undefined || k.loop ? `${k.got} of ${k.of} marks` : `Retry, ${again} of 10`}</span><span className="font-semibold text-ink">{p}%</span></span>
                          {k.stage !== "done" && <span className={cn("mt-1 block truncate text-sm", toCheck(k, tick) ? "font-semibold text-brand" : "text-ink-2")}>{k.loop ? loopLine(k.loop, tick) : k.stage === "fix" ? "No task yet" : k.stage === "task" ? k.hand?.fix?.task || "Task set" : "Task done, retry not marked"}</span>}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      <Modal
        open={!!open}
        onClose={() => { setOpen(null); setMark(""); setAsking(null); }}
        title={open ? `${open.name}, ${open.topic}` : ""}
        size="lg"
        footer={open && (
          <div className="flex w-full flex-wrap items-center justify-end gap-2">
            {asking === null ? (
              <Button variant="secondary" onClick={() => setAsking(open.hand?.ask?.text ?? "")}>Ask Hamza</Button>
            ) : (
              <span className="flex min-w-0 flex-1 gap-2">
                <input autoFocus aria-label="Question for Hamza" placeholder="What should Hamza decide?" maxLength={200} value={asking} onChange={(e) => setAsking(e.target.value)} className="h-11 min-w-0 flex-1 rounded-field border border-field bg-surface px-3 text-base text-ink focus-visible:outline-2 focus-visible:outline-brand" />
                <Button variant="secondary" disabled={!asking.trim()} onClick={() => { patchHand(open.id, { ask: asking }); toast("Hamza will see it on Today.", "success"); setAsking(null); setOpen(null); }}>Send</Button>
              </span>
            )}
            {open.loop && fixState(open.loop, tick) === "check" && ([["Not yet", false], ["Got it", true]] as const).map(([t, ok]) => (
              <Button key={t} variant={ok ? "primary" : "secondary"} loading={saving === t} disabled={!!saving} onClick={() => void answer(open, t, { go: open.loop!.goes.length - 1, ok })}>{t}</Button>
            ))}
            {open.loop && fixState(open.loop, tick) === "help" && <Button loading={!!saving} onClick={() => void answer(open, "Sorted in class", { closed: true })}>Sorted in class</Button>}
            {!open.loop && open.stage === "fix" && [`Read the notes on ${open.topic}`, `Do 10 marks of questions on ${open.topic}`].map((t, i) => (
              <Button key={t} variant={i ? "primary" : "secondary"} title={t} onClick={() => { move(open, "task", { task: t }); toast(`Task noted. Tell ${open.name} in class or in the next comment.`, "success"); }}>{i ? "10 marks of questions" : "Read the notes"}</Button>
            ))}
            {!open.loop && open.stage === "task" && <Button onClick={() => { move(open, "retry"); toast(`${open.name} is ready for a 10 mark retry.`, "success"); }}>Task is done</Button>}
            {!open.loop && open.stage === "retry" && (
              <span className="flex items-center gap-2 text-sm text-ink-2">
                <label className="flex items-center gap-2">Retry mark<input inputMode="numeric" value={mark} onChange={(e) => { const d = e.target.value.replace(/\D/g, ""); setMark(d === "" ? "" : String(Math.min(10, Number(d)))); }} className="h-11 w-14 rounded-field border border-field bg-surface text-center text-base font-semibold text-ink focus-visible:outline-2 focus-visible:outline-brand" />of 10</label>
                <Button disabled={mark === ""} onClick={() => { const n = Number(mark), ok = n >= PASS; move(open, ok ? "done" : "fix", { retry: n, task: "" }); toast(ok ? `${open.name} has got it.` : `${open.name} goes back to Needs a fix.`, ok ? "success" : "info"); }}>Save mark</Button>
              </span>
            )}
          </div>
        )}
      >
        {open?.loop && fixState(open.loop, tick) === "check" && <AnswerToCheck go={open.loop.goes.at(-1)!} question={questions[open.loop.goes.at(-1)!.ids[0]]} />}
        {open && <KidView k={open} />}
      </Modal>

      <SetHomework open={setting} onClose={() => setSetting(false)} />
      <Modal open={map && !!table} onClose={() => setMap(false)} title={mapped?.title ?? ""} size="lg">
        {table && <TestMap table={table} faceOf={faceOf} />}
      </Modal>
    </div>
  );
}

const GO = ["First go", "Second go", "Third go"];
/** The newest topic this student was given in a subject, while it still matters: a month, or until it is done and a month old. */
const loopFor = (list: Fix[] | undefined, subject: string, now: number) => list?.filter((f) => sameSubject(f.subject, subject) && now - +new Date(f.goes.at(-1)?.at ?? f.at) < 30 * DAY).sort((a, b) => b.at.localeCompare(a.at))[0];
function stageOf(f: Fix, now: number): Stage {
  const s = fixState(f, now);
  return s === "start" ? "fix" : s === "done" ? "done" : s === "help" || f.goes.length > 1 ? "retry" : "task";
}
const toCheck = (r: Row, now: number) => !!r.loop && fixState(r.loop, now) === "check";
function loopLine(f: Fix, now: number): string {
  const s = fixState(f, now);
  if (s === "start") return "Not started";
  if (s === "check") return "Answer to check";
  if (s === "help") return "Needs help in class";
  return s === "again" ? `${GO[f.goes.length]} is ready` : `${GO[f.goes.length]} on ${dayName(againAt(f))}`;
}
/** What the assistant does next for this student, or nothing when it is the student's turn. */
function nextStep(k: Row, now: number): string {
  if (k.loop) return toCheck(k, now) ? "Answer to check" : fixState(k.loop, now) === "help" ? "Needs help in class" : "";
  return k.stage === "fix" ? "Set a task" : k.stage === "retry" ? "Mark the retry" : "";
}
/** ", waiting 3 days", once it has been two. */
function waited(at: string | null | undefined, now: number): string {
  const d = at ? Math.floor((now - +new Date(at)) / DAY) : 0;
  return d >= 2 ? `, waiting ${d} days` : "";
}
const EMPTY: Kid = { id: "", name: "", tests: [], homework: [], classes: [], topics: [], speak: "" };

type Table = { cols: Array<{ label: string; of: number }>; rows: Array<{ id: string; marks: Array<number | undefined> }>; avg: number[]; low: number };
/** A test by question: each paper marked on the sheet, or null with fewer than two. */
function sheetsOf(test: Test, subs: Submission[], hands: Record<string, Hand | null>, lists: Record<string, PartList | null>): Table | null {
  const all = test.questions.flatMap((q) => {
    const list = q.type === "mcq" ? null : partsOf(q, lists);
    return list ? list.parts.map((p) => ({ q: q.id, id: p.id, label: p.label, of: p.marks })) : [];
  });
  // A question nobody chose ("answer one of") has no column.
  const taken = subs.filter((s) => s.testId === test.id).map((s) => hands[s.studentId]?.papers[s.id]);
  const qs = all.filter((c) => taken.some((p) => p?.[c.q]?.marks[c.id] !== undefined));
  const rows = subs.filter((s) => s.testId === test.id && s.status !== "in_progress").flatMap((s) => {
    const papers = hands[s.studentId]?.papers[s.id];
    const marks = qs.map((c) => papers?.[c.q]?.marks[c.id]);
    return marks.some((m) => m !== undefined) ? [{ id: s.studentId, marks }] : [];
  });
  if (rows.length < 2) return null;
  const avg = qs.map((c, i) => {
    const got = rows.flatMap((r) => (r.marks[i] === undefined ? [] : [r.marks[i]!]));
    return got.length ? Math.round((got.reduce((a, b) => a + b, 0) / (c.of * got.length)) * 100) : 100;
  });
  return { cols: qs, rows, avg, low: avg.indexOf(Math.min(...avg)) };
}

const shade = (f: number) => `color-mix(in srgb, var(--color-ink) ${Math.round(8 + f ** 1.6 * 76)}%, var(--color-surface))`;
function TestMap({ table: t, faceOf }: { table: Table; faceOf: (id: string) => Kid }) {
  const col = (i: number) => (i === t.low ? "bg-white/[0.07]" : "");
  return (
    <div className="overflow-x-auto">
      <div className="grid min-w-max text-center text-sm" style={{ gridTemplateColumns: `7.5rem repeat(${t.cols.length}, minmax(3.5rem, 1fr))` }}>
        <span />
        {t.cols.map((c, i) => <span key={c.label} className={cn("rounded-t-tile pb-2 pt-3 font-semibold", col(i), i === t.low ? "text-ink" : "text-ink-3")}>{c.label}<span className="block text-xs font-normal text-ink-3">of {c.of}</span></span>)}
        {t.rows.map((r) => {
          const k = faceOf(r.id);
          return [
            <span key={r.id} className="flex items-center gap-2 py-0.5 text-left text-ink-2"><Face k={k} size={26} /><span className="truncate">{k.name}</span></span>,
            ...r.marks.map((m, i) => {
              const f = m === undefined ? 0 : m / t.cols[i].of;
              return <span key={`${r.id}${i}`} className={cn("px-1 py-0.5", col(i))}><span className="grid h-8 place-items-center rounded-md font-semibold tabular-nums" style={m === undefined ? undefined : { background: shade(f), color: f > 0.6 ? "var(--color-paper)" : "var(--color-ink)" }}>{m ?? ""}</span></span>;
            }),
          ];
        })}
        <span className="py-2.5 text-left text-ink-3">Class</span>
        {t.avg.map((a, i) => <span key={i} className={cn("rounded-b-tile py-2.5 font-bold tabular-nums", col(i), i === t.low ? "text-error" : "text-ink-2")}>{a}%</span>)}
      </div>
    </div>
  );
}
