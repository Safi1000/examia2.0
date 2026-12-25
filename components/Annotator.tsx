"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Annotation, Annotations } from "@/types";
import { Icon } from "@/components/ui";
import { cn } from "@/lib/cn";
import { inkOutlinePath, isPenEraser, snapLine, type Pt } from "@/components/board/engine";
import { SaveNote } from "@/components/admin/SaveStatus";
import { useTablet } from "@/hooks/useTablet";

/**
 * Grader markup over submitted pages.
 *
 * Everything here is an image: a submitted PDF is stored as one image URL per
 * page (see `uploadPdfPages`), so one viewer covers photos and PDFs alike.
 * Shapes are stored in each image's own pixel coordinates and the overlay SVG
 * uses the natural size as its viewBox — markup lines up at any display size.
 */

/** Two inks, like a teacher's pens (Hamza, 9 Dec). Old markings in other colours still draw as they were. */
const COLORS = ["#ef4444", "#22c55e"];
/** Spoken names for the pen colours (a screen reader read the codes out). */
const COLOR_NAMES: Record<string, string> = { "#ef4444": "Red", "#22c55e": "Green" };
/** No highlighter and no separate line tool: hold the pen still to straighten a stroke. */
type Tool = "pen" | "tick" | "cross" | "mark" | "text" | "erase";
const TOOL_LABEL: Record<Tool, string> = { pen: "Pen", tick: "✓", cross: "✗", mark: "Marks", text: "Type", erase: "Rubber" };
const TOOL_NAME: Record<Tool, string> = { pen: "Pen", tick: "Tick", cross: "Cross", mark: "Marks", text: "Type a comment", erase: "Rubber" };
/** One thickness button that steps through three widths, instead of a slider. */
const SIZES = [1, 1.75, 2.5];
const SIZE_NAMES = ["thin", "medium", "thick"];

/** Same feel as the whiteboard: hold the pen still to straighten a stroke. */
const HOLD_MS = 480;
const HOLD_STILL_PX = 4;
const MIN_HOLD_PATH_PX = 28;
/** Fingers stay locked out this long after the pen was last near the screen. */
const PALM_LOCK_MS = 350;
/**
 * A device that marked with a pen in the last two weeks is remembered, so a
 * finger only scrolls from the moment the pen view opens. Before, the memory
 * started empty on every open and the first finger drag drew a line.
 */
const PEN_KEY = "annot_pen_seen";
const PEN_REMEMBER_MS = 14 * 86_400_000;
function penRemembered() {
  try {
    return Date.now() - Number(localStorage.getItem(PEN_KEY) ?? 0) < PEN_REMEMBER_MS;
  } catch {
    return false;
  }
}
function rememberPen() {
  try {
    localStorage.setItem(PEN_KEY, String(Date.now()));
  } catch {}
}
/** The last tool, colour, size, stamp value and page size on this device: the pen view opens where you left it. */
const TOOLS_KEY = "annot_tools";
const TOOL_LIST: Tool[] = ["pen", "tick", "cross", "mark", "text", "erase"];
const ZOOMS = [1, 1.5, 2];
function keptTools(): { tool: Tool; color: string; size: number; markValue: number; zoom: number } {
  const out = { tool: "pen" as Tool, color: COLORS[0], size: 1, markValue: 1, zoom: 1 };
  try {
    const k = JSON.parse(localStorage.getItem(TOOLS_KEY) ?? "{}") as Record<string, unknown>;
    // The rubber and Type are never where a fresh opening starts: a first stroke would rub out,
    // or a first tap open a comment box, instead of mark.
    if (TOOL_LIST.includes(k.tool as Tool) && k.tool !== "erase" && k.tool !== "text") out.tool = k.tool as Tool;
    if (COLORS.includes(k.color as string)) out.color = k.color as string;
    if (typeof k.size === "number") out.size = SIZES.reduce((a, b) => (Math.abs(b - (k.size as number)) < Math.abs(a - (k.size as number)) ? b : a));
    if (typeof k.markValue === "number" && Number.isFinite(k.markValue) && k.markValue >= 0) out.markValue = Math.min(99, Math.round(k.markValue));
    if (ZOOMS.includes(k.zoom as number)) out.zoom = k.zoom as number;
  } catch {}
  return out;
}
type Stroke = Extract<Annotation, { t: "draw" }>;

const nid = () => Math.random().toString(36).slice(2, 10);

/**
 * Older markings were made with a blank strip to the right of each page (16% of
 * the width) and may have numbers written in it. That strip is gone (Hamza, 11
 * Dec): a page fills the width. Only a page with old marks out in the strip
 * keeps it, so nothing already written is cut off.
 */
const PAGE_FRACTION = 0.84;
function usesOldMargin(shapes: Annotation[], w: number) {
  if (!w) return false;
  const edge = w * 1.005;
  return shapes.some((s) => {
    if (s.t !== "draw") return s.x > edge;
    for (let i = 0; i < s.pts.length; i += 2) if (s.pts[i] > edge) return true;
    return false;
  });
}
/** Width of the marking surface in image pixels: the page, plus the old strip only where it is used. */
const surfaceW = (shapes: Annotation[], w: number) => (usesOldMargin(shapes, w) ? w / PAGE_FRACTION : w);

/** Flat [x, y, x, y, ...] in image pixels → an SVG polyline path. */
/** True for contacts that should not draw: a resting hand, or any finger once a
 *  stylus is in use. `width`/`height` are the contact patch in CSS pixels. */
function isPalm(e: React.PointerEvent, penSeen: boolean) {
  if (e.pointerType !== "touch") return false;
  if (penSeen) return true;
  return e.width > 40 || e.height > 40;
}

function Chevron({ up = false }: { up?: boolean }) {
  return (
    <svg viewBox="0 0 20 20" className={cn("h-5 w-5", up && "rotate-180")} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M5 8l5 5 5-5" />
    </svg>
  );
}

function pathFor(pts: number[]) {
  let d = "";
  for (let i = 0; i + 1 < pts.length; i += 2) d += `${i ? "L" : "M"}${pts[i]} ${pts[i + 1]} `;
  return d;
}

/**
 * Read-only markup layer.
 *
 * The viewBox spans the page (plus the old marking strip on pages that used it),
 * matching the editor.
 */
export function AnnotationLayer({ shapes, w, h }: { shapes: Annotation[]; w: number; h: number }) {
  if (!shapes.length || !w || !h) return null;
  return (
    <svg viewBox={`0 0 ${surfaceW(shapes, w)} ${h}`} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
      {shapes.map((s) => (
        <Shape key={s.id} s={s} />
      ))}
    </svg>
  );
}

