"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { track } from "@/lib/landing";
import { cn } from "@/lib/cn";
import { canFallBack, directPaperPdf, paperImgSrc } from "@/lib/paper-files";
import { MarkBar, MarkPanel, type MarkQuestion, type MarkedQuestion } from "./MarkPanel";
import { addRecent, markDone, recordAnswers, unmarkDone, useNight, useProgress } from "./progress";
import { PaperEnd } from "./PaperEnd";
import { PaperResult } from "./PaperResult";
import { QuestionHelp, hasHelp } from "./QuestionHelp";
import { QuestionStrip } from "./QuestionStrip";
import dynamic from "next/dynamic";
import { useInApp } from "@/lib/in-app";
import type { FairScale } from "@/lib/fair-mark";
import type { GuideQuestion } from "@/lib/paper-guide";
import type { NextPaper } from "@/lib/past-papers";

// Only loaded inside the phone app (see Pages below), so the public page carries none of it.
const PdfView = dynamic(() => import("@/components/PdfView").then((m) => m.PdfView), { ssr: false });
// Only on a tap, on a phone.
const McqRun = dynamic(() => import("./McqRun").then((m) => m.McqRun), { ssr: false, loading: () => <div className="-mx-4 h-dvh bg-band-c" /> });

export interface ViewDoc {
  id: "qp" | "ms" | "in";
  label: string;
  pdf: string;
  name: string;
  pages: number;
  /** Height ÷ width per page, when not all portrait A4 (mark schemes are often landscape). */
  ratios?: number[] | null;
  /** The side margins are empty, so a phone can leave them out and show bigger print. */
  crop?: boolean;
}
export interface ViewThresholds {
  max: number;
  grades: Array<[string, number]>;
  series: string;
}

type Tab = "qp" | "ms" | "in";
type Mode = "view" | "practice" | "mark" | "result";

const gold =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-gold px-5 text-sm font-semibold text-band-b transition-[background-color,transform] duration-150 hover:bg-gold-hover active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold disabled:opacity-40";
const ghost =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-hairline-strong px-5 text-sm font-semibold text-foreground transition-[background-color,border-color,transform] duration-150 hover:border-white/25 hover:bg-white/[0.04] active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";
const iconBtn =
  "h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-white/5 hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold disabled:opacity-30 disabled:hover:bg-transparent";

/** On a computer each tool carries its name under the icon, so nobody has to guess. Phones keep the icons. */
const named = "lg:h-12 lg:w-auto lg:min-w-12 lg:flex-col lg:gap-1 lg:rounded-xl lg:px-2.5";
const Name = ({ children }: { children: string }) => <span className="hidden whitespace-nowrap text-[11px] font-semibold leading-none lg:block">{children}</span>;

/** A phone's two tools, each with its name under it. */
const phoneTool =
  "inline-flex h-11 min-w-11 shrink-0 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[11px] font-semibold leading-none text-muted-foreground transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold aria-expanded:text-foreground sm:hidden";
const phoneRow = "flex min-h-12 w-full items-center gap-3 px-4 text-left text-base font-semibold text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-gold";

const ZOOMS = [0.75, 1, 1.25, 1.5, 2];
/** On a phone one button goes round these. */
const PHONE_ZOOMS = [1, 1.5, 2];
/** Kept for this visit, apart for upright and sideways pages: { p: 1, l: 1.5 }. */
const ZOOM_KEY = "ht-pp-zoom";

/**
 * The view they last picked (Paper, Insert or Side by side), kept for this visit so the next paper opens the same way.
 * The mark scheme comes back on its own paper only: any other paper would open on its answers.
 */
const VIEW_KEY = "ht-pp-view";
const viewOf = (v: Tab | "split", pkey: string) => (v === "ms" ? `ms:${pkey}` : v);
const rememberView = (v: Tab | "split", pkey: string) => {
  try {
    sessionStorage.setItem(VIEW_KEY, viewOf(v, pkey));
  } catch {}
};

const PHONE = "(max-width: 639px)";
const watchPhone = (l: () => void) => {
  const m = window.matchMedia(PHONE);
  m.addEventListener("change", l);
  return () => m.removeEventListener("change", l);
};
/** Phone sized screen. False on the server and on the first paint, so only behaviour hangs on it; the look is CSS. */
const usePhone = () => useSyncExternalStore(watchPhone, () => window.matchMedia(PHONE).matches, () => false);

/** A place in a document: a page, and how far down it (0 top, 1 bottom). */
interface Spot {
  page: number;
  frac: number;
}
interface Target extends Spot {
  /** Where on the screen it should land, as a fraction of the viewer's height. */
  line?: number;
  /** Clear space above it, in pixels. */
  pad?: number;
  /** Start above the page, so the line over the first answer page shows too. */
  lead?: boolean;
}

/** The place in the document that sits `line` of the way down the viewer. */
function spotAt(box: HTMLElement, line: number): Spot | null {
  const y = box.getBoundingClientRect().top + line * box.clientHeight;
  let at: Spot | null = null;
  for (const el of box.querySelectorAll<HTMLElement>("[data-sheet]")) {
    const b = el.getBoundingClientRect();
    if (at && b.top > y) break;
    at = { page: Number(el.dataset.sheet), frac: b.height ? Math.max(0, (y - b.top) / b.height) : 0 };
  }
  return at;
}
function putAt(box: HTMLElement, t: Target) {
  const sheet = box.querySelector<HTMLElement>(`[data-sheet="${t.page}"]`);
  const el = t.lead ? sheet?.parentElement : sheet;
  if (!sheet || !el) return;
  const b = el.getBoundingClientRect();
  const top = box.scrollTop + b.top - box.getBoundingClientRect().top + (t.lead ? 0 : t.frac * b.height) - (t.pad ?? 0) - (t.line ?? 0) * box.clientHeight;
  box.scrollTo({ top: Math.max(0, top), behavior: "instant" });
}

/** Shorthand that often appears in Cambridge mark schemes. */
const MS_WORDS: Array<[string, string]> = [
  ["OFR", "Own figure rule: you still get the method marks if you use your own earlier (wrong) figure correctly."],
  ["OWTTE", "Or words to that effect: any wording with the same meaning gets the mark."],
  ["BOD", "Benefit of the doubt: the examiner gave the mark although the answer was borderline."],
  ["CAO", "Correct answer only: no marks for method, just the right answer."],
  ["ORA", "Or reverse argument: the opposite way of saying it also gets the mark."],
  ["/", "Separates answers that are each acceptable."],
];

/** What Cambridge's command words ask for, in plain words. */
const COMMAND_WORDS: Array<[string, string]> = [
  ["Identify, State", "Name it briefly. No explanation needed."],
  ["Define", "Give the exact meaning of the term."],
  ["Explain", "Say why or how, linking each cause to its effect."],
  ["Analyse", "Break it down and show the chain of reasoning, step by step."],
  ["Discuss", "Give points on both sides."],
  ["Evaluate, Assess", "Weigh the points up and reach a judgement you can justify."],
  ["Calculate", "Work out the number and show your working."],
];

const minutesWord = (m: number) => {
  const r = Math.round(m * 10) / 10;
  return `${r} ${r === 1 ? "minute" : "minutes"}`;
};

const clock = (ms: number) => {
  const s = Math.floor(Math.abs(ms) / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
};

const gradeOf = (score: number, t: ViewThresholds | null) => {
  if (!t) return null;
  for (const [g, min] of t.grades) if (score >= min) return g;
  return "U";
};

const ansKey = (k: string) => `ht-pp-ans-${k}`;
const readAns = (k: string, n: number): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(ansKey(k)) ?? "null");
    if (Array.isArray(v) && v.length === n) return v.map((x) => (typeof x === "string" ? x : ""));
  } catch {}
  return Array(n).fill("");
};
const writeAns = (k: string, v: string[] | null) => {
  try {
    if (v) localStorage.setItem(ansKey(k), JSON.stringify(v));
    else localStorage.removeItem(ansKey(k));
  } catch {}
};

