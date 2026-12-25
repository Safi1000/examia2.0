"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { TopicalQuestion, Seg } from "@/lib/topical";
import { cn } from "@/lib/cn";
import type { Reason } from "@/lib/mcq-practice";
import { reasonsById } from "@/lib/mcq-reasons";
import { canFallBack, paperImgSrc } from "@/lib/paper-files";
import { recordAnswers, unrecord, useNight, useProgress } from "./progress";
import { NightToggle } from "./Bits";

/** A quiet drop-down that fits a phone. */
const SELECT =
  "h-11 min-w-0 flex-1 appearance-none rounded-full border border-hairline-strong bg-card pl-4 pr-4 text-sm font-semibold text-foreground transition-colors duration-150 hover:border-white/25 focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-gold sm:flex-none sm:pr-6";


/** Cambridge pages have wide white margins: crop them so the question fills the width (easier to read on a phone). */
const MARGIN = 0.075;
const ZOOM = 1 / (1 - 2 * MARGIN);

/** One cut-out piece of a page. */
export function Crop({ seg, night, alt }: { seg: Seg; night: boolean; alt: string }) {
  const h = seg.b - seg.t;
  const [ready, setReady] = useState(false);
  // A failed image would leave a grey skeleton forever: say so, and let them load it again.
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  if (failed)
    return (
      <div className="flex w-full flex-col items-center justify-center gap-2 border border-hairline-strong bg-card px-4 py-6 text-center" style={{ minHeight: 140 }}>
        <p className="text-sm text-muted-foreground">This question didn&apos;t load.</p>
        <button
          type="button"
          onClick={() => {
            setFailed(false);
            setReady(false);
            setTries((t) => t + 1);
          }}
          className="inline-flex min-h-11 items-center rounded-full border border-hairline-strong px-5 text-sm font-semibold text-foreground transition-colors duration-150 hover:border-white/25 hover:bg-white/[0.04] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
        >
          Try again
        </button>
      </div>
    );
  return (
    <div
      className={cn("relative w-full overflow-hidden transition-colors duration-500", !ready ? "skeleton" : night ? "bg-[#1b1d20]" : "bg-white")}
      style={{ aspectRatio: `1 / ${h * seg.r * ZOOM}` }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={paperImgSrc(seg.img, tries)}
        alt={alt}
        loading="lazy"
        decoding="async"
        width={1100}
        height={Math.round(1100 * seg.r)}
        onLoad={() => setReady(true)}
        onError={() => (canFallBack(seg.img, tries) ? setTries(1) : setFailed(true))}
        ref={(el) => {
          if (el?.complete && el.naturalWidth && !ready) setReady(true);
        }}
        className={cn("absolute max-w-none transition-opacity duration-500", ready ? "opacity-100" : "opacity-0", night && "invert hue-rotate-180")}
        style={{ top: `${(-seg.t / h) * 100}%`, width: `${ZOOM * 100}%`, left: `${-MARGIN * ZOOM * 100}%` }}
      />
    </div>
  );
}

function McqCard({ q, night, reason, onAnswer }: { q: TopicalQuestion; night: boolean; reason?: Reason; onAnswer: () => void }) {
  // The first pick is the one recorded. After a wrong one the other letters
  // stay live until the right one is found.
  const [pick, setPick] = useState<string | null>(null);
  const [extra, setExtra] = useState<string[]>([]);
  const solved = !!pick && (pick === q.a || (!!q.a && extra.includes(q.a)));
  const answer = (L: string) => {
    onAnswer();
    if (!pick) {
      setPick(L);
      recordAnswers([{ id: q.id, right: L === q.a }]);
      return;
    }
    if (solved || L === pick || extra.includes(L)) return;
    setExtra([...extra, L]);
  };
  return (
    <>
      <div className="overflow-hidden rounded-field">
        <Crop seg={q.segs[0]} night={night} alt={`Question ${q.n} from ${q.c}`} />
      </div>
      <div role="group" aria-label="Your answer" className="mt-3 grid grid-cols-4 gap-2">
        {["A", "B", "C", "D"].map((L) => {
          const right = L === q.a;
          const missed = !right && (L === pick || extra.includes(L));
          const live = !pick || (!solved && !missed);
          return (
            <button
              key={L}
              type="button"
              disabled={!live}
              onClick={() => answer(L)}
              aria-label={`Answer ${L}${pick ? (right && solved ? ", correct" : missed ? ", wrong" : "") : ""}`}
              className={cn(
                "flex h-12 items-center justify-center rounded-field border text-lg font-bold transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold",
                live && "border-hairline-strong text-foreground hover:border-white/25 hover:bg-white/[0.04]",
                solved && right && "border-success bg-success-soft text-success",
                missed && "border-error/60 text-error line-through decoration-2",
                solved && !right && !missed && "border-hairline text-faint",
              )}
            >
              {L}
            </button>
          );
        })}
      </div>
      <p aria-live="polite" className="mt-2 min-h-6 text-sm">
        {pick &&
          (pick === q.a ? (
            <span className="text-success">Right.</span>
          ) : solved ? (
            <span className="text-success">That&apos;s it, {q.a}. Saved to your mistakes for another go later.</span>
          ) : (
            <span className="text-foreground">{extra.length ? "Not that one either. Keep going." : "Not quite. Try another one."}</span>
          ))}
      </p>
      <div aria-live="polite">
        {pick && reason && (
          <div className="mt-2 max-w-[60ch] space-y-3 text-base leading-relaxed text-body">
            {solved && <p>{reason.why}</p>}
            {[pick, ...extra].map((l) =>
              l !== q.a && reason.not[l] ? (
                <p key={l} className="text-muted-foreground">
                  <strong className="font-semibold text-foreground">Why not {l}:</strong> {reason.not[l]}
                </p>
              ) : null,
            )}
            {solved && (
              <p className="text-foreground">
                <strong className="font-semibold">Remember:</strong> {reason.rule}
              </p>
            )}
          </div>
        )}
      </div>
    </>
  );
}

function WrittenCard({ q, night, done, onDone }: { q: TopicalQuestion; night: boolean; done: boolean; onDone: () => void }) {
  return (
    <>
      <div className="overflow-hidden rounded-field">
        {q.segs.map((seg, i) => (
          <Crop key={i} seg={seg} night={night} alt={`Question ${q.n} from ${q.c}, part ${i + 1}`} />
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-semibold">
        <Link prefetch={false} href={`${q.href}?doc=ms${q.ms ? `&page=${q.ms}` : ""}`} className="inline-flex min-h-11 items-center text-foreground underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:decoration-foreground">
          Mark scheme
        </Link>
        <Link prefetch={false} href={q.href} className="inline-flex min-h-11 items-center text-muted-foreground hover:text-foreground">
          Whole paper
        </Link>
        <button type="button" onClick={onDone} aria-pressed={done} className={cn("ml-auto inline-flex min-h-11 items-center rounded-full px-3", done ? "text-success" : "text-muted-foreground hover:text-foreground")}>
          {done ? "Done ✓" : "Mark as done"}
        </button>
      </div>
    </>
  );
}

const SERIES: Record<string, string> = { m: "Feb/March", s: "May/June", w: "Oct/Nov" };

/**
 * Every past paper question on one topic. Multiple choice can be answered
 * right here, with the reason where one is written (`reasons`: this topic's
 * file); written questions link to their mark scheme. Filters: paper, year,
 * and hiding what's already done.
 */
export function TopicalList({ questions, hasMcq, hasWritten, reasons }: { questions: TopicalQuestion[]; hasMcq: boolean; hasWritten: boolean; reasons?: string }) {
  const { seen } = useProgress();
  const [night] = useNight();
  const [kind, setKind] = useState<"all" | "mcq" | "written">("all");
  const [year, setYear] = useState<number | null>(null);
  const [limit, setLimit] = useState(12);
  const [why, setWhy] = useState<Map<string, Reason> | null>(null);
  const asked = useRef(false);
  // One small file, fetched on the first answer and never with the page. No internet: the next answer asks again.
  const needWhy = () => {
    if (!reasons || asked.current) return;
    asked.current = true;
    fetch(reasons)
      .then((r) => (r.ok ? r.json() : null))
      .then((f) => setWhy(reasonsById(f)))
      .catch(() => {
        asked.current = false;
      });
  };

  useEffect(() => {
    const k = new URLSearchParams(window.location.search).get("paper");
    /* eslint-disable react-hooks/set-state-in-effect */
    if (k === "mcq" || k === "written") setKind(k);
    // Back from a paper: the questions they had opened up and the year they picked are still there.
    try {
      const v = JSON.parse(sessionStorage.getItem(`ht-pp-topic-${window.location.pathname}`) ?? "null");
      if (v && typeof v.limit === "number" && v.limit > 12) setLimit(Math.min(v.limit, 600));
      if (v && typeof v.year === "number" && questions.some((q) => q.y === v.year)) setYear(v.year);
    } catch {}
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [questions]);

  const remember = (next: { limit?: number; year?: number | null }) => {
    try {
      sessionStorage.setItem(`ht-pp-topic-${window.location.pathname}`, JSON.stringify({ limit, year, ...next }));
    } catch {}
  };

  const years = useMemo(() => [...new Set(questions.map((q) => q.y))].sort((a, b) => b - a), [questions]);
  const shown = questions.filter((q) => (kind === "all" || q.kind === kind) && (!year || q.y === year));

  return (
    <div>
      <div className="sticky top-[84px] z-30 -mx-5 flex items-center gap-2 border-b border-hairline bg-band-a px-5 py-3 sm:top-[96px]">
        {hasMcq && hasWritten && (
          <>
            <label className="sr-only" htmlFor="t-kind">Question type</label>
            <select id="t-kind" value={kind} onChange={(e) => setKind(e.target.value as "all" | "mcq" | "written")} className={SELECT}>
              <option value="all">All questions</option>
              <option value="mcq">Multiple choice</option>
              <option value="written">Written</option>
            </select>
          </>
        )}
        <label className="sr-only" htmlFor="t-year">Year</label>
        <select id="t-year" value={year ?? ""} onChange={(e) => {
            const y = Number(e.target.value) || null;
            setYear(y);
            remember({ year: y });
          }} className={SELECT}>
          <option value="">All years</option>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
        <span className="ml-auto shrink-0">
          <NightToggle />
        </span>
      </div>

      {shown.length === 0 ? (
        <p className="pc-surface mt-8 rounded-tile p-5 text-base text-muted-foreground">No questions for that mix. Try another year.</p>
      ) : (
        <ol className="mt-6 space-y-6">
          {shown.slice(0, limit).map((q) => (
            <li key={q.id} className="pc-surface rounded-card p-4 sm:p-5">
              <p className="mb-3 flex flex-wrap items-center justify-between gap-x-3 text-sm">
                <Link prefetch={false} href={q.href} className="inline-flex min-h-11 items-center font-semibold tabular-nums text-foreground transition-colors duration-150 hover:text-muted-foreground">
                  {q.c} · Question {q.n}
                </Link>
                <span className="tabular-nums text-faint">
                  {q.kind === "mcq" ? "Multiple choice" : `Paper ${q.num}`} · {SERIES[q.s]} {q.y}
                  {seen[q.id] ? <span className="ml-2 text-success">✓</span> : null}
                </span>
              </p>
              {q.kind === "mcq" ? <McqCard q={q} night={night} reason={why?.get(q.id)} onAnswer={needWhy} /> : <WrittenCard q={q} night={night} done={!!seen[q.id]} onDone={() => (seen[q.id] ? unrecord(q.id) : recordAnswers([{ id: q.id, right: true }]))} />}
            </li>
          ))}
        </ol>
      )}
      {shown.length > limit && (
        <div className="mt-8 flex justify-center">
          <button type="button" onClick={() => {
            setLimit(limit + 12);
            remember({ limit: limit + 12 });
          }} className="inline-flex min-h-12 items-center rounded-full border border-hairline-strong px-6 text-base font-semibold text-foreground transition-[background-color,border-color,transform] duration-150 hover:border-white/25 hover:bg-white/[0.04] active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
            Show more questions
          </button>
        </div>
      )}
    </div>
  );
}