function Shape({ s }: { s: Annotation }) {
  if (s.t === "mark") {
    return (
      <text x={s.x} y={s.y} fill={s.color} fontSize={s.size} fontWeight={700} textAnchor="middle">
        {s.value}
      </text>
    );
  }
  if (s.t === "text") {
    return (
      <text x={s.x} y={s.y} fill={s.color} fontSize={s.size} fontWeight={700}>
        {s.s}
      </text>
    );
  }
  if (s.p && !s.line) return <path d={inkOutlinePath(s.pts, s.p, s.w)} fill={s.color} />;
  return (
    <path
      d={pathFor(s.pts)}
      fill="none"
      stroke={s.color}
      strokeWidth={s.w}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeOpacity={s.w > 20 ? 0.35 : 1}
    />
  );
}

/** Distance from a point to a segment (for erasing straight lines). */
function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/**
 * Topmost shape under the pointer, or undefined.
 *
 * Erasing used to rely on the SVG hit-testing the stroke itself, which meant
 * having to land exactly on a hairline path — mostly a miss. Distance testing
 * against the stored points with a visible-radius tolerance is what makes the
 * eraser feel like an eraser.
 */
function shapeAt(shapes: Annotation[], x: number, y: number, tolerance: number) {
  for (let i = shapes.length - 1; i >= 0; i--) {
    const s = shapes[i];
    if (s.t === "draw") {
      const r = Math.max(s.w, tolerance);
      if (s.pts.length === 2 && Math.hypot(x - s.pts[0], y - s.pts[1]) <= r) return s;
      for (let j = 0; j + 3 < s.pts.length; j += 2) {
        if (segDist(x, y, s.pts[j], s.pts[j + 1], s.pts[j + 2], s.pts[j + 3]) <= r) return s;
      }
    } else {
      // Text sits on its baseline, so the box is above y. A mark is centred on
      // x, everything else starts there.
      const label = s.t === "mark" ? String(s.value) : s.s;
      const w = label.length * s.size * 0.6;
      const left = s.t === "mark" ? s.x - w / 2 : s.x;
      if (x >= left - tolerance && x <= left + w + tolerance && y >= s.y - s.size && y <= s.y + s.size * 0.3) return s;
    }
  }
  return undefined;
}