/** The result on screen, kept for this visit: a reload, or Back from a help page, brings it back. */
interface KeptResult {
  score: number;
  marked: MarkedQuestion[] | null;
  answers: string[];
  /** Time taken, when the clock was on. */
  took: number | null;
}
const resultKey = (k: string) => `ht-pp-result-${k}`;
const readResult = (k: string, n: number): KeptResult | null => {
  try {
    const v = JSON.parse(sessionStorage.getItem(resultKey(k)) ?? "null") as KeptResult | null;
    if (!v || typeof v.score !== "number" || !Array.isArray(v.answers) || v.answers.length !== n) return null;
    return { score: v.score, marked: Array.isArray(v.marked) ? v.marked : null, answers: v.answers.map(String), took: typeof v.took === "number" ? v.took : null };
  } catch {
    return null;
  }
};
const writeResult = (k: string, v: KeptResult | null) => {
  try {
    if (v) sessionStorage.setItem(resultKey(k), JSON.stringify(v));
    else sessionStorage.removeItem(resultKey(k));
  } catch {}
};

/** Time used on a paper they left half way, kept for a day so a reload does not lose the clock. */
const clockKey = (k: string) => `ht-pp-clock-${k}`;
const readClock = (k: string): number | null => {
  try {
    const v = JSON.parse(localStorage.getItem(clockKey(k)) ?? "null") as { ms: number; at: number } | null;
    return v && v.ms > 10_000 && Date.now() - v.at < 86_400_000 ? v.ms : null;
  } catch {
    return null;
  }
};
const writeClock = (k: string, ms: number | null) => {
  try {
    if (ms != null) localStorage.setItem(clockKey(k), JSON.stringify({ ms: Math.round(ms), at: Date.now() }));
    else localStorage.removeItem(clockKey(k));
  } catch {}
};

