"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { track, type LevelName, type SubjectName } from "@/lib/landing";
import dynamic from "next/dynamic";

/** The booking calendar's code loads on the first tap of a Book button, not with every page (smaller first load). */
const loadFlow = () => import("./BookingFlow").then((m) => m.BookingFlow);
const BookingFlow = dynamic(loadFlow, {
  ssr: false,
  loading: () => <div className="min-h-[320px]" aria-busy="true" />,
});

type OpenArgs = { subject?: SubjectName; level?: LevelName; from: string };
/** Marks the history entry pushed while the booking sheet is open. */
const HISTORY_KEY = "htBooking";
const Ctx = createContext<{ open: (args: OpenArgs) => void } | null>(null);

/** Opens the booking calendar from any button on the public pages. */
export function useBooking() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("BookingProvider missing");
  return ctx;
}

export function BookingProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<OpenArgs | null>(null);
  // Bumped on every open so the flow starts fresh with the new pre-selection.
  const [run, setRun] = useState(0);
  const triggerRef = useRef<HTMLElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  const open = useCallback((args: OpenArgs) => {
    triggerRef.current = (document.activeElement as HTMLElement) ?? null;
    // A history entry for the open sheet, so the phone's back button closes it
    // instead of leaving the page. Same URL; Next keeps its own state on it.
    if (!window.history.state?.[HISTORY_KEY]) window.history.pushState({ [HISTORY_KEY]: true }, "");
    setState(args);
    setRun((n) => n + 1);
    track("book_open", { from: args.from });
  }, []);

  // A direct link (?book=1 or #book), for an Instagram bio, ad or WhatsApp status.
  useEffect(() => {
    const u = new URL(window.location.href);
    if (u.searchParams.get("book") !== "1" && u.hash !== "#book") return;
    const id = setTimeout(() => open({ from: "link" }), 0);
    return () => clearTimeout(id);
  }, [open]);

  const close = useCallback(() => {
    setState(null);
    setTimeout(() => triggerRef.current?.focus(), 0);
  }, []);

  // The close button, Escape and the backdrop step back past the sheet's own
  // history entry (the popstate listener below then closes it), so a later
  // back press is not swallowed by a stale entry.
  const requestClose = useCallback(() => {
    if (window.history.state?.[HISTORY_KEY]) window.history.back();
    else close();
  }, [close]);

  useEffect(() => {
    if (!state) return;
    const onPop = () => {
      if (!window.history.state?.[HISTORY_KEY]) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") requestClose();
      if (e.key === "Tab" && dialogRef.current) {
        // Only what is on screen: the folded "More details" choices are hidden, and
        // a hidden last item would let Tab slip out of the dialog.
        const nodes = [
          ...dialogRef.current.querySelectorAll<HTMLElement>(
            'button, [href], input:not([type=radio]), input[type=radio]:checked, select, textarea, [tabindex]:not([tabindex="-1"])',
          ),
        ].filter((n) => n.getClientRects().length > 0);
        if (!nodes.length) return;
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("popstate", onPop);
    document.body.style.overflow = "hidden";
    const id = setTimeout(() => dialogRef.current?.querySelector<HTMLElement>("button")?.focus(), 30);
    return () => {
      clearTimeout(id);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("popstate", onPop);
      document.body.style.overflow = "";
    };
  }, [state, close, requestClose]);

  const value = useMemo(() => ({ open }), [open]);

  return (
    <Ctx.Provider value={value}>
      {children}
      {state && (
        <div
          className="landing-portal fixed inset-0 z-50 flex animate-fade-in items-end justify-center bg-black/60 sm:items-center sm:p-6"
          onClick={(e) => {
            if (e.target === e.currentTarget) requestClose();
          }}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="booking-title"
            className="relative flex max-h-[92dvh] w-full max-w-2xl flex-col rounded-t-card border border-hairline bg-card sm:rounded-card max-sm:animate-sheet-up sm:animate-scale-in"
          >
            <div className="flex items-start justify-between gap-4 border-b border-hairline px-6 py-5 md:px-8">
              <div>
                <h2 id="booking-title" className="text-xl font-bold text-ink">
                  Book your free trial lesson
                </h2>
                <p className="mt-1 text-base text-muted-foreground">Pick what suits you. I confirm on WhatsApp.</p>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={requestClose}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-faint transition-colors duration-200 hover:bg-card-raised hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"
              >
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                  <path d="M2 2l10 10M12 2L2 12" />
                </svg>
              </button>
            </div>
            <div
              className="overflow-y-auto overscroll-contain px-6 py-6 md:px-8"
              style={{ paddingBottom: "calc(24px + env(safe-area-inset-bottom))" }}
            >
              <BookingFlow key={run} subject={state.subject} level={state.level} from={state.from} />
            </div>
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}

/** A button that opens the calendar. Styling comes from the caller. */
export function BookButton({
  from,
  subject,
  level,
  className,
  children,
}: {
  from: string;
  subject?: SubjectName;
  level?: LevelName;
  className?: string;
  children: ReactNode;
}) {
  const { open } = useBooking();
  return (
    <button
      type="button"
      onClick={() => open({ from, subject, level })}
      onPointerEnter={() => void loadFlow()}
      onTouchStart={() => void loadFlow()}
      onFocus={() => void loadFlow()}
      className={className}
    >
      {children}
    </button>
  );
}