/** An image with its saved markup burnt on top; click to open the editor. */
export function AnnotatedImage({
  url,
  shapes,
  alt,
  className,
  onClick,
}: {
  url: string;
  shapes: Annotation[];
  alt: string;
  className?: string;
  onClick?: () => void;
}) {
  const [dim, setDim] = useState({ w: 0, h: 0 });
  const marked = usesOldMargin(shapes, dim.w);
  const inner = (
    <span className="relative block">
      <span className="flex">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt={alt}
          onLoad={(e) => setDim({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
          className={className}
          style={marked ? { width: `${PAGE_FRACTION * 100}%` } : undefined}
        />
        {/* The old marking strip, only on a page with old marks written in it. */}
        {marked && (
          <span
            className="shrink-0 border-l border-dashed border-border bg-[#fdfdfb]"
            style={{ width: `${(1 - PAGE_FRACTION) * 100}%` }}
            aria-hidden
          />
        )}
      </span>
      <AnnotationLayer shapes={shapes} w={dim.w} h={dim.h} />
    </span>
  );
  if (!onClick) return inner;
  return (
    <button type="button" onClick={onClick} className="block w-full text-left" aria-label={`Annotate ${alt}`}>
      {inner}
    </button>
  );
}

/**
 * Full-screen annotation editor over every page of one answer.
 *
 * Pages stack and scroll like a document viewer, each at the width of the
 * reading column rather than shrunk to fit the viewport height. Every change is
 * handed to `onChange`, which the caller debounces into the database — there is
 * no explicit save.
 */
export function AnnotatorModal({
  urls,
  startAt = 0,
  initial,
  onChange,
  onMarksTotal,
  onClose,
  readOnly = false,
  onReorder,
  inline = false,
  onSeen,
}: {
  urls: string[];
  /** Index of the page the grader clicked; it is scrolled into view on open. */
  startAt?: number;
  initial: Annotations;
  onChange: (url: string, shapes: Annotation[]) => void;
  /** Sum of the marks stamped in the margins whenever it changes, with the sum before and how many stamps are left. */
  onMarksTotal?: (total: number, before: number, stamps: number) => void;
  onClose?: () => void;
  /** Sits inside the page (the marking screen) instead of covering it: the pen is ready at once, nothing to open. */
  inline?: boolean;
  /** Pages (from 0) that have been on screen so far, as they are reached. */
  onSeen?: (pages: number[]) => void;
  /** A released result: the pages and markings can be looked at, not changed. */
  readOnly?: boolean;
  /** Put the pages in a new order (markings stay with their page). */
  onReorder?: (urls: string[]) => void;
}) {
  // Seeded once per mount — callers key the modal by answer.
  const [byUrl, setByUrl] = useState<Annotations>(initial);
  // The newest markup, ahead of the next render: an eraser dragged across several
  // marks commits several times before React catches up.
  const latest = useRef<Annotations>(initial);
  // Earlier versions of the pages, newest last, in the order the changes were
  // made: Undo brings back what was erased or cleared, and takes back the last
  // thing done whichever page is on screen. A ref, so a fast double tap steps
  // back exactly twice.
  const hist = useRef<Array<{ url: string; shapes: Annotation[] }>>([]);
  const [histLen, setHistLen] = useState(0);
  const [kept] = useState(keptTools);
  const [tool, setTool] = useState<Tool>(kept.tool);
  const [color, setColor] = useState(kept.color);
  const [size, setSize] = useState(kept.size);
  const [markValue, setMarkValue] = useState(kept.markValue);
  // Beside the question paper: how wide a page is drawn, kept for the next paper too.
  const [zoom, setZoom] = useState(kept.zoom);
  useEffect(() => {
    try {
      localStorage.setItem(TOOLS_KEY, JSON.stringify({ tool, color, size, markValue, zoom }));
    } catch {}
  }, [tool, color, size, markValue, zoom]);
  const [page, setPage] = useState(startAt);
  // Beside the question paper: whether a finger writes (only offered until a pen is used).
  const [finger, setFinger] = useState(false);
  const tablet = useTablet();
  // The S Pen's side button pressed in the air switches to the rubber and back, as on the whiteboard
  // (Android keeps strokes that start with the button held to itself; where they do arrive, holding rubs out).
  const air = useRef<{ held: boolean; at: number; contactAt: number; before: Tool | null; holdWorks: boolean }>({ held: false, at: 0, contactAt: 0, before: null, holdWorks: false });
  function onAir(held: boolean): boolean {
    const a = air.current, now = performance.now();
    if (held && !a.held && !a.holdWorks && now - a.contactAt > 60 && now - a.at > 90) {
      a.at = now;
      a.held = held;
      if (tool === "erase") {
        setTool(a.before ?? "pen");
        a.before = null;
      } else {
        a.before = tool;
        setTool("erase");
      }
      return true;
    }
    a.held = held;
    return false;
  }
  /** The pen touched the page, with its button held or not. */
  function onContact(rubbing: boolean) {
    const a = air.current;
    a.contactAt = performance.now();
    if (!rubbing) return;
    a.holdWorks = true;
    if (a.before && tool === "erase" && performance.now() - a.at < 4000) setTool(a.before);
    a.before = null;
  }
  const scrollRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  // Shared by every page: once the S Pen has touched any page, a palm on the
  // next page is already ignored instead of drawing its first mark.
  // Starts as "seen" on a device that used the pen recently (see PEN_KEY).
  const [penBefore] = useState(penRemembered);
  const pen = useRef({ seen: penBefore, nearAt: 0, kept: false });
  const penInfo = () => pen.current;
  const onPen = (touched: boolean) => {
    if (touched) {
      pen.current.seen = true;
      // Once per opening is enough to keep the two weeks running.
      if (!pen.current.kept) rememberPen();
      pen.current.kept = true;
    }
    pen.current.nearAt = Date.now();
  };
  // Until the grader scrolls or touches anything, the page they opened stays put
  // while the pages above it finish loading (otherwise they push it down).
  const settled = useRef(false);

  // Esc + scroll lock. onClose is read through a ref so a new inline handler
  // from the parent can't re-run this effect mid-drag.
  const onCloseRef = useRef(onClose);
  const onSeenRef = useRef(onSeen);
  // Ctrl or Cmd + Z reads the newest undo through this (the key listener is set once).
  const undoRef = useRef<() => void>(() => {});
  // Undo held down clears the page on screen (see the Undo button).
  const undoHold = useRef<{ timer: ReturnType<typeof setTimeout> | null; fired: boolean }>({ timer: null, fired: false });
  useEffect(() => {
    onCloseRef.current = onClose;
    onSeenRef.current = onSeen;
  }, [onClose, onSeen]);
  useEffect(() => {
    // Focus moves into the editor and back to what opened it on close.
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!inline) dialogRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current?.();
      // Ctrl or Cmd + Z: undo the last change (a box being typed in keeps its own undo).
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "z" && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        e.preventDefault();
        undoRef.current();
      }
    };
    document.addEventListener("keydown", onKey);
    if (inline) return () => document.removeEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [inline]);

  /** Pages whose top has come into view count as seen. */
  const reportSeen = () => {
    const el = scrollRef.current;
    if (!el || !onSeenRef.current) return;
    const edge = el.getBoundingClientRect().top + el.clientHeight * 0.7;
    const end = el.scrollTop > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 2;
    const seen: number[] = [];
    el.querySelectorAll<HTMLElement>("[data-page]").forEach((w, i) => {
      if (w.querySelector("svg[data-ink]") && (end || w.getBoundingClientRect().top <= edge)) seen.push(i);
    });
    if (seen.length) onSeenRef.current(seen);
  };

  // The page counter, the arrows, Undo and Clear follow the page on screen, not
  // only the last page touched: scrolling to page 3 and pressing Clear clears page 3.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const mark = el.getBoundingClientRect().top + el.clientHeight * 0.35;
        const pages = el.querySelectorAll<HTMLElement>("[data-page]");
        let p = 0;
        pages.forEach((w, i) => {
          if (w.getBoundingClientRect().top <= mark) p = i;
        });
        // At the very bottom the last page counts, even when it is too short to climb that high.
        if (el.scrollTop > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 2) p = pages.length - 1;
        setPage(p);
        reportSeen();
      });
    };
    const settle = () => {
      settled.current = true;
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    // Only the grader's own hand counts as moving on, not the scroll made for them.
    el.addEventListener("pointerdown", settle, { passive: true });
    el.addEventListener("wheel", settle, { passive: true });
    el.addEventListener("touchstart", settle, { passive: true });
    el.addEventListener("keydown", settle);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("pointerdown", settle);
      el.removeEventListener("wheel", settle);
      el.removeEventListener("touchstart", settle);
      el.removeEventListener("keydown", settle);
    };
  }, []);

  if (typeof document === "undefined") return null;

  /** Save a page's new markup. `undoing` steps back without recording a new step. */
  function commit(url: string, shapes: Annotation[], undoing = false) {
    const prevAll = latest.current;
    const before = prevAll[url] ?? [];
    const next = { ...prevAll, [url]: shapes };
    latest.current = next;
    setByUrl(next);
    if (!undoing) {
      hist.current = [...hist.current, { url, shapes: before }].slice(-200);
      setHistLen(hist.current.length);
    }
    onChange(url, shapes);
    // The marks written in the margin add up to a score: hand the caller the
    // total (and the total before) so nobody adds them up by hand. Only when
    // the stamps themselves change; the caller decides whether it fills the
    // score, so a stamp never silently replaces a typed one.
    if (onMarksTotal) {
      const stamps = (list: Annotation[]) => list.filter((a): a is Extract<Annotation, { t: "mark" }> => a.t === "mark");
      const sum = (list: Annotation[]) => stamps(list).reduce((n, m) => n + m.value, 0);
      const beforeAll = Object.values(prevAll).flat();
      const after = Object.values(next).flat();
      if (stamps(beforeAll).length !== stamps(after).length || sum(beforeAll) !== sum(after)) onMarksTotal(sum(after), sum(beforeAll), stamps(after).length);
    }
  }

  const current = urls[page] ?? urls[0];
  const currentShapes = byUrl[current] ?? [];
  /** Takes back the last change made, on whichever page it was (and shows that page). */
  function undo() {
    const last = hist.current[hist.current.length - 1];
    if (!last) return;
    hist.current = hist.current.slice(0, -1);
    setHistLen(hist.current.length);
    commit(last.url, last.shapes, true);
    const at = urls.indexOf(last.url);
    if (at >= 0 && at !== page) goto(at);
  }
  undoRef.current = readOnly ? () => {} : undo;

  function goto(i: number) {
    const clamped = Math.max(0, Math.min(urls.length - 1, i));
    setPage(clamped);
    settled.current = true;
    scrollRef.current?.querySelector(`[data-page="${clamped}"]`)?.scrollIntoView({ block: "start" });
  }

  /** A page finished loading: keep the opened page in place until the grader moves. */
  function onPageLoad(i: number) {
    if (inline) return void requestAnimationFrame(reportSeen);
    if (settled.current || i > startAt) return;
    scrollRef.current?.querySelector(`[data-page="${startAt}"]`)?.scrollIntoView({ block: "start" });
  }

  /** Swap a page with its neighbour; the page stays in view. */
  function move(i: number, by: -1 | 1) {
    const j = i + by;
    if (!onReorder || j < 0 || j >= urls.length) return;
    const next = [...urls];
    [next[i], next[j]] = [next[j], next[i]];
    onReorder(next);
    setPage(j);
    settled.current = true;
    requestAnimationFrame(() => scrollRef.current?.querySelector(`[data-page="${j}"]`)?.scrollIntoView({ block: "nearest" }));
  }

  // Undo: a tap takes back the last thing done; holding it clears the page on
  // screen (and Undo brings that back too).
  const undoDown = () => {
    undoHold.current.fired = false;
    if (undoHold.current.timer) clearTimeout(undoHold.current.timer);
    undoHold.current.timer = setTimeout(() => {
      undoHold.current.timer = null;
      if (!currentShapes.length) return;
      undoHold.current.fired = true;
      commit(current, []);
      try {
        navigator.vibrate?.(15);
      } catch {}
    }, 650);
  };
  const undoUp = () => {
    if (undoHold.current.timer) clearTimeout(undoHold.current.timer);
    undoHold.current.timer = null;
  };

  const sizeAt = Math.max(0, SIZES.indexOf(size));
  const railBtn = "flex h-11 shrink-0 items-center justify-center rounded-full border text-sm font-semibold transition-[background-color,border-color,color] duration-150 sm:h-12 sm:w-full";
  const tools = (
    <>
      {TOOL_LIST.map((t) => (
        <div key={t} className="contents">
          <button
            type="button"
            onClick={() => setTool(t)}
            aria-pressed={tool === t}
            aria-label={TOOL_NAME[t]}
            className={cn(
              railBtn,
              "px-3.5 sm:px-0",
              t === "tick" || t === "cross" ? "text-lg" : "",
              tool === t ? "border-white/[0.16] bg-white/[0.09] text-ink" : "border-border bg-transparent text-ink-3 hover:border-border-strong hover:text-ink",
              t === "tick" && tool !== t && "text-success",
              t === "cross" && tool !== t && "text-error",
            )}
          >
            {TOOL_LABEL[t]}
          </button>
          {/* Marks: up and down beside the tool, no keyboard. Tap the paper to stamp. */}
          {t === "mark" && tool === "mark" && (
            <div className="flex shrink-0 items-center gap-1 sm:flex-col-reverse" role="group" aria-label="Marks to stamp">
              <button type="button" onClick={() => setMarkValue((v) => Math.max(0, v - 1))} disabled={markValue <= 0} aria-label="One mark less" className="flex h-11 w-11 items-center justify-center rounded-full border border-border-strong text-ink-2 transition-colors duration-150 hover:text-ink disabled:opacity-30 sm:w-full">
                <Chevron />
              </button>
              <span className="min-w-8 text-center text-lg font-semibold tabular-nums text-ink" aria-live="polite">{markValue}</span>
              <button type="button" onClick={() => setMarkValue((v) => Math.min(99, v + 1))} aria-label="One mark more" className="flex h-11 w-11 items-center justify-center rounded-full border border-border-strong text-ink-2 transition-colors duration-150 hover:text-ink sm:w-full">
                <Chevron up />
              </button>
            </div>
          )}
        </div>
      ))}
      <div className="flex shrink-0 items-center gap-2 sm:mt-2 sm:flex-col">
        {COLORS.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setColor(c)}
            aria-label={`${COLOR_NAMES[c]} ink`}
            aria-pressed={color === c}
            className={cn("h-11 w-11 shrink-0 rounded-full border-2 transition-shadow duration-150", color === c ? "border-ink ring-2 ring-ink/60 ring-offset-2 ring-offset-surface" : "border-border")}
            style={{ background: c }}
          />
        ))}
      </div>
      <button
        type="button"
        onClick={() => setSize(SIZES[(sizeAt + 1) % SIZES.length])}
        aria-label={`Thickness: ${SIZE_NAMES[sizeAt]}. Tap to change`}
        title="Thickness"
        className={cn(railBtn, "w-11 border-border text-ink-2 hover:border-border-strong hover:text-ink")}
      >
        <span className="block w-5 rounded-full" style={{ height: 2 + sizeAt * 2.5, background: color }} />
      </button>
      <button
        type="button"
        onClick={() => {
          // The click that ends a hold is not also an undo (only that one click).
          if (undoHold.current.fired) {
            undoHold.current.fired = false;
            return;
          }
          undo();
        }}
        onPointerDown={undoDown}
        onPointerUp={undoUp}
        onPointerLeave={undoUp}
        onPointerCancel={undoUp}
        disabled={!histLen && !currentShapes.length}
        aria-label={urls.length > 1 ? `Undo. Hold to clear page ${page + 1}` : "Undo. Hold to clear the page"}
        title="Tap to undo. Hold to clear this page."
        className={cn(railBtn, "border-border px-3.5 text-ink-2 hover:border-border-strong hover:text-ink disabled:opacity-40 sm:mt-auto sm:px-0")}
      >
        Undo
      </button>
    </>
  );

  const pages = (
          <div className={cn("mx-auto flex w-full flex-col", inline ? "gap-3" : "max-w-5xl gap-6")} style={inline && zoom > 1 ? { width: `${zoom * 100}%` } : undefined}>
            {urls.map((u, i) => (
              <div key={u} data-page={i} onPointerDown={() => setPage(i)}>
                {urls.length > 1 && !inline && (
                  <div className="mb-1.5 flex items-center gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-ink-3">Page {i + 1} of {urls.length}</p>
                    {/* A student's pages in the wrong order: move this one up or down. Its markings go with it. */}
                    {onReorder && !readOnly && (
                      <span className="ml-auto flex items-center gap-1.5">
                        <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move page ${i + 1} up`} className="flex h-11 w-11 items-center justify-center rounded-full border border-border text-ink-2 transition-colors duration-150 hover:border-border-strong hover:text-ink disabled:opacity-30">
                          <Chevron up />
                        </button>
                        <button type="button" onClick={() => move(i, 1)} disabled={i === urls.length - 1} aria-label={`Move page ${i + 1} down`} className="flex h-11 w-11 items-center justify-center rounded-full border border-border text-ink-2 transition-colors duration-150 hover:border-border-strong hover:text-ink disabled:opacity-30">
                          <Chevron />
                        </button>
                      </span>
                    )}
                  </div>
                )}
                <EditablePage
                  url={u}
                  alt={`Page ${i + 1}`}
                  shapes={byUrl[u] ?? []}
                  tool={tool}
                  color={color}
                  size={size}
                  markValue={markValue}
                  scrollIntoViewOnLoad={!inline && i === startAt}
                  // The opened page and its neighbours load now; the rest as they come near.
                  eager={Math.abs(i - startAt) <= 1}
                  penInfo={penInfo}
                  onPen={onPen}
                  onAir={onAir}
                  onContact={onContact}
                  fingerDraws={!inline || finger}
                  readOnly={readOnly}
                  onLoaded={() => onPageLoad(i)}
                  onCommit={(shapes) => commit(u, shapes)}
                />
              </div>
            ))}
          </div>
  );

  if (inline) {
    const small = "flex h-11 min-w-11 shrink-0 items-center justify-center rounded-full px-3 text-sm font-semibold transition-colors duration-150 disabled:opacity-40";
    const toolBtn = (t: Tool) => (
      <button key={t} type="button" aria-pressed={tool === t} aria-label={TOOL_NAME[t]} onClick={() => { air.current.before = null; setTool(t); }} className={cn(small, t === "tick" ? "text-lg text-success" : t === "cross" ? "text-lg text-error" : tool === t ? "text-ink" : "text-ink-2", tool === t ? "bg-white/[0.14]" : "hover:bg-white/[0.06]")}>
        {TOOL_LABEL[t]}
      </button>
    );
    const view = (
      <>
        <button type="button" onClick={() => setZoom(zoom >= 2 ? 1 : zoom + 0.5)} aria-label={`Page size ${zoom * 100}%. Tap to change`} className={cn(small, "ml-auto tabular-nums text-ink-2 hover:bg-white/[0.06]")}>{zoom * 100}%</button>
        {urls.length > 1 && <span className="shrink-0 px-2 text-sm tabular-nums text-ink-3">{page + 1} of {urls.length}</span>}
      </>
    );
    return (
      <div className="flex h-full min-h-0 select-none flex-col [-webkit-touch-callout:none]" onContextMenu={(e) => e.preventDefault()}>
        <div className={cn("shrink-0 px-2 py-1.5", tablet ? "flow-root" : "flex items-center")}>
          {tablet && <div className="float-right flex h-11 items-center">{view}</div>}
          {!readOnly && (
            // On the tablet the tools go on to a second line when the answer is too narrow for one, in whole groups.
            <div className={tablet ? "[&>*]:mr-0.5 [&>*]:inline-flex [&>*]:align-top" : "flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto [scrollbar-width:none]"}>
              {/* The rubber right beside the pen, so it is there however narrow the pane is. */}
              {(["pen", "erase", "tick", "cross", "text"] as Tool[]).map(toolBtn)}
              {onMarksTotal && (
                <span className="flex shrink-0 items-center gap-0.5">
                  {toolBtn("mark")}
                  {tool === "mark" && (
                    <span className="flex shrink-0 items-center" role="group" aria-label="Marks to stamp">
                      <button type="button" onClick={() => setMarkValue((v) => Math.max(0, v - 1))} disabled={markValue <= 0} aria-label="One mark less" className={small}><Chevron /></button>
                      <span className="min-w-6 text-center font-semibold tabular-nums text-ink" aria-live="polite">{markValue}</span>
                      <button type="button" onClick={() => setMarkValue((v) => Math.min(99, v + 1))} aria-label="One mark more" className={small}><Chevron up /></button>
                    </span>
                  )}
                </span>
              )}
              <span className="flex shrink-0 items-center gap-0.5">
                {COLORS.map((c) => (
                  <button key={c} type="button" onClick={() => setColor(c)} aria-label={`${COLOR_NAMES[c]} ink`} aria-pressed={color === c} className="flex h-11 w-9 shrink-0 items-center justify-center">
                    <span className={cn("h-6 w-6 rounded-full", color === c && "ring-2 ring-ink ring-offset-2 ring-offset-paper")} style={{ background: c }} />
                  </button>
                ))}
                <button type="button" onClick={() => setSize(SIZES[(sizeAt + 1) % SIZES.length])} aria-label={`Thickness: ${SIZE_NAMES[sizeAt]}. Tap to change`} className={small}>
                  <span className="block w-5 rounded-full" style={{ height: 2 + sizeAt * 2.5, background: color }} />
                </button>
                <button type="button" onClick={undo} disabled={!histLen} className={cn(small, "text-ink-2 hover:bg-white/[0.06]")}>Undo</button>
              </span>
              {!penBefore && <button type="button" aria-pressed={finger} onClick={() => setFinger(!finger)} className={cn(small, "text-ink-2 [@media(pointer:fine)]:hidden", finger && "bg-white/[0.14] text-ink")}>Finger writes</button>}
            </div>
          )}
          {!tablet && view}
        </div>
        <div ref={scrollRef} data-annot-scroll className="min-h-0 flex-1 overflow-auto overscroll-contain bg-surface-2/40 p-2">
          {pages}
        </div>
      </div>
    );
  }

  return createPortal(
    /* onContextMenu: a long press on a tablet otherwise pops the browser's
       copy / paste / back callout in the middle of marking. */
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex select-none flex-col bg-paper outline-none [-webkit-touch-callout:none]"
      role="dialog"
      aria-modal="true"
      aria-label="Annotate answer"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* The top bar: pages, saving and Close. On a phone the tools sit here
          too; on a tablet or laptop they stand in a rail on the left, away from
          the writing hand. */}
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border bg-surface pb-2 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pt-[max(0.5rem,env(safe-area-inset-top))]">
        {readOnly ? (
          <p className="py-2 text-sm text-ink-2">Look only: this result is already out.</p>
        ) : (
          <div className="order-last flex w-full flex-wrap items-center gap-2 sm:hidden">{tools}</div>
        )}
        <div className="ml-auto flex items-center gap-2">
          {urls.length > 1 && (
            <div className="flex shrink-0 items-center gap-1.5 text-sm text-ink-2">
              <button onClick={() => goto(page - 1)} disabled={page === 0} className="h-11 w-11 rounded-full border border-border-strong text-lg transition-colors duration-150 hover:bg-surface-2 hover:text-ink disabled:opacity-40" aria-label="Previous page">‹</button>
              <span className="tabular-nums">{page + 1} / {urls.length}</span>
              <button onClick={() => goto(page + 1)} disabled={page === urls.length - 1} className="h-11 w-11 rounded-full border border-border-strong text-lg transition-colors duration-150 hover:bg-surface-2 hover:text-ink disabled:opacity-40" aria-label="Next page">›</button>
            </div>
          )}
          {/* What is really happening to the saves, not a fixed "Saved automatically". */}
          {!readOnly && <SaveNote />}
          <button onClick={onClose} aria-label="Close annotator" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-3 transition-colors duration-150 hover:bg-surface-2 hover:text-ink">
            <Icon.Close className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        {!readOnly && (
          <div className="hidden w-[5.5rem] shrink-0 flex-col items-stretch gap-2 overflow-y-auto border-r border-border bg-surface px-2 py-3 pl-[max(0.5rem,env(safe-area-inset-left))] sm:flex">
            {tools}
          </div>
        )}
        <div ref={scrollRef} data-annot-scroll className="flex-1 overflow-y-auto bg-surface-2/40 px-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-4 sm:pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:pt-6">
          {pages}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** One annotatable page. Owns its own natural size and in-progress stroke. */
function EditablePage({
  url,
  alt,
  shapes,
  tool,
  color,
  size,
  markValue,
  scrollIntoViewOnLoad,
  eager = true,
  penInfo,
  onPen,
  onAir,
  onContact,
  fingerDraws,
  readOnly = false,
  onLoaded,
  onCommit,
}: {
  url: string;
  alt: string;
  shapes: Annotation[];
  tool: Tool;
  color: string;
  size: number;
  markValue: number;
  scrollIntoViewOnLoad?: boolean;
  eager?: boolean;
  /** Pen seen and last near the screen, shared across pages (see the modal). */
  penInfo: () => { seen: boolean; nearAt: number };
  /** The pen touched (true) or hovered near (false) the screen. */
  onPen: (touched: boolean) => void;
  /** The pen's button while it hovers. True when the tool just changed. */
  onAir: (held: boolean) => boolean;
  onContact: (rubbing: boolean) => void;
  /** Without a pen: a finger writes (true), or scrolls and only taps put down a tick, cross or comment. */
  fingerDraws: boolean;
  /** Nothing draws; the page scrolls like any page. */
  readOnly?: boolean;
  onLoaded?: () => void;
  onCommit: (shapes: Annotation[]) => void;
}) {
  const [dim, setDim] = useState({ w: 0, h: 0 });
  const svgRef = useRef<SVGSVGElement>(null);
  const liveRef = useRef<SVGPathElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const drawing = useRef<Stroke | null>(null);
  const erasing = useRef(false);
  // The pointer that started the stroke. A palm landing mid-stroke fires its
  // own up / cancel, and answering that is what chopped lines in half.
  const activePointer = useRef<number | null>(null);
  // A finger drag, once a stylus has been seen: we scroll the page ourselves
  // because the surface has to keep touch-action: none for the pen's sake.
  const touchScroll = useRef<{ id: number; x: number; y: number; el: HTMLElement; moved: number; vy: number; at: number } | null>(null);
  const glide = useRef(0);
  useEffect(() => () => cancelAnimationFrame(glide.current), []);
  // Palm rejection: once a stylus has been seen (on any page), finger and palm
  // contacts stop drawing — on a tablet the hand resting on the page would
  // otherwise scribble over the answer. Touch still draws on devices with no pen.
  // Shapes the caller has not re-rendered yet, so a fast drag erasing several
  // marks does not keep testing against the stale list.
  const liveShapes = useRef(shapes);
  useEffect(() => {
    liveShapes.current = shapes;
  }, [shapes]);

  // The page fills the width. A page with old marks out in the old blank strip
  // keeps that strip (decided once, when the page loads, so it never jumps).
  const [oldMargin, setOldMargin] = useState(false);
  const canvasW = dim.w ? (oldMargin ? dim.w / PAGE_FRACTION : dim.w) : 0;
  // A comment being typed, where the pen tapped: image point and its place on screen.
  const [draft, setDraft] = useState<{ x: number; y: number; left: number; top: number; px: number } | null>(null);
  const draftRef = useRef<HTMLInputElement>(null);
  const draftOpen = useRef(false);
  useEffect(() => {
    draftOpen.current = !!draft;
    if (draft) draftRef.current?.focus({ preventScroll: true });
  }, [draft]);
  /** The typed comment goes on the page (an empty box leaves nothing). */
  function finishDraft() {
    const el = draftRef.current;
    const d = draft;
    if (!d || !draftOpen.current) return;
    draftOpen.current = false;
    setDraft(null);
    const text = el?.value.trim();
    if (text) add({ id: nid(), t: "text", color, x: d.x, y: d.y, size: (dim.w / 28) * size, s: text });
  }

  /** Client point → image pixel coordinates (may land in the margin strip). */
  function at(e: React.PointerEvent) {
    const r = svgRef.current!.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * canvasW,
      y: ((e.clientY - r.top) / r.height) * dim.h,
    };
  }

  /** Append a shape to the newest list we know of, not the last one rendered. */
  function add(s: Annotation) {
    const next = [...liveShapes.current, s];
    liveShapes.current = next;
    onCommit(next);
  }

  function eraseAt(x: number, y: number) {
    const list = liveShapes.current;
    const hit = shapeAt(list, x, y, (Math.max(dim.w, dim.h) / 260) * size * 2);
    if (!hit) return;
    const next = list.filter((s) => s.id !== hit.id);
    liveShapes.current = next;
    onCommit(next);
  }

  // Stroke width scales with the image so a pen stroke looks the same on a
  // phone photo and a 4000px scan.
  const strokeFor = () => (Math.max(dim.w, dim.h) / 260) * size;

  // Pressure per point for the stroke being drawn, and the "hold still to
  // straighten" timer — the same pen feel as the whiteboard.
  const pressures = useRef<number[]>([]);
  const straight = useRef(false);
  const hold = useRef<{ x: number; y: number; path: number; timer: ReturnType<typeof setTimeout> | null }>({ x: 0, y: 0, path: 0, timer: null });

  /** Image pixels per screen pixel, for screen-sized thresholds. */
  const pxScale = () => {
    const r = svgRef.current?.getBoundingClientRect();
    return r && r.width ? canvasW / r.width : 1;
  };

  /**
   * The in-progress stroke is painted by writing straight to one <path>, NOT
   * through state: a drag fires pointermove ~120x/s, and re-rendering every
   * committed shape that often is what makes the tab die on a big scan.
   * React hears about the stroke once, on pointerup.
   */
  function paintLive() {
    const d = drawing.current;
    const el = liveRef.current;
    if (!el) return;
    if (!d) {
      el.setAttribute("d", "");
      return;
    }
    if (d.p && !d.line) {
      // Pressure ink: a filled outline, exactly how it will be saved.
      el.setAttribute("d", inkOutlinePath(d.pts, d.p, d.w));
      el.setAttribute("fill", d.color);
      el.setAttribute("stroke", "none");
    } else {
      el.setAttribute("d", pathFor(d.pts));
      el.setAttribute("fill", "none");
      el.setAttribute("stroke", d.color);
    }
  }

  function clearHold() {
    if (hold.current.timer) clearTimeout(hold.current.timer);
    hold.current.timer = null;
  }

  /** Pen held still at the end of a stroke: it becomes a straight line (0/45/90° snap). */
  function armHold(cx: number, cy: number) {
    clearHold();
    hold.current.x = cx;
    hold.current.y = cy;
    hold.current.timer = setTimeout(() => {
      const d = drawing.current;
      if (!d || d.line || hold.current.path < MIN_HOLD_PATH_PX) return;
      const n = d.pts.length;
      const a: Pt = [d.pts[0], d.pts[1], 0.5];
      const b = snapLine(a, [d.pts[n - 2], d.pts[n - 1], 0.5]);
      d.pts = [a[0], a[1], b[0], b[1]];
      d.line = true;
      delete d.p;
      straight.current = true;
      try {
        navigator.vibrate?.(10);
      } catch {}
      paintLive();
    }, HOLD_MS);
  }

  function startErase(e: React.PointerEvent) {
    clearHold();
    drawing.current = null;
    paintLive();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    activePointer.current = e.pointerId;
    erasing.current = true;
    const p = at(e);
    eraseAt(p.x, p.y);
  }

  /** Tools that put one thing down where the page was tapped. */
  function stamp(active: Tool, e: React.PointerEvent): boolean {
    const p = at(e);
    if (active === "text") {
      // A small box right where the pen tapped, not a pop-up. Enter or a tap away puts it down.
      const r = wrapRef.current!.getBoundingClientRect();
      const px = ((dim.w / 28) * size * r.width) / canvasW;
      setDraft({ x: p.x, y: p.y, left: e.clientX - r.left, top: e.clientY - r.top - px, px });
      return true;
    }
    if (active === "mark") {
      add({ id: nid(), t: "mark", color, x: p.x, y: p.y, size: (dim.w / 22) * size, value: Math.max(0, markValue) });
      return true;
    }
    if (active === "tick" || active === "cross") {
      // One tap, one stamp — the two marks a script needs most.
      add({
        id: nid(),
        t: "text",
        color: active === "tick" ? "#22c55e" : "#ef4444",
        x: p.x,
        y: p.y,
        size: (dim.w / 20) * size,
        s: active === "tick" ? "✓" : "✗",
      });
      return true;
    }
    return false;
  }

  function down(e: React.PointerEvent) {
    if (!dim.w) return;
    cancelAnimationFrame(glide.current);
    if (e.pointerType === "pen") {
      onPen(true);
      onContact(isPenEraser(e));
    }
    // A comment still open: this tap puts it down (and does nothing else).
    if (draftOpen.current) {
      finishDraft();
      return;
    }
    // The same when the open comment is on another page: leaving its box puts it down, and no new one opens here.
    const typing = document.activeElement;
    if (typing instanceof HTMLInputElement && typing.closest("[data-annot-scroll]")) {
      typing.blur();
      return;
    }
    // Fingers scroll instead of drawing once the pen is in play. The browser
    // can't do it for us: touch-action has to stay `none` or Chrome steals a
    // slow downward pen stroke and scrolls with it instead.
    if (e.pointerType === "touch" && (penInfo().seen || !fingerDraws)) {
      if (touchScroll.current) return;
      // Not while the pen is down or hovering, and not for a resting hand —
      // otherwise the palm holding the tablet steady would drag the script.
      const penNear = Date.now() - penInfo().nearAt < PALM_LOCK_MS;
      if (activePointer.current === null && !penNear && !isPalm(e, false)) {
        const el = e.currentTarget.closest<HTMLElement>("[data-annot-scroll]");
        if (el) {
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {}
          touchScroll.current = { id: e.pointerId, x: e.clientX, y: e.clientY, el, moved: 0, vy: 0, at: performance.now() };
        }
      }
      return;
    }
    if (isPalm(e, penInfo().seen)) return;
    // Another pointer is already drawing — ignore this one rather than
    // restarting the stroke half way through.
    if (activePointer.current !== null) return;

    const p = at(e);
    // The S Pen's side button and an eraser end both mean "rub out",
    // whichever tool is selected.
    const active: Tool = isPenEraser(e) ? "erase" : tool;

    if (active === "erase") {
      startErase(e);
      return;
    }
    if (stamp(active, e)) return;
    if (active !== "pen") return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    activePointer.current = e.pointerId;
    straight.current = false;
    const pressure = e.pointerType === "pen" ? e.pressure || 0.5 : 0.5;
    // Pressure ink. Held still at the end, it straightens into a line.
    pressures.current = [pressure];
    drawing.current = { id: nid(), t: "draw", color, w: strokeFor(), pts: [p.x, p.y], p: pressures.current };
    hold.current.path = 0;
    armHold(e.clientX, e.clientY);
    paintLive();
  }

  function move(e: React.PointerEvent) {
    if (e.pointerType === "pen") {
      onPen(false);
      // The side button pressed in the air: rubber on, or back to the pen.
      if (!readOnly && activePointer.current === null && onAir(e.pressure === 0 && (e.buttons !== 0 || isPenEraser(e)))) return;
    }
    const ts = touchScroll.current;
    if (ts && ts.id === e.pointerId) {
      const dy = e.clientY - ts.y, now = performance.now();
      ts.moved += Math.hypot(e.clientX - ts.x, dy);
      ts.vy = ts.vy * 0.6 + (dy / Math.max(1, now - ts.at)) * 0.4;
      ts.el.scrollTop -= dy;
      ts.el.scrollLeft -= e.clientX - ts.x;
      ts.x = e.clientX;
      ts.y = e.clientY;
      ts.at = now;
      return;
    }
    if (activePointer.current !== e.pointerId) return;
    // Side button pressed after the pen touched down: erase from here on.
    if (!erasing.current && e.pointerType === "pen" && isPenEraser(e)) {
      startErase(e);
      return;
    }
    if (erasing.current) {
      const list = e.nativeEvent.getCoalescedEvents?.();
      for (const ev of list && list.length ? list : [e.nativeEvent]) {
        const r = svgRef.current!.getBoundingClientRect();
        eraseAt(((ev.clientX - r.left) / r.width) * canvasW, ((ev.clientY - r.top) / r.height) * dim.h);
      }
      return;
    }
    const d = drawing.current;
    if (!d) return;

    if (d.line) {
      const p = at(e);
      const b = snapLine([d.pts[0], d.pts[1], 0.5], [p.x, p.y, 0.5]);
      d.pts = [d.pts[0], d.pts[1], b[0], b[1]];
      paintLive();
      return;
    }

    // Every pen sample since the last frame: smoother curves on the S Pen.
    const r = svgRef.current!.getBoundingClientRect();
    const list = e.nativeEvent.getCoalescedEvents?.();
    const scale = pxScale();
    for (const ev of list && list.length ? list : [e.nativeEvent]) {
      const x = ((ev.clientX - r.left) / r.width) * canvasW;
      const y = ((ev.clientY - r.top) / r.height) * dim.h;
      const n = d.pts.length;
      const lx = d.pts[n - 2];
      const ly = d.pts[n - 1];
      const step = Math.hypot(x - lx, y - ly);
      // Drop points too close to show — bounds how long pts can grow.
      if (step < d.w / 8) continue;
      // Light smoothing steadies the line without lag.
      const sx = lx + (x - lx) * 0.55;
      const sy = ly + (y - ly) * 0.55;
      d.pts.push(sx, sy);
      if (d.p) d.p.push(e.pointerType === "pen" ? ev.pressure || 0.5 : 0.5);
      hold.current.path += step / scale;
    }
    if (d.p && Math.hypot(e.clientX - hold.current.x, e.clientY - hold.current.y) > HOLD_STILL_PX) armHold(e.clientX, e.clientY);
    paintLive();
  }

  /**
   * Ends the stroke — including on pointercancel, which the browser fires if it
   * decides mid-stroke that the gesture was a scroll. Keeping what was drawn so
   * far beats dropping the line on the floor.
   */
  function up(e: React.PointerEvent) {
    if (e.pointerType === "pen") onPen(false);
    const ts = touchScroll.current;
    if (ts?.id === e.pointerId) {
      touchScroll.current = null;
      // No pen on this device: a tap still puts down a tick, a cross or a comment.
      if (e.type === "pointerup" && ts.moved < 8 && !penInfo().seen) stamp(tool, e);
      // The page keeps sliding a little after a flick, like any page.
      else if (performance.now() - ts.at < 60 && Math.abs(ts.vy) > 0.15) {
        let v = ts.vy, last = performance.now();
        const step = (t: number) => {
          const dt = Math.min(40, Math.max(0, t - last));
          last = t;
          ts.el.scrollTop -= v * dt;
          v *= Math.pow(0.996, dt);
          if (Math.abs(v) > 0.03) glide.current = requestAnimationFrame(step);
        };
        glide.current = requestAnimationFrame(step);
      }
      return;
    }
    if (activePointer.current !== e.pointerId) return;
    clearHold();
    activePointer.current = null;
    erasing.current = false;
    straight.current = false;
    const d = drawing.current;
    if (!d) return;
    drawing.current = null;
    paintLive();
    if (d.line && Math.hypot(d.pts[2] - d.pts[0], d.pts[3] - d.pts[1]) / pxScale() < 3) return;
    // Keep saved pressure data compact.
    if (d.p) d.p = d.p.map((v) => Math.round(v * 100) / 100);
    d.pts = d.pts.map((v) => Math.round(v * 10) / 10);
    // liveShapes, not the prop: two quick strokes land before the parent has
    // re-rendered, and the second would otherwise wipe out the first.
    add(d);
  }

  return (
    <div
      ref={wrapRef}
      className="relative select-none overflow-hidden rounded-lg border border-border bg-surface shadow-[var(--shadow-sm)] [-webkit-touch-callout:none]"
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="flex">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt={alt}
          draggable={false}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          onLoad={(e) => {
            setOldMargin(usesOldMargin(liveShapes.current, e.currentTarget.naturalWidth));
            setDim({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight });
            if (scrollIntoViewOnLoad) wrapRef.current?.scrollIntoView({ block: "start" });
            onLoaded?.();
          }}
          className="block w-full select-none"
          style={oldMargin ? { width: `${PAGE_FRACTION * 100}%` } : undefined}
        />
        {/* The old marking strip, only on a page with old marks written in it. */}
        {oldMargin && (
          <div
            className="shrink-0 border-l border-dashed border-border bg-[#fdfdfb]"
            style={{ width: `${(1 - PAGE_FRACTION) * 100}%` }}
            aria-hidden
          />
        )}
      </div>
      {dim.w === 0 && (
        // A page-shaped space while it loads, so a page arriving late moves the others less.
        <p className="flex aspect-[3/4] items-center justify-center px-3 text-center text-sm text-ink-3">Loading page…</p>
      )}
      {dim.w > 0 && (
        <svg
          ref={svgRef}
          data-ink
          viewBox={`0 0 ${canvasW} ${dim.h}`}
          className={cn(
            "absolute inset-0 h-full w-full",
            readOnly ? "pointer-events-none" : "touch-none",
            !readOnly && (tool === "erase" ? "cursor-pointer" : "cursor-crosshair"),
          )}
          // The browser's own mousedown after the tap would take the focus back and close the comment box at once.
          onMouseDown={tool === "text" ? (e) => e.preventDefault() : undefined}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        >
          {shapes.map((s) => (
            <Shape key={s.id} s={s} />
          ))}
          <path
            ref={liveRef}
            fill="none"
            stroke={color}
            strokeWidth={strokeFor()}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
      {draft && (
        <input
          ref={draftRef}
          type="text"
          enterKeyHint="done"
          aria-label="Comment"
          placeholder="Comment"
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              finishDraft();
            } else if (e.key === "Escape") {
              e.stopPropagation();
              draftOpen.current = false;
              setDraft(null);
            }
          }}
          onBlur={finishDraft}
          className="absolute z-10 min-w-40 rounded-md border border-border-strong bg-white/90 px-1.5 py-0.5 font-bold shadow-[var(--shadow-sm)] outline-none placeholder:font-normal placeholder:text-black/35"
          style={{ left: draft.left, top: Math.max(0, draft.top), fontSize: Math.max(16, draft.px), color, lineHeight: 1.2 }}
        />
      )}
    </div>
  );
}