function Icon({ d, className }: { d: string; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 20 20" className={cn("h-[18px] w-[18px]", className)} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}
const I = {
  minus: "M5 10h10",
  plus: "M10 5v10M5 10h10",
  download: "M10 3.5v9m0 0-3.5-3.5M10 12.5l3.5-3.5M4 16h12",
  print: "M6 7V3.5h8V7M6 14H4.5A1.5 1.5 0 0 1 3 12.5v-4A1.5 1.5 0 0 1 4.5 7h11A1.5 1.5 0 0 1 17 8.5v4a1.5 1.5 0 0 1-1.5 1.5H14M6 11.5h8v5H6z",
  full: "M3.5 7.5v-4h4M16.5 7.5v-4h-4M3.5 12.5v4h4M16.5 12.5v4h-4",
  night: "M16.5 12.2A7 7 0 0 1 7.8 3.5a7 7 0 1 0 8.7 8.7Z",
  split: "M3.5 4h13v12h-13zM10 4v12",
  guide: "M10 17.5a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15ZM10 9v4.5M10 6.5v.01",
  close: "M5 5l10 10M15 5 5 15",
  bigger: "M9 15A6 6 0 1 0 9 3a6 6 0 0 0 0 12ZM13.3 13.3 17 17M9 6.6v4.8M6.6 9h4.8",
  smaller: "M9 15A6 6 0 1 0 9 3a6 6 0 0 0 0 12ZM13.3 13.3 17 17M6.6 9h4.8",
  more: "M4.5 10h.01M10 10h.01M15.5 10h.01",
};

/** A scrolling stack of pages: images that work on every phone, or the PDF itself if there are none. */
function Pages({ doc, zoom, night, answersAt, onFirst }: { doc: ViewDoc; zoom: number; night: boolean; /** The page the answers start on, when that is known and not page 1. */ answersAt?: number | null; onFirst?: () => void }) {
  const app = useInApp();
  const [pdfFailed, setPdfFailed] = useState(false);

  if (!doc.pages) {
    // Android's in-app browser can't show a PDF in a frame: the phone app draws it with pdf.js instead.
    if (app && !pdfFailed)
      return (
        <div className="h-full min-h-[70dvh] w-full overflow-hidden rounded-[8px] bg-white">
          <PdfView url={doc.pdf} onFail={() => setPdfFailed(true)} />
        </div>
      );
    return <iframe src={directPaperPdf(doc.pdf)} title={doc.label} className="h-full min-h-[70dvh] w-full rounded-[8px] bg-white" />;
  }
  return (
    <ol className="mx-auto space-y-2 sm:space-y-4" style={{ width: `${zoom * 100}%`, maxWidth: zoom * 860 }} aria-label={doc.label}>
      {Array.from({ length: doc.pages }, (_, i) => (
        <li key={i}>
          {answersAt === i + 1 && <p className="mx-auto max-w-[46ch] px-4 pb-3 pt-4 text-center text-sm leading-relaxed text-muted-foreground">Answers start here. Cambridge&apos;s marking rules are on the pages above.</p>}
          <PageImg key={`${doc.name}-${i}`} src={`/papers/img/${doc.name}/${i + 1}.jpg`} n={i + 1} doc={doc} night={night} onLoad={i === 0 ? onFirst : undefined} />
        </li>
      ))}
    </ol>
  );
}

/**
 * One page image. On a weak connection a page can fail: instead of a blank
 * white box, say so and let them try that page again (same file, so nothing
 * extra is stored anywhere).
 */
function PageImg({ src, n, doc, night, onLoad }: { src: string; n: number; doc: ViewDoc; night: boolean; onLoad?: () => void }) {
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const ratio = doc.ratios?.[n - 1] ?? 1.414;
  if (failed)
    return (
      <div data-sheet={n} className="flex w-full flex-col items-center justify-center gap-3 rounded-[4px] border border-hairline-strong bg-card px-6 text-center" style={{ aspectRatio: `1 / ${ratio}` }}>
        <p className="text-sm text-muted-foreground">Page {n} didn&apos;t load. Check your connection.</p>
        <button
          type="button"
          onClick={() => {
            setFailed(false);
            setTries((t) => t + 1);
          }}
          className="inline-flex min-h-11 items-center rounded-full border border-hairline-strong px-5 text-sm font-semibold text-foreground transition-colors duration-150 hover:border-white/25 hover:bg-white/[0.04] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
        >
          Try again
        </button>
      </div>
    );
  // Covers keep their margins (Cambridge prints the logo there); every other page of a checked file can lose them on a phone.
  const crop = !!doc.crop && n > 1;
  return (
    <div data-sheet={n} className={crop ? "pp-crop" : undefined} style={crop ? ({ "--pp-shape": `1 / ${(ratio / 0.88).toFixed(4)}` } as CSSProperties) : undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={paperImgSrc(src, tries)}
        alt={`${doc.label}, page ${n} of ${doc.pages}`}
        width={1100}
        height={Math.round(1100 * ratio)}
        // Only page 1 is on the first screen (phone or desktop): it loads first, the rest as you scroll.
        loading={n === 1 ? "eager" : "lazy"}
        fetchPriority={n === 1 ? "high" : "auto"}
        decoding="async"
        onLoad={onLoad}
        onError={() => (canFallBack(src, tries) ? setTries(1) : setFailed(true))}
        className={cn("h-auto w-full bg-white sm:rounded-[4px] sm:shadow-[0_12px_32px_-16px_rgba(0,0,0,0.8)]", night && "invert hue-rotate-180")}
      />
    </div>
  );
}

function Bubbles({ answers, set, keyStr }: { answers: string[]; set: (i: number, v: string) => void; keyStr: string }) {
  return (
    <ol className="grid gap-1.5">
      {[...keyStr].map((k, i) => {
        if (k === "-" || k === "*")
          return (
            <li key={i} className="flex min-h-11 items-center gap-3">
              <span className="w-6 shrink-0 text-right text-sm font-semibold tabular-nums text-faint">{i + 1}</span>
              <span className="text-sm text-faint">{k === "-" ? "Removed by Cambridge" : "Mark given to everyone"}</span>
            </li>
          );
        return (
          <li key={i} className="flex items-center gap-3">
            <span className="w-6 shrink-0 text-right text-sm font-semibold tabular-nums text-muted-foreground">{i + 1}</span>
            <span role="radiogroup" aria-label={`Question ${i + 1}`} className="flex gap-1.5">
              {["A", "B", "C", "D"].map((L) => {
                const on = answers[i] === L;
                return (
                  <button
                    key={L}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    aria-label={L}
                    onClick={() => set(i, on ? "" : L)}
                    className={cn(
                      "flex h-11 w-11 items-center justify-center rounded-full border text-sm font-semibold transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold",
                      // A shaded answer reads like pencil on the sheet: off-white, not gold.
                      on ? "border-body bg-body text-band-b" : "border-hairline-strong text-muted-foreground hover:border-white/25 hover:text-foreground",
                    )}
                  >
                    {L}
                  </button>
                );
              })}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

const NO_STOPS: GuideQuestion[] = [];
const SITE = "https://www.hamzateaches.com";
const NO_NEXT: NextPaper[] = [];

/**
 * One paper in a document viewer: question paper, mark scheme and insert,
 * scrolled like a PDF, with zoom, night colours, download, print and full
 * screen. Plus timed practice, instant marking for multiple choice, and the
 * grade a mark gets with Cambridge's thresholds for this exact paper.
 */
export function PaperView({
  pkey,
  code,
  label,
  url,
  minutes,
  marks,
  docs,
  answer,
  thresholds,
  report = null,
  markQuestions = [],
  stops = NO_STOPS,
  next = NO_NEXT,
  paper,
  scale = null,
  reportPage = null,
}: {
  pkey: string;
  code: string;
  label: string;
  url: string;
  minutes: number | null;
  marks: number | null;
  docs: ViewDoc[];
  answer: string | null;
  thresholds: ViewThresholds | null;
  /** The series' examiner report, if there is one. */
  report?: string | null;
  /** The questions of a written paper, for marking it one by one. Empty when the data has none. */
  markQuestions?: MarkQuestion[];
  /** What the site knows about each question: where it and its answer start, and the help with it (lib/paper-guide.ts). Fewer than two: no question row. */
  stops?: GuideQuestion[];
  /** What to do after this paper, best first. */
  next?: NextPaper[];
  /** "0452 Paper 2" */
  paper: string;
  /** Turns a mark into what it is worth on a normal paper; null when that can't be said. */
  scale?: FairScale | null;
  /** The site's page on the examiner report that covers this paper. */
  reportPage?: string | null;
}) {
  const [tab, setTab] = useState<Tab>("qp");
  const [split, setSplit] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [page, setPage] = useState(1);
  const [night, toggleNight] = useNight();
  const [canFull, setCanFull] = useState(false);
  const [mode, setMode] = useState<Mode>("view");
  const [runningSince, setRunningSince] = useState<number | null>(null);
  const [banked, setBanked] = useState(0);
  const [now, setNow] = useState(0);
  const [answers, setAnswers] = useState<string[]>(() => Array(answer?.length ?? 0).fill(""));
  const [sheetOpen, setSheetOpen] = useState(false);
  const [score, setScore] = useState<number | null>(null);
  const [marked, setMarked] = useState<MarkedQuestion[] | null>(null);
  /** Practice with the clock on. */
  const [timed, setTimed] = useState(true);
  /** Time already used, when they left this paper with the clock running. */
  const [stopped, setStopped] = useState<number | null>(null);
  /** Marking on a phone: which question the bar is on. */
  const [markAt, setMarkAt] = useState(0);
  /** The question the help panel is open on. */
  const [helpOn, setHelpOn] = useState<number | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  /** The mark scheme's own pane, when the two are side by side. */
  const beside = useRef<HTMLDivElement>(null);
  const guideBtn = useRef<HTMLButtonElement>(null);
  const moreBtn = useRef<HTMLButtonElement>(null);
  const { done } = useProgress();
  const mine = done[pkey];
  const phone = usePhone();
  const [phoneZoom, setPhoneZoom] = useState<{ p: number; l: number }>({ p: 1, l: 1 });
  const [more, setMore] = useState(false);
  /** The question on screen. */
  const [q, setQ] = useState<number | null>(null);

  const qp = docs.find((d) => d.id === "qp")!;
  const ms = docs.find((d) => d.id === "ms") ?? null;
  const ins = docs.find((d) => d.id === "in") ?? null;
  // In a key, "-" is a question Cambridge removed (no mark) and "*" one where everyone gets the mark.
  const counted = answer ? [...answer].filter((c) => c !== "-").length : 0;
  // Questions with bubbles to fill ("*" is a free mark, so it has none): what "12/30 answered" counts against.
  const answerable = answer ? [...answer].filter((c) => c !== "-" && c !== "*").length : 0;
  const total = answer ? counted : (marks ?? thresholds?.max ?? null);
  const practising = mode === "practice";
  // Every question of a multiple choice paper can be shown on its own.
  const canRun = !!answer && stops.length === answer.length && stops.every((x) => x.seg);
  /** On a phone they answer one question at a time instead of filling in a sheet. */
  const running = practising && canRun && phone;
  const marking = mode === "mark";
  const current = tab === "ms" && ms ? ms : tab === "in" && ins ? ins : qp;
  const hasMs = !!ms;
  const hasIns = !!ins;
  const sideways = current.ratios?.length ? current.ratios.filter((x) => x < 1).length * 2 > current.ratios.length : false;
  const size = phone ? phoneZoom[sideways ? "l" : "p"] : zoom;

  useEffect(() => {
    addRecent({ u: url, c: code, l: label });
    /* eslint-disable react-hooks/set-state-in-effect */
    if (answer) setAnswers(readAns(pkey, answer.length));
    setStopped(readClock(pkey));
    const kept = readResult(pkey, answer?.length ?? 0);
    if (kept) {
      setScore(kept.score);
      setMarked(kept.marked);
      if (answer) setAnswers(kept.answers);
      setTimed(kept.took != null);
      setBanked(kept.took ?? 0);
      setMode("result");
    }
    setCanFull(!!document.fullscreenEnabled);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [url, code, label, pkey, answer]);

  useEffect(() => {
    if (runningSince == null) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [runningSince]);

  // The clock is written down as it runs: every ten seconds, on pause, and on the way out of the page.
  const keepClock = useRef<(() => void) | null>(null);
  useEffect(() => () => keepClock.current?.(), []);
  useEffect(() => {
    if (!practising || !timed) return;
    const keep = () => writeClock(pkey, banked + (runningSince == null ? 0 : Date.now() - runningSince));
    keep();
    keepClock.current = keep;
    const t = setInterval(keep, 10_000);
    window.addEventListener("pagehide", keep);
    return () => {
      clearInterval(t);
      window.removeEventListener("pagehide", keep);
      keepClock.current = null;
    };
  }, [practising, timed, banked, runningSince, pkey]);

  useEffect(() => {
    document.documentElement.classList.toggle("pp-practice", practising || (marking && phone));
    return () => document.documentElement.classList.remove("pp-practice");
  }, [practising, marking, phone]);

  const [guide, setGuide] = useState(false);
  /** "Continue from page 5": where they stopped reading last time, offered quietly once. */
  const [resume, setResume] = useState<number | null>(null);

  // ---- Moving about: every jump goes through openTab or goQuestion ----
  const qNow = useRef<number | null>(null);
  const setQuestion = useCallback((n: number | null) => {
    qNow.current = n;
    setQ(n);
  }, []);
  /** Where each document was left, and the question on screen then. */
  const leftAt = useRef<Partial<Record<Tab, Spot & { q: number | null }>>>({});
  /** The question they asked for. It stays the current one until they scroll away; `asked` differs when its answer page isn't certain. */
  const held = useRef<{ doc: Tab; n: number; asked: number; top: number } | null>(null);
  const target = useRef<Target | "top" | null>(null);
  const [move, setMove] = useState(0);

  const firstAnswer = stops[0]?.ms ?? null;
  /** The mark scheme place for question n, or for the nearest earlier question whose answer page is certain. */
  const answerStop = useCallback((n: number) => stops.filter((x) => x.n <= n && x.ms != null).at(-1) ?? null, [stops]);
  const placeOf = useCallback(
    (doc: Tab, n: number): { n: number; to: Target } | null => {
      if (doc === "qp") {
        const at = stops.find((x) => x.n === n)?.qp;
        return at ? { n, to: { page: at[0], frac: at[1], pad: 12 } } : null;
      }
      const x = doc === "ms" ? answerStop(n) : null;
      return x?.ms ? { n: x.n, to: { page: x.ms, frac: 0, lead: true } } : null;
    },
    [stops, answerStop],
  );

  const openTab = useCallback(
    (id: Tab, to?: Target | "top" | { question: number }) => {
      const box = scroller.current;
      const at = box && !split ? spotAt(box, 0) : null;
      if (at) leftAt.current[tab] = { ...at, q: qNow.current };
      const h = held.current;
      const here = h && h.n === qNow.current ? h.asked : qNow.current;
      held.current = null;
      if (to && (to === "top" || "page" in to)) target.current = to;
      else {
        const was = leftAt.current[id];
        const n = to ? to.question : (here ?? (id === "ms" ? (stops[0]?.n ?? null) : null));
        if (!to && was && (id === "in" || n == null || was.q === n)) target.current = was;
        else {
          const x = n == null || id === "in" ? null : placeOf(id, n);
          target.current = x?.to ?? "top";
          if (x) {
            held.current = { doc: id, n: x.n, asked: n!, top: -1 };
            setQuestion(x.n);
          }
        }
      }
      setTab(id);
      setSplit(false);
      setMove((m) => m + 1);
    },
    [split, tab, stops, placeOf, setQuestion],
  );

  /** Works out the page and the question on screen from where the viewer is scrolled to. */
  const measure = useCallback(() => {
    const box = scroller.current;
    const at = box && spotAt(box, 0.4);
    if (!box || !at) return;
    setPage(at.page);
    if (tab === "in" || !stops.length) return;
    const doc = split ? "qp" : tab;
    const h = held.current?.doc === doc ? held.current : null;
    if (h && Math.abs(box.scrollTop - h.top) < 3) return setQuestion(h.n);
    const line = spotAt(box, 0.25)!;
    if (doc === "qp") {
      held.current = null;
      return setQuestion(stops.filter((x) => x.qp && (x.qp[0] < line.page || (x.qp[0] === line.page && x.qp[1] <= line.frac))).at(-1)?.n ?? null);
    }
    const x = stops.filter((x) => x.ms != null && x.ms <= line.page).at(-1);
    // Two answers on one page: the one they asked for stays current until the page changes.
    if (h && x && stops.find((y) => y.n === h.n)?.ms === x.ms) return setQuestion(h.n);
    held.current = null;
    setQuestion(x?.n ?? null);
  }, [tab, split, stops, setQuestion]);

  // The document (or the place in it) changed: go there before the screen is drawn.
  useLayoutEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const t = target.current;
    target.current = null;
    if (split) {
      const n = qNow.current ?? stops[0]?.n;
      const paper = n == null ? null : placeOf("qp", n);
      const answer = n == null ? null : placeOf("ms", n);
      if (paper && qNow.current != null) putAt(box, paper.to);
      if (answer && beside.current) putAt(beside.current, answer.to);
    } else if (t && t !== "top") putAt(box, t);
    else box.scrollTo({ top: 0, behavior: "instant" });
    if (held.current) held.current.top = box.scrollTop;
    measure();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when they move, not when a callback is remade
  }, [tab, split, move]);

  // Bigger or smaller: the line they were reading stays in the middle.
  const reading = useRef<Spot | null>(null);
  useLayoutEffect(() => {
    if (reading.current && scroller.current) putAt(scroller.current, { ...reading.current, line: 0.5 });
    reading.current = null;
  }, [size]);
  const resize = (go: () => void) => {
    reading.current = scroller.current ? spotAt(scroller.current, 0.5) : null;
    held.current = null;
    go();
  };
  const nextSize = () =>
    resize(() => {
      const v = { ...phoneZoom, [sideways ? "l" : "p"]: PHONE_ZOOMS[(PHONE_ZOOMS.indexOf(size) + 1) % PHONE_ZOOMS.length] };
      setPhoneZoom(v);
      try {
        sessionStorage.setItem(ZOOM_KEY, JSON.stringify(v));
      } catch {}
    });

  /** On a phone, reading fills the screen: the viewer rises to the top and the site's bar steps back. */
  const dock = () => {
    const y = panel.current?.getBoundingClientRect().top ?? 0;
    if (!window.matchMedia(PHONE).matches || y < 4) return;
    window.scrollTo({ top: window.scrollY + y, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  };

  const goQuestion = (n: number) => {
    const i = markQuestions.findIndex((x) => x.n === n);
    if (marking && i >= 0) setMarkAt(i);
    if (helpOn != null) setHelpOn(hasHelp(stops.find((x) => x.n === n)!) ? n : null);
    const box = scroller.current;
    const doc = split ? "qp" : tab;
    const x = placeOf(doc, n);
    if (!box || !x) return;
    putAt(box, x.to);
    if (split && beside.current) {
      const a = placeOf("ms", n);
      if (a) putAt(beside.current, a.to);
    }
    held.current = { doc, n: x.n, asked: n, top: box.scrollTop };
    setQuestion(x.n);
    dock();
    track("paper_question_jump", { paper: code });
  };

  // One measurement a frame while scrolling. On a phone the first pull on the paper also brings it to the top.
  // The page count shows while they move, then gets off the paper (a phone has no room to spare).
  const [moving, setMoving] = useState(false);
  const still = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(still.current), []);
  const frame = useRef(0);
  const pull = useRef<number | null>(null);
  const onScroll = () => {
    const box = scroller.current;
    if (box && pull.current != null && box.scrollTop - pull.current > 12) {
      pull.current = null;
      dock();
    }
    clearTimeout(still.current);
    still.current = setTimeout(() => setMoving(false), 1200);
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      setMoving(true);
      measure();
    });
  };
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  // Where the viewer is on a phone's screen: near the top, the site's bar makes room; under the WhatsApp circle's corner, the circle does.
  useEffect(() => {
    const html = document.documentElement;
    if (!phone) return;
    let id = 0;
    const look = () => {
      id = 0;
      const b = root.current?.getBoundingClientRect();
      if (!b) return;
      const h = window.innerHeight;
      html.classList.toggle("pp-reading", b.top < 76 && b.bottom > h * 0.4);
      html.classList.toggle("pp-clear", b.top > h || b.bottom < h - 100);
    };
    const soon = () => {
      if (!id) id = requestAnimationFrame(look);
    };
    look();
    window.addEventListener("scroll", soon, { passive: true });
    window.addEventListener("resize", soon);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener("scroll", soon);
      window.removeEventListener("resize", soon);
      html.classList.remove("pp-reading", "pp-clear");
    };
  }, [phone]);

  // ---- Help with a question ----
  const helpFrom = useRef<HTMLElement | null>(null);
  const openHelp = useCallback(
    (n: number) => {
      const x = stops.find((y) => y.n === n);
      if (!x || !hasHelp(x)) return;
      helpFrom.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setGuide(false);
      setMore(false);
      setHelpOn(n);
      track("paper_help", { paper: code });
    },
    [stops, code],
  );
  const closeHelp = () => {
    setHelpOn(null);
    helpFrom.current?.focus({ preventScroll: true });
  };
  /** From a question's help to its place in the paper or the mark scheme. */
  const showAt = (doc: Tab, n: number) => {
    setHelpOn(null);
    openTab(doc, { question: n });
    requestAnimationFrame(() => panel.current?.scrollIntoView({ block: "start" }));
  };

  // The first answer page, fetched a moment early so the flip to the mark scheme is instant.
  const fetched = useRef(new Set<number>());
  const msName = ms?.pages ? ms.name : null;
  const warm = useCallback(
    (n: number | null) => {
      const page = n == null ? firstAnswer : (answerStop(n)?.ms ?? firstAnswer);
      if (!msName || !page || fetched.current.has(page)) return;
      if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
      fetched.current.add(page);
      new Image().src = paperImgSrc(`/papers/img/${msName}/${page}.jpg`, 0);
    },
    [msName, firstAnswer, answerStop],
  );
  const warmLater = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const onFirst = useCallback(() => {
    clearTimeout(warmLater.current);
    warmLater.current = setTimeout(() => ("requestIdleCallback" in window ? requestIdleCallback(() => warm(null)) : warm(null)), 3000);
  }, [warm]);
  useEffect(() => () => clearTimeout(warmLater.current), []);

  // A link like #ms-5 opens the mark scheme at page 5 (#qp-5 the question paper, #in the insert).
  // It sits after the # so search engines see one address per paper, not one per page of it.
  // Older links (?doc=ms&page=5) still work.
  // With neither, the view they picked on the last paper (this visit) carries over.
  const openLink = useRef(openTab);
  useEffect(() => {
    openLink.current = openTab;
  }, [openTab]);
  // "#help-3", from the list of topics under the paper. Not while they are answering it.
  useEffect(() => {
    if (practising) return;
    const go = () => {
      const n = Number(/^#help-(\d+)$/.exec(window.location.hash)?.[1]);
      if (!n) return;
      openHelp(n);
      requestAnimationFrame(() => panel.current?.scrollIntoView({ block: "start" }));
      // Clean again, so the same number works twice and a shared link opens the paper.
      history.replaceState(history.state, "", window.location.pathname + window.location.search);
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, [practising, openHelp]);
  useEffect(() => {
    const go = (d: Tab, n: number) => {
      openLink.current(d, n > 1 ? { page: n, frac: 0, pad: 8 } : d === "qp" ? "top" : undefined);
      if (n > 1) document.getElementById("paper-view")?.scrollIntoView({ block: "start" });
    };
    const u = new URLSearchParams(window.location.search);
    const hash = /^#(qp|ms|in)(?:-(\d+))?$/.exec(window.location.hash);
    const d = hash?.[1] ?? u.get("doc");
    const n = Number(hash?.[2] ?? u.get("page"));
    /* eslint-disable react-hooks/set-state-in-effect */
    try {
      const z = JSON.parse(sessionStorage.getItem(ZOOM_KEY) ?? "null");
      if (z && PHONE_ZOOMS.includes(z.p) && PHONE_ZOOMS.includes(z.l)) setPhoneZoom({ p: z.p, l: z.l });
    } catch {}
    if ((d === "ms" && hasMs) || (d === "in" && hasIns)) go(d, n);
    else if (n > 1) go("qp", n);
    else if (!d) {
      try {
        const v = sessionStorage.getItem(VIEW_KEY);
        if (v === "split" && hasMs && window.matchMedia("(min-width: 1024px)").matches) setSplit(true);
        else if (v === viewOf("ms", pkey) && hasMs) openLink.current("ms");
        else if (v === "in" && hasIns) openLink.current("in");
      } catch {}
    }
    if (!(n > 1)) {
      try {
        const saved = Number(localStorage.getItem(`ht-pp-pos-${pkey}`));
        if (saved > 1) setResume(saved);
      } catch {}
    }
    /* eslint-enable react-hooks/set-state-in-effect */
    // The same links on this paper's own row only change the part after the #.
    const onHash = () => {
      const h = /^#(qp|ms|in)(?:-(\d+))?$/.exec(window.location.hash);
      if (!h || (h[1] === "ms" && !hasMs) || (h[1] === "in" && !hasIns)) return;
      go(h[1] as Tab, Number(h[2]));
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [pkey, hasMs, hasIns]);

  // Remember the page they're on in the question paper (quietly, on this device).
  // Not while "Continue from page 5" is still on offer: page 1 on arrival would overwrite the page they stopped at.
  useEffect(() => {
    if (tab !== "qp" || split || page < 1 || resume) return;
    const t = setTimeout(() => {
      try {
        localStorage.setItem(`ht-pp-pos-${pkey}`, String(page));
      } catch {}
    }, 800);
    return () => clearTimeout(t);
  }, [page, tab, split, pkey, resume]);

  // The offer to continue fades away on its own.
  useEffect(() => {
    if (!resume) return;
    const t = setTimeout(() => setResume(null), 9000);
    return () => clearTimeout(t);
  }, [resume]);

  const elapsed = banked + (runningSince != null && now ? Math.max(0, now - runningSince) : 0);
  const limit = (minutes ?? 0) * 60_000;
  const left = limit - elapsed;
  const answered = answer ? answers.filter((a, i) => a && answer[i] !== "-" && answer[i] !== "*").length : 0;
  const correct = useMemo(() => (answer ? [...answer].reduce((n, r, i) => n + (r === "*" || (r !== "-" && answers[i] === r) ? 1 : 0), 0) : 0), [answers, answer]);

  const toView = () => requestAnimationFrame(() => document.getElementById("paper-view")?.scrollIntoView({ behavior: "smooth", block: "start" }));

  const start = (clockOn = true, used = 0) => {
    setMode("practice");
    setMore(false);
    setHelpOn(null);
    setTimed(clockOn);
    // They start on question 1, not on the cover; carrying on, on the page they were reading.
    let was = 0;
    try {
      if (used) was = Number(localStorage.getItem(`ht-pp-pos-${pkey}`));
    } catch {}
    openTab("qp", was > 1 ? { page: was, frac: 0, pad: 8 } : stops[0]?.qp ? { question: stops[0].n } : "top");
    if (was > 1) setResume(null);
    if (clockOn) setStopped(null);
    setBanked(used);
    setRunningSince(clockOn ? Date.now() : null);
    setScore(null);
    track("past_paper_practice", { paper: code });
    toView();
  };
  const pause = () => {
    if (runningSince == null) setRunningSince(Date.now());
    else {
      setBanked(elapsed);
      setRunningSince(null);
    }
  };
  const finish = () => {
    setBanked(elapsed);
    setRunningSince(null);
    setSheetOpen(false);
    keepClock.current = null;
    writeClock(pkey, null);
    setStopped(null);
    if (answer) {
      const g = gradeOf(correct, thresholds);
      setScore(correct);
      setMode("result");
      markDone(pkey, { s: correct, m: counted, g });
      recordAnswers([...answer].flatMap((r, i) => (r === "-" || r === "*" ? [] : [{ id: `${pkey}#${i + 1}`, right: answers[i] === r }])));
      // This attempt is marked and saved: the next timed go starts with a clean sheet, not these answers.
      writeAns(pkey, null);
      writeResult(pkey, { score: correct, marked: null, answers, took: timed ? elapsed : null });
      track("past_paper_marked", { paper: code });
    } else {
      beginMark();
    }
    toView();
  };
  const beginMark = () => {
    setMode("mark");
    setMarkAt(0);
    setHelpOn(null);
    if (ms) openTab("ms", stops[0]?.ms ? { question: stops[0].n } : "top");
  };
  const saveMark = (n: number, each: MarkedQuestion[] | null) => {
    setScore(n);
    setMarked(each);
    setMode("result");
    toView();
    writeResult(pkey, { score: n, marked: each, answers, took: timed && banked > 0 ? banked : null });
    writeClock(pkey, null);
    setStopped(null);
    markDone(pkey, { s: n, m: total, g: gradeOf(n, thresholds) });
    track("past_paper_marked", { paper: code });
  };
  /** "That is a B. 4 more marks for an A.", from this paper's own thresholds; nothing when it has none. */
  const gradeHint = (n: number) => {
    if (!thresholds) return "";
    const g = gradeOf(n, thresholds);
    const idx = thresholds.grades.findIndex(([x]) => x === g);
    const up = idx > 0 ? thresholds.grades[idx - 1] : idx < 0 ? thresholds.grades[thresholds.grades.length - 1] : null;
    const more = up ? `${up[1] - n} more ${up[1] - n === 1 ? "mark" : "marks"} for ${/^[AEF]/.test(up[0]) ? "an" : "a"} ${up[0]}.` : "The top grade on this paper.";
    return idx < 0 ? more : `Grade ${g}. ${more}`;
  };
  const reset = () => {
    setMode("view");
    setRunningSince(null);
    setBanked(0);
    setScore(null);
    setMarked(null);
    setHelpOn(null);
    writeResult(pkey, null);
    if (answer) {
      setAnswers(Array(answer.length).fill(""));
      writeAns(pkey, null);
    }
  };
  const setAns = (i: number, v: string) =>
    setAnswers((a) => {
      const next = [...a];
      next[i] = v;
      writeAns(pkey, next);
      return next;
    });

  const print = () => {
    const f = document.createElement("iframe");
    f.style.cssText = "position:fixed;width:0;height:0;border:0;right:0;bottom:0";
    f.src = current.pdf;
    f.onload = () => {
      try {
        f.contentWindow?.focus();
        f.contentWindow?.print();
      } catch {
        window.open(current.pdf, "_blank", "noopener");
      }
      setTimeout(() => f.remove(), 60_000);
    };
    document.body.appendChild(f);
  };
  const closeGuide = () => {
    setGuide(false);
    (phone ? moreBtn : guideBtn).current?.focus();
  };
  const fullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void panel.current?.requestFullscreen?.();
  };

  const grade = score != null ? gradeOf(score, thresholds) : null;
  /** "3 more marks would have made it a B." */
  const toGo = (() => {
    if (!thresholds || score == null) return null;
    const i = thresholds.grades.findIndex(([g]) => g === grade);
    const up = i > 0 ? thresholds.grades[i - 1] : i < 0 ? thresholds.grades[thresholds.grades.length - 1] : null;
    return up ? `${up[1] - score} more ${up[1] - score === 1 ? "mark" : "marks"} would have made it ${/^[AEF]/.test(up[0]) ? "an" : "a"} ${up[0]}.` : "That is the top grade on this paper.";
  })();
  const helpWith = (x: GuideQuestion, inPanel: boolean) => (
    <QuestionHelp
      q={x}
      pkey={pkey}
      code={code}
      answer={answer?.[x.n - 1]}
      chosen={answer ? (mode === "result" ? answers[x.n - 1] : answers[x.n - 1] || undefined) : undefined}
      report={reportPage}
      onPaper={x.qp && !(inPanel && tab === "qp") ? () => showAt("qp", x.n) : null}
      onScheme={!answer && x.ms != null && !(inPanel && tab === "ms") ? () => showAt("ms", x.n) : null}
    />
  );
  const helped = helpOn == null || practising ? null : (stops.find((x) => x.n === helpOn) ?? null);
  const tabs: Array<{ id: Tab; label: string }> = [
    { id: "qp", label: "Question paper" },
    ...(ms && !practising ? [{ id: "ms" as const, label: "Mark scheme" }] : []),
    ...(ins ? [{ id: "in" as const, label: "Insert" }] : []),
  ];
  const zi = ZOOMS.indexOf(zoom);

  const answersAt = firstAnswer && firstAnswer > 1 ? firstAnswer : null;
  // The question row: on the paper, and on a mark scheme whose answer pages are known.
  const known = stops.filter((x) => (tab === "ms" && !split ? x.ms != null : x.qp));
  const strip = stops.length > 1 && known.length > 1 && (tab !== "in" || split) ? stops.map((x) => x.n) : null;

  const timer = (
    <span
      role="timer"
      aria-label={minutes ? (left >= 0 ? "Time left" : "Over time") : "Time taken"}
      className={cn("px-1 text-base font-bold tabular-nums sm:px-2 sm:text-lg", minutes && left < 0 ? "text-error-x" : minutes && left < 5 * 60_000 ? "text-warning" : "text-foreground")}
    >
      {minutes ? `${left < 0 ? "+" : ""}${clock(left)}` : clock(elapsed)}
    </span>
  );
  const pauseButton = (
    <button type="button" onClick={pause} className="min-h-10 rounded-full px-2 sm:px-3 text-sm font-semibold text-muted-foreground transition-colors duration-150 hover:text-foreground pointer-coarse:min-h-11">
      {runningSince == null ? "Resume" : "Pause"}
    </button>
  );

  const biggest = size === PHONE_ZOOMS[PHONE_ZOOMS.length - 1];
  const phoneTools = (
    <>
      {current.pages > 0 && (
        <button type="button" onClick={nextSize} className={phoneTool}>
          <Icon d={biggest ? I.smaller : I.bigger} />
          {biggest ? "Smaller" : "Bigger"}
        </button>
      )}
      <button ref={moreBtn} type="button" onClick={() => setMore(!more)} aria-expanded={more} aria-controls="pp-more" className={phoneTool}>
        <Icon d={I.more} className="[stroke-width:2.6]" />
        More
      </button>
    </>
  );

  const firstBlank = answer ? [...answer].findIndex((k, i) => k !== "-" && k !== "*" && !answers[i]) : -1;
  const runLabel = !answered ? `Answer it here, ${answer?.length ?? 0} questions` : firstBlank < 0 ? "Check my answers" : `Carry on from question ${firstBlank + 1}`;
  const minutesLeft = stopped != null && minutes ? Math.ceil((limit - stopped) / 60_000) : 0;
  /** They left this paper with the clock running. */
  const carryLabel = stopped == null ? null : minutesLeft > 0 ? `Carry on, ${minutesLeft} min left` : minutes ? "Carry on" : `Carry on from ${clock(stopped)}`;
  const carryOn = () => start(true, stopped ?? 0);
  const helpNow = tab === "ms" || split ? (stops.find((x) => x.n === q) ?? null) : null;

  /** What comes after the last page. */
  const end: ReactNode = (() => {
    if (!current.pages || tab === "in" || mode === "mark") return null;
    if (mode === "result" || (mine && !practising)) return <PaperEnd code={code} next={next} />;
    if (tab === "ms") return <PaperEnd code={code} action={{ label: "Log my mark", onClick: () => (beginMark(), toView()) }} next={next} />;
    if (answer) {
      const all = answered === answerable;
      if (practising && !all) return null;
      // Nothing answered here: they did it on paper, or only read it, so the letters are what they want next.
      const action = all
        ? { label: "Check my answers", onClick: finish }
        : phone && canRun
          ? { label: carryLabel ?? runLabel, onClick: carryLabel ? carryOn : () => start(false) }
          : answered
          ? { label: `Carry on, ${answered} of ${answerable} answered`, onClick: carryLabel ? carryOn : () => start() }
          : ms
            ? { label: "Open the mark scheme", onClick: () => openTab("ms") }
            : null;
      return <PaperEnd code={code} title={answered && !all ? undefined : "Done? See how you did."} action={action} next={all || answered || ms || (phone && canRun) ? null : next} />;
    }
    if (!ms) return practising ? null : <PaperEnd code={code} next={next} />;
    return <PaperEnd code={code} title="Done? See how you did." action={{ label: "Mark it with the mark scheme", onClick: practising ? finish : () => (beginMark(), toView()) }} next={null} />;
  })();

  return (
    <div id="paper-view" ref={root} className="sm:scroll-mt-[108px]">
      {mode === "result" && score != null && (
        <PaperResult
          code={code}
          paper={paper}
          score={score}
          total={total}
          grade={grade}
          toGo={toGo}
          time={timed && elapsed > 0 && minutes ? `You took ${clock(elapsed)} of ${minutes} minutes.` : null}
          scale={scale}
          qs={stops}
          keyStr={answer}
          answers={answers}
          marked={marked}
          next={next}
          help={(x) => helpWith(x, false)}
          onScheme={
            ms
              ? () => {
                  openTab("ms");
                  // Past the result, to the mark scheme itself.
                  requestAnimationFrame(() => panel.current?.scrollIntoView({ block: "start" }));
                }
              : null
          }
          onAgain={reset}
          share={`I scored ${score}${total != null ? `/${total}` : ""}${grade ? ` (grade ${grade})` : ""} on ${code}. Try it free: ${SITE}${url}`}
        />
      )}

      {/* A phone can answer the whole paper right here, without the clock. */}
      {mode === "view" && canRun && (
        <button type="button" onClick={carryLabel ? carryOn : () => start(false)} className={cn(gold, "mb-3 sm:hidden")}>
          {carryLabel ?? runLabel}
        </button>
      )}
      {mode === "view" && canRun && carryLabel && (
        <button type="button" onClick={() => start(false)} className={cn(ghost, "mb-3 sm:hidden")}>
          Answer without the clock
        </button>
      )}

      {running && answer ? (
        <McqRun
          qs={stops}
          keyStr={answer}
          answers={answers}
          code={code}
          night={night}
          clock={
            timed && (
              <>
                {timer}
                {pauseButton}
              </>
            )
          }
          onAnswer={setAns}
          onMark={finish}
          onClose={() => {
            if (timed) {
              writeClock(pkey, elapsed);
              setStopped(elapsed);
            }
            setMode("view");
            setRunningSince(null);
            setBanked(0);
          }}
        />
      ) : (
            <div className={cn(practising && answer && "lg:grid lg:grid-cols-[minmax(0,1fr)_288px] lg:gap-5", marking && !phone && "flex flex-col-reverse gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_380px]")}>
        {/* The viewer */}
        <div
          ref={panel}
          className={cn(
            "relative flex flex-col overflow-hidden sm:scroll-mt-[108px] border border-hairline bg-band-c sm:min-h-[520px] sm:rounded-card [&:fullscreen]:h-screen [&:fullscreen]:rounded-none",
            // Phones: edge to edge, and a strip of the page left below it to pull on.
            "max-sm:-mx-4 max-sm:min-h-[360px] max-sm:border-x-0",
            // While practising, the bar fixed at the bottom of a small screen takes that strip.
            practising
              ? "h-[calc(100dvh-69px-env(safe-area-inset-bottom))] sm:h-[calc(100dvh-124px)] sm:max-lg:h-[calc(100dvh-124px-72px-env(safe-area-inset-bottom))] sm:max-lg:min-h-[440px]"
              : marking && phone
                ? "h-[calc(100dvh-106px-max(10px,env(safe-area-inset-bottom)))]"
                : "h-[calc(100dvh-72px)] sm:h-[calc(100dvh-124px)]",
          )}
          onKeyDown={(e) => {
            if (e.key !== "Escape") return;
            if (helped) closeHelp();
            else if (guide) closeGuide();
            else setMore(false);
          }}
        >
          <div className={cn("flex items-center gap-1 px-1.5 py-1 sm:gap-2 sm:border-b sm:border-hairline sm:px-3 sm:py-2", !strip && "border-b border-hairline")}>
            <div role="tablist" aria-label="Documents" className="flex min-w-0 overflow-x-auto [scrollbar-width:none] sm:gap-1">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={!split && tab === t.id}
                  onPointerDown={t.id === "ms" ? () => warm(qNow.current) : undefined}
                  onClick={() => {
                    if (split || tab !== t.id) openTab(t.id);
                    if (!practising) rememberView(t.id, pkey);
                  }}
                  className={cn(
                    "min-h-10 shrink-0 whitespace-nowrap rounded-full px-3 text-sm font-semibold transition-colors duration-150 pointer-coarse:min-h-11 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-gold sm:px-4",
                    !split && tab === t.id ? "bg-white/[0.09] text-foreground" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {t.id === "qp" ? (
                    <>
                      <span className="sm:hidden">Paper</span>
                      <span className="hidden sm:inline">{t.label}</span>
                    </>
                  ) : (
                    t.label
                  )}
                </button>
              ))}
            </div>

            <div className="ml-auto flex shrink-0 items-center">
              {!practising && phoneTools}
              {practising ? (
                <>
                  {timed && timer}
                  {phoneTools}
                  <button ref={guideBtn} type="button" className={cn(iconBtn, "hidden sm:inline-flex", guide && "bg-white/10 text-foreground")} onClick={() => {
                    setHelpOn(null);
                    setGuide(!guide);
                  }} aria-pressed={guide} aria-label="How this paper is marked" title="How this paper is marked">
                    <Icon d={I.guide} />
                  </button>
                  {timed && pauseButton}
                  <button type="button" onClick={finish} className={cn(
                      "hidden min-h-10 items-center rounded-full px-4 text-sm font-semibold transition-[background-color,border-color,transform] duration-150 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold lg:inline-flex",
                      // The answer sheet beside the paper has the gold one.
                      answer ? "border border-hairline-strong text-foreground hover:border-white/25 hover:bg-white/[0.04]" : "bg-gold text-band-b hover:bg-gold-hover",
                    )}>
                    Finish
                  </button>
                </>
              ) : (
                <>
                  <span className={cn("hidden items-center sm:flex", mode === "mark" && "lg:hidden")}>
                    <button type="button" className={cn(iconBtn, "inline-flex")} onClick={() => resize(() => setZoom(ZOOMS[Math.max(0, zi - 1)]))} disabled={zi <= 0} aria-label="Zoom out">
                      <Icon d={I.minus} />
                    </button>
                    <span className="w-12 text-center text-xs tabular-nums text-muted-foreground">{Math.round(zoom * 100)}%</span>
                    <button type="button" className={cn(iconBtn, "inline-flex")} onClick={() => resize(() => setZoom(ZOOMS[Math.min(ZOOMS.length - 1, zi + 1)]))} disabled={zi >= ZOOMS.length - 1} aria-label="Zoom in">
                      <Icon d={I.plus} />
                    </button>
                    <span aria-hidden className="mx-1 h-5 w-px bg-hairline-strong" />
                  </span>
                  {ms && mode !== "mark" && (
                    <button type="button" className={cn(iconBtn, named, "hidden lg:inline-flex", split && "bg-white/10 text-foreground")} onClick={() => {
                        setSplit(!split);
                        rememberView(split ? tab : "split", pkey);
                      }}
                      aria-pressed={split} aria-label="Question paper and mark scheme side by side" title="Side by side">
                      <Icon d={I.split} />
                      <Name>Side by side</Name>
                    </button>
                  )}
                  <button ref={guideBtn} type="button" className={cn(iconBtn, named, "hidden sm:inline-flex", guide && "bg-white/10 text-foreground")} onClick={() => {
                    setHelpOn(null);
                    setGuide(!guide);
                  }} aria-pressed={guide} aria-label="How this paper is marked" title="How this paper is marked">
                    <Icon d={I.guide} />
                    <Name>Marking help</Name>
                  </button>
                  <button type="button" className={cn(iconBtn, named, "hidden sm:inline-flex", night && "bg-white/10 text-foreground")} onClick={toggleNight} aria-pressed={night} aria-label="Night colours" title="Night colours">
                    <Icon d={I.night} />
                    <Name>Night</Name>
                  </button>
                  <button type="button" className={cn(iconBtn, named, "web-only hidden sm:inline-flex", mode === "mark" && "lg:hidden")} onClick={print} aria-label={`Print ${current.label}`} title="Print">
                    <Icon d={I.print} />
                    <Name>Print</Name>
                  </button>
                  <a href={directPaperPdf(current.pdf)} target="_blank" rel="noopener nofollow" className={cn(iconBtn, named, "hidden sm:inline-flex")} aria-label={`Download ${current.label} PDF`} title="Download PDF">
                    <Icon d={I.download} />
                    <Name>Download</Name>
                  </a>
                  {canFull && mode !== "mark" && (
                    <button type="button" className={cn(iconBtn, named, "hidden sm:inline-flex")} onClick={fullscreen} aria-label="Full screen" title="Full screen">
                      <Icon d={I.full} />
                      <Name>Full screen</Name>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
          {more && (
            <ul id="pp-more" className="shrink-0 border-b border-hairline py-1 sm:hidden">
              <li>
                <button type="button" onClick={toggleNight} aria-pressed={night} className={phoneRow}>
                  <Icon d={I.night} className="text-muted-foreground" />
                  {night ? "Normal colours" : "Night colours"}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => {
                    setMore(false);
                    setHelpOn(null);
                    setGuide(true);
                  }}
                  className={phoneRow}
                >
                  <Icon d={I.guide} className="text-muted-foreground" />
                  Marking help
                </button>
              </li>
              <li>
                <a href={directPaperPdf(current.pdf)} target="_blank" rel="noopener nofollow" onClick={() => setMore(false)} className={phoneRow}>
                  <Icon d={I.download} className="text-muted-foreground" />
                  {`Download the ${current.label.toLowerCase()}`}
                </a>
              </li>
            </ul>
          )}
          {strip && <QuestionStrip numbers={strip} current={q} onPick={goQuestion} onHelp={helpNow && hasHelp(helpNow) ? () => openHelp(helpNow.n) : null} />}
          {practising && timed && minutes ? (
            <div className="h-0.5 bg-hairline" aria-hidden>
              <div className={cn("h-full transition-[width] duration-1000", left < 0 ? "bg-error-x" : "bg-muted-foreground")} style={{ width: `${Math.min(100, (elapsed / limit) * 100)}%` }} />
            </div>
          ) : null}

          {split && ms ? (
            <div className="grid min-h-0 flex-1 grid-cols-2 gap-px bg-hairline">
              {[qp, ms].map((d) => (
                <div key={d.id} ref={d.id === "qp" ? scroller : beside} onScroll={d.id === "qp" ? onScroll : undefined} className="min-h-0 overflow-y-auto bg-band-c px-4 py-4" tabIndex={0} role="region" aria-label={d.label}>
                  <p className="mb-3 text-center text-xs font-semibold text-faint">{d.label}</p>
                  <Pages doc={d} zoom={1} night={night} answersAt={d.id === "ms" ? answersAt : null} />
                </div>
              ))}
            </div>
          ) : (
            <div className="relative min-h-0 flex-1">
              <div
                ref={scroller}
                onScroll={onScroll}
                onTouchStart={() => {
                  pull.current = scroller.current?.scrollTop ?? null;
                }}
                className="h-full overflow-auto sm:px-6 sm:py-6"
                tabIndex={0}
                role="tabpanel"
                aria-label={current.label}
              >
                <Pages doc={current} zoom={size} night={night} answersAt={tab === "ms" ? answersAt : null} onFirst={tab === "qp" ? onFirst : undefined} />
                {end}
              </div>
              {resume && tab === "qp" && !practising && (
                <button
                  type="button"
                  onClick={() => {
                    openTab("qp", { page: resume, frac: 0, pad: 8 });
                    setResume(null);
                    dock();
                  }}
                  className="absolute bottom-4 left-4 min-h-11 rounded-full border border-hairline-strong bg-band-b px-4 text-sm font-semibold text-foreground transition-colors duration-150 hover:border-white/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
                >
                  Continue from page {resume}
                </button>
              )}
              {current.pages > 0 && (
                <span className={cn("pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full border transition-opacity duration-200", !moving && "max-sm:opacity-0", !!resume && tab === "qp" && !practising && "max-sm:hidden", "border-hairline-strong bg-band-b px-3.5 py-1.5 text-xs font-semibold tabular-nums text-foreground")}>
                  {page} / {current.pages}
                </span>
              )}
            </div>
          )}

          {helped && (
            <div
              role="dialog"
              aria-label={`Help with question ${helped.n}`}
              className="absolute inset-x-0 bottom-0 z-10 flex h-[70%] flex-col bg-card shadow-[0_-24px_48px_-12px_rgba(0,0,0,0.7)] max-sm:rounded-t-card sm:inset-x-auto sm:inset-y-0 sm:right-0 sm:h-auto sm:w-full sm:max-w-[420px]"
            >
              <div className="flex shrink-0 items-center justify-between pl-5 pr-2 pt-2">
                <p className="text-base font-semibold tabular-nums text-foreground">
                  {`Question ${helped.n}`}
                  {helped.marks ? <span className="font-normal text-muted-foreground">{`, ${helped.marks} marks`}</span> : null}
                </p>
                <button type="button" autoFocus onClick={closeHelp} className="min-h-11 rounded-full px-3 text-sm font-semibold text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold">
                  Close
                </button>
              </div>
              <div key={helped.n} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-8 pt-2">
                {helpWith(helped, true)}
              </div>
            </div>
          )}

          {guide && (
            <div className="absolute inset-y-0 right-0 z-10 flex w-full max-w-[360px] flex-col border-l border-hairline bg-card shadow-[-24px_0_48px_-24px_rgba(0,0,0,0.6)]" role="dialog" aria-label="How this paper is marked">
              <div className="flex items-center justify-between border-b border-hairline px-5 py-3">
                <p className="text-base font-semibold text-foreground">How this paper is marked</p>
                <button type="button" className={cn(iconBtn, "inline-flex")} onClick={closeGuide} aria-label="Close">
                  <Icon d={I.close} />
                </button>
              </div>
              <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5 text-sm leading-relaxed">
                {minutes && (answer ? answer.length : marks) ? (
                  <section>
                    <h3 className="text-xs font-semibold text-faint">Pace</h3>
                    <p className="mt-1 text-muted-foreground">
                      {answer
                        ? `About ${minutesWord(minutes / answer.length)} a question. If one is taking much longer, move on and come back.`
                        : `About ${minutesWord(minutes / (marks as number))} a mark, so a 6 mark question is worth roughly ${Math.round((minutes / (marks as number)) * 6)} minutes. Let the marks decide how much you write.`}
                    </p>
                  </section>
                ) : null}
                {!answer && (
                  <section>
                    <h3 className="text-xs font-semibold text-faint">What the question is asking</h3>
                    <dl className="mt-2 space-y-2">
                      {COMMAND_WORDS.map(([k, v]) => (
                        <div key={k}>
                          <dt className="font-semibold text-foreground">{k}</dt>
                          <dd className="text-muted-foreground">{v}</dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                )}
                <section>
                  <h3 className="text-xs font-semibold text-faint">Mark scheme shorthand</h3>
                  <dl className="mt-2 space-y-2">
                    {MS_WORDS.map(([k, v]) => (
                      <div key={k} className="flex gap-3">
                        <dt className="w-14 shrink-0 font-semibold text-foreground">{k}</dt>
                        <dd className="text-muted-foreground">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
                {report && (
                  <section>
                    <h3 className="text-xs font-semibold text-faint">Where marks were lost</h3>
                    <p className="mt-1 text-muted-foreground">The examiner report says what students did well and where they dropped marks in this series.</p>
                    <a href={directPaperPdf(report)} target="_blank" rel="noopener nofollow" className="mt-2 inline-flex min-h-11 items-center font-semibold text-foreground underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:decoration-foreground">
                      Read the examiner report
                    </a>
                  </section>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Marking a written paper: beside the mark scheme on a computer, a bar under it on a phone */}
        {marking && phone && (
          <MarkBar
            pkey={pkey}
            total={total}
            questions={markQuestions}
            at={markAt}
            onAt={(i) => {
              setMarkAt(i);
              setHelpOn(null);
              if (ms) openTab("ms", { question: markQuestions[i].n });
            }}
            hint={gradeHint}
            onSave={saveMark}
            onCancel={reset}
          />
        )}
        {marking && !phone && <MarkPanel pkey={pkey} total={total} questions={markQuestions} hint={gradeHint} onSave={saveMark} onCancel={reset} className="lg:h-[calc(100dvh-124px)] lg:min-h-[520px]" />}

        {practising && answer && (
          <aside className="hidden lg:block" aria-label="Answer sheet">
            <div className="pc-surface flex h-[calc(100dvh-124px)] min-h-[520px] flex-col rounded-card">
              <p className="flex items-baseline justify-between border-b border-hairline px-5 py-3.5 text-base font-semibold text-foreground">
                Answer sheet
                <span className="text-sm font-normal tabular-nums text-muted-foreground">
                  {answered}/{answerable}
                </span>
              </p>
              <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
                <Bubbles answers={answers} set={setAns} keyStr={answer} />
              </div>
              <div className="border-t border-hairline p-3">
                <button type="button" onClick={finish} className={cn(gold, "w-full")}>
                  Finish and mark
                </button>
              </div>
            </div>
          </aside>
        )}
      </div>
      )}

      {/* Practice or mark, under the viewer */}
      {mode === "view" && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {carryLabel && (
            <button type="button" onClick={carryOn} className={cn(gold, canRun && "max-sm:hidden")}>
              {carryLabel}
            </button>
          )}
          <button
            type="button"
            onClick={() => start()}
            // On a phone this row sits under the paper the whole time they read, so it stays quiet there.
            className={carryLabel ? ghost : cn(gold, "max-sm:border max-sm:border-hairline-strong max-sm:bg-transparent max-sm:text-foreground max-sm:hover:bg-white/[0.04]")}
          >
            {carryLabel ? (minutes ? `Start the clock again, ${minutes} min` : "Start the clock again") : minutes ? `Practise it timed, ${minutes} min` : "Practise it timed"}
          </button>
          {mine ? (
            <p className="flex items-center gap-3 text-sm tabular-nums text-muted-foreground">
              <span>
                <span className="font-semibold text-success">Done</span>
                {mine.s != null && mine.m ? `, ${mine.s}/${mine.m}` : ""}
                {mine.g ? `, grade ${mine.g}` : ""}
              </span>
              <button type="button" onClick={() => unmarkDone(pkey)} className="min-h-11 rounded-full px-2 font-semibold transition-colors duration-150 hover:text-foreground">
                Unmark
              </button>
            </p>
          ) : (
            <button
              type="button"
              onClick={() => {
                beginMark();
                toView();
              }}
              className="min-h-11 rounded-full px-3 text-sm font-semibold text-muted-foreground transition-colors duration-150 hover:text-foreground"
            >
              Log my mark
            </button>
          )}
          {answer && <span className="text-sm text-faint">Multiple choice: marked for you the moment you finish.</span>}
        </div>
      )}

      {/* Phone: answer sheet drawer, or a finish bar for written papers */}
      {practising && !running && (
        <div className="fixed inset-x-0 bottom-0 z-50 lg:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
          {answer && sheetOpen && (
            <div className="max-h-[60dvh] overflow-y-auto border-t border-hairline-strong bg-card-raised px-5 py-4">
              <Bubbles answers={answers} set={setAns} keyStr={answer} />
            </div>
          )}
          <div className="flex items-center gap-2 border-t border-hairline-strong bg-band-c px-4 py-3">
            {answer ? (
              <button type="button" onClick={() => setSheetOpen((o) => !o)} aria-expanded={sheetOpen} className={cn(ghost, "flex-1")}>
                {sheetOpen ? "Hide answer sheet" : `Answer sheet: ${answered}/${answerable}`}
              </button>
            ) : (
              <span className="flex-1 text-sm text-muted-foreground">Write your answers on paper.</span>
            )}
            <button type="button" onClick={finish} className={gold}>
              {answer ? "Mark it" : "Finish"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
