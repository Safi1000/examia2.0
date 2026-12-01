"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

// Every open dialog, oldest first. Only the one on top answers Escape and
// holds the Tab key, so a confirm box opened over a form closes on its own.
const openDialogs: object[] = [];

// The page scroll lock is counted, not saved and restored per dialog: two
// dialogs closing in the "wrong" order used to leave the page stuck unscrollable.
let scrollLocks = 0;
let overflowBefore = "";
function lockScroll() {
  if (scrollLocks === 0) {
    overflowBefore = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
  scrollLocks += 1;
}
function unlockScroll() {
  scrollLocks = Math.max(0, scrollLocks - 1);
  if (scrollLocks === 0) document.body.style.overflow = overflowBefore;
}

// The last few focused elements. A field with autoFocus inside the dialog takes
// focus before the dialog's effect runs, so "what had focus when it opened" has
// to be looked up here, or focus could never go back to the opening button.
// Clicks and key presses are noted too, since focus events do not fire while
// the window itself is not focused.
const recentFocus: HTMLElement[] = [];
function remember(el: EventTarget | Element | null) {
  if (!(el instanceof HTMLElement) || recentFocus[recentFocus.length - 1] === el) return;
  recentFocus.push(el);
  if (recentFocus.length > 5) recentFocus.shift();
}
if (typeof document !== "undefined") {
  document.addEventListener("focusin", (e) => remember(e.target), true);
  document.addEventListener("click", () => remember(document.activeElement), true);
  document.addEventListener("keydown", () => remember(document.activeElement), true);
}
function openerOutside(panel: HTMLElement | null): HTMLElement | null {
  const active = document.activeElement;
  if (active instanceof HTMLElement && !panel?.contains(active)) return active;
  for (let i = recentFocus.length - 1; i >= 0; i--) {
    const el = recentFocus[i];
    if (el.isConnected && !panel?.contains(el)) return el;
  }
  return null;
}

/**
 * Accessible dialog: Esc + backdrop close, focus moves in and stays in, scroll
 * locked. Near-full-screen on phones, centered card on larger screens.
 *
 * Motion: it leaves the way it came (the sheet slides back down, the card
 * settles away) and, on phones, the sheet can be dragged down by its top to
 * close. It follows the finger, resists when pulled up, and springs back if
 * let go early.
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: "sm" | "md" | "lg";
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const descId = useId();

  // Stays on screen for a moment after `open` turns false, so the way out can play.
  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);
  if (open && (!mounted || closing)) {
    setMounted(true);
    setClosing(false);
  }
  if (!open && mounted && !closing) setClosing(true);
  const closingRef = useRef(false);
  useEffect(() => {
    closingRef.current = closing;
    if (!closing) return;
    const t = window.setTimeout(() => {
      setMounted(false);
      setClosing(false);
    }, 300);
    return () => window.clearTimeout(t);
  }, [closing]);
  // A drag leaves the sheet held where the finger let go; the way out starts from there.
  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!closing || !panel) return;
    panel.style.animation = "";
    panel.style.transform = "";
    panel.style.transition = "";
  }, [closing]);

  // Drag to close (phones, touch or pen only).
  const drag = useRef<{ y: number; t: number; dy: number } | null>(null);
  const onDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" || !window.matchMedia("(max-width: 639px)").matches) return;
    if ((e.target as HTMLElement).closest("button,a,input,select,textarea")) return;
    const panel = panelRef.current;
    if (!panel) return;
    drag.current = { y: e.clientY, t: e.timeStamp, dy: 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
    panel.style.animation = "none";
    panel.style.transition = "none";
  };
  const onDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    const panel = panelRef.current;
    if (!d || !panel) return;
    let dy = e.clientY - d.y;
    if (dy < 0) dy = dy / 5; // pulled up: it resists
    d.dy = dy;
    panel.style.transform = `translateY(${dy}px)`;
    if (backdropRef.current) backdropRef.current.style.opacity = String(Math.max(0.35, 1 - Math.max(0, dy) / 520));
  };
  const onDragEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    const panel = panelRef.current;
    if (!d || !panel) return;
    drag.current = null;
    const speed = d.dy / Math.max(1, e.timeStamp - d.t);
    const settle = () => {
      panel.style.transition = "transform 0.42s var(--ease-out)";
      panel.style.transform = "";
      if (backdropRef.current) backdropRef.current.style.opacity = "";
    };
    if (d.dy > 110 || (d.dy > 36 && speed > 0.5)) {
      panel.style.setProperty("--sheet-from", `${Math.round(d.dy)}px`);
      onCloseRef.current();
      // If the page chose not to close (unsaved work), the sheet comes back up.
      window.setTimeout(() => {
        if (!closingRef.current && panel.isConnected) settle();
      }, 380);
    } else {
      settle();
    }
  };

  // Keep the latest onClose without making it an effect dependency — otherwise
  // a new inline onClose each parent render would re-run the effect and steal
  // focus back to the panel on every keystroke in a field inside the modal.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const token = {};
    openDialogs.push(token);
    const onTop = () => openDialogs[openDialogs.length - 1] === token;

    const onKey = (e: KeyboardEvent) => {
      if (!onTop()) return;
      if (e.key === "Escape") {
        // Something inside (a menu, a picker) may have used Escape for itself.
        if (!e.defaultPrevented) onCloseRef.current();
        return;
      }
      // Tab stays inside the dialog, and focus goes back where it was on close.
      const panel = panelRef.current;
      if (e.key !== "Tab" || !panel) return;
      const items = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (!panel.contains(active)) {
        // Focus ended up behind the dialog (the focused button went away, or a
        // message outside was tapped): bring it back in.
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (e.shiftKey && (active === first || active === panel)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };

    const panel = panelRef.current;
    const opener = openerOutside(panel);
    document.addEventListener("keydown", onKey);
    lockScroll();
    // A field inside that asked for focus (autoFocus) keeps it.
    if (panel && !panel.contains(document.activeElement)) panel.focus({ preventScroll: true });
    return () => {
      document.removeEventListener("keydown", onKey);
      const at = openDialogs.indexOf(token);
      if (at !== -1) openDialogs.splice(at, 1);
      unlockScroll();
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [open]);

  if (!mounted || typeof document === "undefined") return null;

  const sizeClass = { sm: "sm:max-w-sm", md: "sm:max-w-lg", lg: "sm:max-w-2xl" }[size];

  return createPortal(
    <div
      className={cn("fixed inset-0 z-50 flex items-end justify-center sm:items-center", closing && "pointer-events-none")}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      aria-describedby={description ? descId : undefined}
    >
      <div
        ref={backdropRef}
        className={cn("absolute inset-0 bg-black/60", closing ? "animate-fade-out" : "animate-fade-in")}
        onClick={onClose}
        aria-hidden
      />
      <div
        ref={panelRef}
        tabIndex={-1}
        className={cn(
          "relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-xl border border-border bg-surface shadow-[var(--shadow-lg)] outline-none",
          // Solid on every screen size (no glass).
          // Phones: a sheet that rises from the bottom. Wider: a card that settles in place.
          closing ? "max-sm:animate-sheet-down sm:animate-scale-out" : "max-sm:animate-sheet-up sm:animate-scale-in",
          "sm:max-h-[88dvh] sm:rounded-xl",
          sizeClass,
        )}
      >
        <div
          className="relative flex items-start justify-between gap-4 border-b border-border px-5 py-4 max-sm:touch-none max-sm:pt-6"
          onPointerDown={onDragStart}
          onPointerMove={onDragMove}
          onPointerUp={onDragEnd}
          onPointerCancel={onDragEnd}
        >
          {/* The handle: says this sheet can be pulled down (phones only). */}
          <span className="absolute left-1/2 top-2 h-1 w-9 -translate-x-1/2 rounded-full bg-border-strong sm:hidden" aria-hidden />
          <div className="min-w-0">
            <h2 className="break-words text-lg font-bold tracking-[-0.01em] text-ink">{title}</h2>
            {description && <p id={descId} className="mt-0.5 text-sm text-ink-2">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="-mr-2 -mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-3 transition-colors duration-150 hover:bg-surface-2 hover:text-ink active:bg-surface-2"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        {/* overscroll-contain: reaching the end of the dialog never drags the page behind it (iOS). */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border bg-paper/50 px-5 pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
