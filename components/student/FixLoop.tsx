"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { FixQuestion } from "@/lib/fix-server";
import { FIXED, GAP, MOST, SET, againAt, dayName, fixState, passed, type Fix } from "@/lib/fix-loop";
import { loadGo, sendGo, showGo } from "@/lib/fix-store";
import { uploadImage } from "@/lib/cloudinary";
import { Crop } from "@/components/past-papers/TopicalList";
import { PaperText } from "@/components/PaperText";
import { FinishMoment, ProgressRing } from "@/components/student/PortalKit";
import { useBackToClose } from "@/components/student/useBackToClose";
import { useFocusTrap } from "@/components/student/useFocusTrap";
import { PortalAmbient } from "@/components/PortalAmbient";
import { Icon } from "@/components/ui";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

/**
 * The fix loop's screens (lib/fix-loop.ts): the card on a result, and the
 * sheet with the questions. Same sheet as Daily 5.
 */
const LETTERS = ["A", "B", "C", "D"];
const howMany = (f: Fix) => (f.kind === "mcq" ? `${SET} questions` : "1 question");

// ---- Picks so far, kept on this device so a call or a dead battery loses nothing ----
const keyOf = (f: Fix) => `ht-fix:${f.test}:${f.goes.length}`;
function savedPicks(f: Fix, qs: FixQuestion[]): string[] {
  try {
    const s = JSON.parse(localStorage.getItem(keyOf(f)) ?? "null") as { ids?: string[]; picks?: string[] } | null;
    if (s?.ids?.join() === qs.map((q) => q.id).join() && Array.isArray(s.picks)) return s.picks.filter((p) => LETTERS.includes(p)).slice(0, qs.length);
  } catch {}
  return [];
}
function keepPicks(f: Fix, qs: FixQuestion[], picks: string[] | null) {
  try {
    if (picks) localStorage.setItem(keyOf(f), JSON.stringify({ ids: qs.map((q) => q.id), picks }));
    else localStorage.removeItem(keyOf(f));
  } catch {}
}

export function FixSheet({ test, noteHref, onClose }: { test: string; noteHref?: string; onClose: () => void }) {
  const [got, setGot] = useState<{ fix: Fix; questions: FixQuestion[] } | null>(null);
  const [error, setError] = useState("");
  const [after, setAfter] = useState<Fix | null>(null);
  const box = useRef<HTMLDivElement>(null);
  // The page underneath changes only once this sheet is left, so the score is never pulled away.
  const close = useCallback(() => {
    if (after) showGo(after);
    onClose();
  }, [after, onClose]);
  useBackToClose(close);
  useFocusTrap(box);
  const load = useCallback(() => {
    setError("");
    loadGo(test).then(setGot, (e: Error) => setError(e.message));
  }, [test]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the questions are read once, when the sheet opens
  useEffect(load, [load]);
  useEffect(() => {
    const was = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => void (document.body.style.overflow = was);
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [close]);

  return (
    <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={got?.fix.topic ?? "Questions"} className="fixed inset-0 z-[70] flex flex-col bg-paper text-ink outline-none">
      <PortalAmbient />
      {after ? (
        <Shell onClose={close}><Finish fix={after} noteHref={noteHref} onDone={close} /></Shell>
      ) : got ? (
        got.fix.kind === "mcq" ? <Picks {...got} onClose={close} onSaved={setAfter} /> : <Written {...got} onClose={close} onSaved={setAfter} />
      ) : (
        <Shell onClose={close}>
          {error ? (
            <div role="alert" className="pt-16 text-center">
              <p className="text-base text-ink-2">{error}</p>
              <Button variant="secondary" className="mt-5" onClick={load}>Try again</Button>
            </div>
          ) : (
            <div role="status" aria-label="Getting your questions" className="skeleton mt-8 h-56 rounded-tile" />
          )}
        </Shell>
      )}
    </div>
  );
}

function Shell({ onClose, bar, count, children }: { onClose: () => void; bar?: React.ReactNode; count?: string; children: React.ReactNode }) {
  return (
    <>
      <header className="mx-auto flex w-full max-w-xl items-center gap-3 px-4 pb-3 pt-[max(1rem,env(safe-area-inset-top))]">
        <button type="button" onClick={onClose} aria-label="Close" className="flex h-11 w-11 items-center justify-center rounded-full text-ink-2 transition-colors duration-150 hover:bg-surface-2 hover:text-ink">
          <Icon.Close className="h-5 w-5" />
        </button>
        <div className="flex flex-1 gap-1.5" aria-hidden>{bar}</div>
        <span className="w-11 text-right text-sm tabular-nums text-ink-3">{count}</span>
      </header>
      <div className="flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto w-full max-w-xl px-4 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-2">{children}</div>
      </div>
    </>
  );
}

type Sheet = { fix: Fix; questions: FixQuestion[]; onClose: () => void; onSaved: (f: Fix) => void };

/** Five multiple choice questions. The first pick is the one that counts; after a miss they keep trying until it is right. */
function Picks({ fix, questions: qs, onClose, onSaved }: Sheet) {
  const [picks, setPicks] = useState(() => savedPicks(fix, qs));
  const [i, setI] = useState(() => Math.min(picks.length, qs.length - 1));
  const [tries, setTries] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const q = qs[i], pick = picks[i];
  const solved = !!pick && (pick === q.a || tries.includes(q.a!));
  const choose = (L: string) => {
    if (solved || L === pick || tries.includes(L)) return;
    if (pick) return setTries([...tries, L]);
    const next = [...picks, L];
    setPicks(next);
    keepPicks(fix, qs, next);
  };
  const go = async () => {
    if (i + 1 < qs.length) {
      setI(i + 1);
      setTries([]);
      return;
    }
    setSaving(true);
    setError("");
    try {
      const f = await sendGo(fix.test, fix.goes.length, { picks });
      keepPicks(fix, qs, null);
      onSaved(f);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save. Try again.");
      setSaving(false);
    }
  };
  const look = (L: string) => {
    const right = L === q.a, missed = !right && (L === pick || tries.includes(L)), live = !pick || (!solved && !missed);
    return {
      live,
      className: cn(
        "border transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
        live && "border-border-strong bg-surface text-ink hover:border-ink-3 active:scale-[0.99]",
        solved && right && "border-brand bg-brand-soft text-ink ring-1 ring-inset ring-brand",
        missed && "border-border text-ink-3 line-through decoration-2",
        solved && !right && !missed && "border-border text-ink-3",
      ),
    };
  };
  return (
    <Shell
      onClose={onClose}
      count={`${i + 1}/${qs.length}`}
      bar={qs.map((x, k) => (
        <span key={x.id} className={cn("h-1 flex-1 rounded-full transition-colors duration-200", !picks[k] ? (k === i ? "bg-white/35" : "bg-white/10") : picks[k] === x.a ? "bg-brand" : "bg-white/25")} />
      ))}
    >
      <div key={q.id} className="animate-fade-up">
        <p className="text-sm font-medium text-ink-3">{fix.topic}</p>
        {q.stem && q.options ? (
          <>
            <PaperText text={q.stem} className="mt-3 text-lg leading-relaxed text-ink" />
            <div role="group" aria-label="Your answer" className="mt-5 space-y-2.5">
              {LETTERS.map((L, k) => {
                const s = look(L);
                return (
                  <button key={L} type="button" disabled={!s.live} onClick={() => choose(L)} className={cn("flex min-h-14 w-full items-center gap-4 rounded-tile px-4 py-3 text-left", s.className)}>
                    <span className="w-4 shrink-0 text-base font-bold">{L}</span>
                    <PaperText text={q.options![k]} className="min-w-0 text-base leading-snug" />
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <>
            <BigCrop q={q} />
            <div role="group" aria-label="Your answer" className="mt-4 grid grid-cols-4 gap-2">
              {LETTERS.map((L) => {
                const s = look(L);
                return (
                  <button key={L} type="button" disabled={!s.live} onClick={() => choose(L)} aria-label={`Answer ${L}`} className={cn("flex h-14 items-center justify-center rounded-tile text-lg font-bold", s.className)}>
                    {L}
                  </button>
                );
              })}
            </div>
          </>
        )}
        <div aria-live="polite" className="mt-4 min-h-[3.5rem]">
          {pick && !solved && <p className="pt-3 text-base font-semibold text-ink">Not quite. Try another one.</p>}
          {solved && (
            <div className="flex items-center justify-between gap-3">
              <p className={cn("text-base font-semibold", pick === q.a ? "text-brand" : "text-ink")}>{pick === q.a ? "Right." : `It's ${q.a}.`}</p>
              <Button size="lg" onClick={() => void go()} loading={saving} className="shrink-0">
                {i + 1 < qs.length ? "Next" : error ? "Try again" : "See score"}
                <Icon.ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}
          {error && <p role="alert" className="mt-3 text-sm text-error">{error}</p>}
        </div>
        <p className="mt-2 text-sm text-ink-3">Cambridge {q.c}, question {q.n}</p>
      </div>
    </Shell>
  );
}

/** The printed question. On a phone its print is small, so a tap makes it twice as big and it slides sideways. */
function BigCrop({ q }: { q: FixQuestion }) {
  const [big, setBig] = useState(false);
  return (
    <div className="mt-3">
      <div className="overflow-x-auto rounded-tile ring-1 ring-hairline-strong">
        <button type="button" onClick={() => setBig(!big)} aria-label={big ? "Make the question smaller" : "Make the question bigger"} className={cn("block sm:pointer-events-none sm:w-full", big ? "w-[185%]" : "w-full")}>
          <Crop seg={q.seg!} night={false} alt={`Question ${q.n} from Cambridge ${q.c}`} />
        </button>
      </div>
      <p className="mt-2 text-sm text-ink-3 sm:hidden">{big ? "Slide to read. Tap to make it smaller." : "Tap the question to make it bigger."}</p>
    </div>
  );
}

/** One written question, answered on paper and photographed. */
function Written({ fix, questions: [q], onClose, onSaved }: Sheet) {
  const file = useRef<HTMLInputElement>(null);
  const [part, setPart] = useState<number | null>(null);
  // Photos that uploaded but didn't save: never uploaded twice.
  const [up, setUp] = useState<string[]>([]);
  const [error, setError] = useState("");
  async function save(photos: string[]) {
    setPart(1);
    setError("");
    try {
      onSaved(await sendGo(fix.test, fix.goes.length, { photos }));
    } catch (e) {
      setUp(photos);
      setError(e instanceof Error ? e.message : "Couldn't save. Try again.");
      setPart(null);
    }
  }
  async function add(files: File[]) {
    const pics = files.filter((f) => f.type.startsWith("image/")).slice(0, 6);
    if (!pics.length) return setError("Choose a photo of your answer.");
    setError("");
    setPart(0);
    const each = pics.map(() => 0);
    try {
      const urls = await Promise.all(pics.map((f, k) => uploadImage(f, (p) => ((each[k] = p), setPart(each.reduce((a, b) => a + b, 0) / each.length)))));
      await save(urls);
    } catch {
      setError("Your photo didn't upload. Check your internet and try again.");
      setPart(null);
    } finally {
      if (file.current) file.current.value = "";
    }
  }
  return (
    <Shell onClose={onClose}>
      <div className="animate-fade-up">
        <p className="text-sm font-medium text-ink-3">{fix.topic}</p>
        {q.story && <PaperText text={q.story} className="mt-3 text-base leading-relaxed text-ink-2" />}
        <PaperText text={q.text ?? ""} className="mt-4 text-lg font-semibold leading-relaxed text-ink" />
        <p className="mt-2 text-sm text-ink-3">{q.marks} marks. Cambridge {q.c}, question {q.label}</p>
        <p className="mt-8 text-base text-ink-2">Write it on paper, then take a photo.</p>
        <input ref={file} type="file" accept="image/*" multiple className="sr-only" aria-label="Photo of your answer" onChange={(e) => void add(Array.from(e.target.files ?? []))} />
        <Button size="lg" fullWidth className="mt-4" loading={part !== null} onClick={() => (up.length ? void save(up) : file.current?.click())}>
          {up.length ? "Try again" : <><Icon.Camera className="h-5 w-5" /> Take a photo</>}
        </Button>
        {part !== null && (
          <p role="status" className="mt-3 flex items-center gap-2.5 text-sm font-semibold text-ink-2">
            <ProgressRing done={part} total={1} size={20} stroke={2.5} /> {part >= 0.99 ? "Almost done…" : "Uploading"}
          </p>
        )}
        {error && <p role="alert" className="mt-3 text-sm text-error">{error}</p>}
      </div>
    </Shell>
  );
}

/** What just happened, and when the next go is. */
function Finish({ fix, noteHref, onDone }: { fix: Fix; noteHref?: string; onDone: () => void }) {
  const g = fix.goes[fix.goes.length - 1], n = fix.goes.length, state = fixState(fix, +new Date(g.at)), day = dayName(againAt(fix));
  const primary = { label: "Done", onClick: onDone }, notes = noteHref ? { label: "Read the notes", href: noteHref } : undefined;
  const facts = n > 1 && fix.kind === "mcq" ? [{ value: `${fix.goes[n - 2].right}/${SET}`, label: n === 2 ? "First go" : "Last time" }, { value: `${g.right}/${SET}`, label: "Today" }] : undefined;
  return (
    <div className="animate-fade-up pt-14">
      {fix.kind === "written" ? (
        <FinishMoment mark="tick" title="Handed in." line={`It shows on this result once it's checked.${n < MOST && fix.next.length ? ` A new question comes ${GAP} days after that.` : ""}`} primary={primary} secondary={notes} />
      ) : state === "done" ? (
        <FinishMoment mark="tick" title="Fixed." line={fix.topic} facts={facts} primary={primary} />
      ) : state === "help" ? (
        <FinishMoment title="Nearly there." line={`Ask me about ${fix.topic.toLowerCase()} in our next class.`} facts={facts} primary={primary} secondary={notes} />
      ) : (
        <FinishMoment
          title={n === 1 ? `${g.right} of ${SET} right` : "Nearly there."}
          line={n === 1 ? `Five new questions on ${day}. Get ${FIXED} right and this topic is done.` : `Read the notes, then have another go on ${day}.`}
          facts={facts}
          primary={primary}
          secondary={notes}
        />
      )}
    </div>
  );
}

/** Where the topic stands: the last go and the next one, never more than two so they sit side by side on a phone. */
function Steps({ fix, now }: { fix: Fix; now: number }) {
  const state = fixState(fix, now);
  const rows = fix.goes.map((g, i) => ({
    top: fix.kind === "mcq" ? `${g.right} of ${SET} right` : g.ok === undefined ? "Handed in" : g.ok ? "Got it" : "Not yet",
    sub: i ? (i === 1 ? "Second go" : "Third go") : "First go",
    done: fix.kind === "mcq" ? !i || passed(fix, g) : g.ok === true,
    now: false,
  }));
  const more = fix.kind === "mcq" ? "5 new ones" : "A new one";
  if (state === "start") rows.push({ top: "Today", sub: howMany(fix), done: false, now: true }, { top: `In ${GAP} days`, sub: more, done: false, now: false });
  if (state === "check") rows.push({ top: `${GAP} days after`, sub: more, done: false, now: false });
  if (state === "wait") rows.push({ top: dayName(againAt(fix)), sub: more, done: false, now: false });
  if (state === "again") rows.push({ top: "Today", sub: more, done: false, now: true });
  return (
    <ol className="mt-5 flex flex-wrap gap-x-8 gap-y-3">
      {rows.slice(-2).map((r) => (
        <li key={r.top + r.sub} className="flex items-center gap-3">
          <span aria-hidden className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full", r.done ? "bg-success-soft text-success" : r.now ? "bg-white/[0.1]" : "bg-white/[0.05]")}>
            {r.done ? <Icon.Check className="h-3.5 w-3.5" /> : <span className={cn("h-2 w-2 rounded-full", r.now ? "bg-ink" : "bg-ink-3")} />}
          </span>
          <span>
            <span className="block text-sm font-semibold tabular-nums text-ink">{r.top}</span>
            <span className="block text-sm text-ink-2">{r.sub}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

/** On a result: the one topic to fix, and the one gold button. */
export function FixCard({ fix, now, noteHref, onStart }: { fix: Fix; now: number; noteHref?: string; onStart: () => void }) {
  const state = fixState(fix, now), open = state === "start" || state === "again";
  return (
    <section aria-labelledby="fix-title" className="surface rounded-card p-5 sm:p-6">
      <p className={cn("text-sm font-semibold", state === "done" ? "text-success" : "text-ink-2")}>{state === "done" ? "Fixed" : state === "help" ? "Ask me about this in class" : "Fix this next"}</p>
      <h2 id="fix-title" className="mt-1 text-balance text-title font-bold tracking-[-0.025em] text-ink">{fix.topic}</h2>
      <p className="mt-1.5 text-base text-ink-2 tabular-nums">{fix.lost} of {fix.of} marks lost here</p>
      <Steps fix={fix} now={now} />
      {open && (
        <Button size="lg" fullWidth onClick={onStart} className="mt-6">
          Start, {state === "again" ? (fix.kind === "mcq" ? `${SET} new questions` : "1 new question") : howMany(fix)}
        </Button>
      )}
      {noteHref && state !== "done" && (
        <Link href={noteHref} className={cn("flex min-h-11 items-center justify-center text-sm font-semibold text-ink-2 hover:text-ink", open ? "mt-2" : "mt-5")}>
          Read the notes{state === "start" ? " first" : ""}
        </Link>
      )}
    </section>
  );
}
