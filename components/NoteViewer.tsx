"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { supabase } from "@/lib/supabase";
import { Icon } from "@/components/ui";
import { PageSkeleton } from "@/components/ui/Skeleton";
import { buttonClasses } from "@/components/ui/Button";
import { PdfView } from "@/components/PdfView";
import { useBackToClose } from "@/components/student/useBackToClose";
import { DEMO } from "@/lib/demo";
import { savePosition } from "@/lib/notes-library";
import { QuickCheck } from "@/components/student/QuickCheck";
import { fetchNoteBytes, loadPdfJs } from "@/lib/notes-client";
import { setActivityNote, setActivityNotePage } from "@/lib/activity-tracker";

/** Word, PowerPoint and Excel: phones can't show these, so Microsoft's free online viewer does. */
/** A PDF, by its type or its name. */
const isPdfFile = (f: { fileType: string }, title: string) => f.fileType?.includes("pdf") || /\.pdf($|\?)/i.test(title);

const OFFICE = /\.(pptx?|docx?|xlsx?)$|officedocument|msword|ms-powerpoint|ms-excel/i;

type Ticket = { url: string; direct?: string; fileType: string; fileName?: string; token?: string };
/** Ask the server for this note's short-lived link. Throws with a sentence the student can act on. */
async function askFor(noteId: string): Promise<Ticket> {
  // Preview: every sample note opens the one sample PDF (if it's there).
  if (DEMO) return { url: "/demo/note.pdf", fileType: "application/pdf", fileName: "note.pdf" };
  let { data } = await supabase().auth.getSession();
  // A phone left asleep can wake with an old sign-in: refresh it once before giving up.
  if (!data.session) ({ data } = await supabase().auth.refreshSession());
  const token = data.session?.access_token;
  if (!token) throw new Error("You've been signed out. Sign in again, then open this note.");
  const res = await fetch("/api/notes/view-url", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ noteId }),
  });
  if (res.status === 404) throw new Error("This note isn't available any more. Ask me if you need it.");
  if (res.status === 401 || res.status === 403) throw new Error("You've been signed out. Sign in again, then open this note.");
  if (res.status === 429) throw new Error("Too many notes opened at once. Give it a minute, then try again.");
  if (res.status >= 500) throw new Error("This note didn't open on my side. Try again in a minute.");
  if (!res.ok) throw new Error("This note didn't open. Check your internet and try again.");
  return { ...((await res.json()) as { url: string; direct?: string; fileType: string; fileName?: string }), token };
}
// Links asked for in the last few seconds (they expire in minutes, so only briefly kept).
const warm = new Map<string, { at: number; ticket: Promise<Ticket> }>();
/**
 * Start fetching a note's link the moment it is touched, so it is already on
 * its way when the reader slides in. Safe to call again and again.
 */
export function warmNote(noteId: string): Promise<Ticket> | null {
  if (typeof window === "undefined") return null;
  const hit = warm.get(noteId);
  if (hit && Date.now() - hit.at < 45_000) return hit.ticket;
  const ticket = askFor(noteId);
  // A failed try is forgotten (and never an unhandled error): opening asks again.
  ticket.catch(() => warm.get(noteId)?.ticket === ticket && warm.delete(noteId));
  warm.set(noteId, { at: Date.now(), ticket });
  if (warm.size > 12) warm.delete(warm.keys().next().value as string);
  return ticket;
}

const isPdfTicket = (t: Ticket, title = "") => /pdf/i.test(t.fileType ?? "") || /\.pdf($|\?)/i.test(title) || /\.pdf$/i.test(t.fileName ?? "");
// The last few PDFs read or fetched ahead, kept in memory only (gone on reload),
// so a note opened again, or one fetched while it was being reached for, shows at once.
const files = new Map<string, { at: number; bytes: Promise<ArrayBuffer> }>();
function noteFile(noteId: string, ticket: Ticket | Promise<Ticket>): Promise<ArrayBuffer> {
  const hit = files.get(noteId);
  if (hit && Date.now() - hit.at < 30 * 60_000) return hit.bytes;
  const bytes = (async () => {
    return fetchNoteBytes(await ticket);
  })();
  bytes.catch(() => files.get(noteId)?.bytes === bytes && files.delete(noteId));
  files.set(noteId, { at: Date.now(), bytes });
  while (files.size > 3) files.delete(files.keys().next().value as string);
  return bytes;
}
/**
 * Fetch a note ahead of the tap: its link, and for a PDF the file too. Called
 * when a note is touched, and once for the note most likely to be read next.
 * Opening it still checks with the server first, so nothing is shown that the
 * reader may not see.
 */
export function preloadNote(noteId: string, fileType: string) {
  const ticket = warmNote(noteId);
  if (!ticket || !/pdf/i.test(fileType)) return;
  void noteFile(noteId, ticket).catch(() => {});
}

/** The app's door for "Keep offline" (mobile boot script, site-webview.tsx). Missing on the website and in older apps. */
type KeepMsg = { op: "ask" } | { op: "start"; id: string; title: string; pages: number } | { op: "page"; id: string; n: number; w: number; h: number; base64: string } | { op: "end"; id: string } | { op: "cancel"; id: string } | { op: "remove"; id: string };
const keepDoor = () => (typeof window === "undefined" ? undefined : (window as unknown as { __htKeepNote?: (m: KeepMsg) => void }).__htKeepNote);

/** Waits for the app to say it wrote page n (so pages never pile up in memory). */
function pageSaved(id: string, n: number): Promise<void> {
  return new Promise((ok, no) => {
    const done = (e: Event) => {
      const d = (e as CustomEvent<{ id?: string; n?: number; ok?: boolean }>).detail;
      if (d?.id !== id || d.n !== n) return;
      window.removeEventListener("ht-kept-ack", done);
      clearTimeout(timer);
      if (d.ok) ok();
      else no(new Error("not saved"));
    };
    const timer = setTimeout(() => {
      window.removeEventListener("ht-kept-ack", done);
      no(new Error("timeout"));
    }, 20_000);
    window.addEventListener("ht-kept-ack", done);
  });
}

/**
 * Keeps a note inside the app, offline: every page drawn as a picture and
 * handed to the app one by one. The app keeps them in its own private folder,
 * never the phone's files, so there is still no PDF to pass around.
 */
async function keepPages(noteId: string, title: string, bytes: ArrayBuffer, onProgress: (done: number, of: number) => void) {
  const door = keepDoor();
  if (!door) throw new Error("no app");
  const lib = await loadPdfJs();
  type Page = {
    getViewport: (o: { scale: number }) => { width: number; height: number };
    render: (o: { canvasContext: CanvasRenderingContext2D; viewport: unknown }) => { promise: Promise<void> };
  };
  const doc = (await lib.getDocument({ data: bytes.slice(0) }).promise) as unknown as {
    numPages: number;
    getPage: (n: number) => Promise<Page>;
    destroy?: () => Promise<void>;
  };
  door({ op: "start", id: noteId, title, pages: doc.numPages });
  try {
    for (let i = 1; i <= doc.numPages; i++) {
      const pg = await doc.getPage(i);
      // About 1400 px wide: sharp on any phone, a few hundred KB a page.
      const base = pg.getViewport({ scale: 1 });
      const vp = pg.getViewport({ scale: Math.min(3, 1400 / base.width) });
      const c = document.createElement("canvas");
      c.width = Math.floor(vp.width);
      c.height = Math.floor(vp.height);
      const ctx = c.getContext("2d");
      if (!ctx) throw new Error("no canvas");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, c.width, c.height);
      await pg.render({ canvasContext: ctx, viewport: vp }).promise;
      const url = c.toDataURL("image/jpeg", 0.85);
      c.width = c.height = 0;
      const saved = pageSaved(noteId, i);
      door({ op: "page", id: noteId, n: i, w: Math.floor(vp.width), h: Math.floor(vp.height), base64: url.slice(url.indexOf(",") + 1) });
      await saved;
      onProgress(i, doc.numPages);
    }
    door({ op: "end", id: noteId });
  } catch (e) {
    door({ op: "cancel", id: noteId });
    throw e;
  } finally {
    void doc.destroy?.();
  }
}

/** Which notes the app holds offline, kept up to date by the app's "ht-kept" event. */
function useKept(): string[] | null {
  const [kept, setKept] = useState<string[] | null>(null);
  useEffect(() => {
    const door = keepDoor();
    if (!door) return;
    const on = (e: Event) => {
      const ids = (e as CustomEvent<{ ids?: unknown }>).detail?.ids;
      if (Array.isArray(ids)) setKept(ids.filter((x): x is string => typeof x === "string"));
    };
    window.addEventListener("ht-kept", on);
    door({ op: "ask" });
    return () => window.removeEventListener("ht-kept", on);
  }, []);
  return kept;
}

/**
 * Reads a note inside the portal.
 *
 * The file is streamed through a link that is signed server-side and expires in
 * minutes, so there is nothing on the page worth copying and passing around.
 * Notes are read here only: no saving a copy, no printing (Hamza, Dec 2026).
 * Inside the app there is one extra: "Keep offline" (keepPages).
 */
export function NoteViewer({
  noteId,
  title,
  onClose,
  page,
  highlight,
  quiz,
  onQuiz,
}: {
  noteId: string;
  title: string;
  onClose: () => void;
  /** Open at this page (a search result, or where they left off). */
  page?: number;
  /** Words to mark (from a search). */
  highlight?: string[];
  /** The quick check for this note (a student's chapter note), and their last score. */
  quiz?: { book: string; slot: string; last?: { s: number; n: number } };
  /** A quick check finished: right answers, out of how many. */
  onQuiz?: (right: number, of: number) => void;
}) {
  // `token` is the sign-in the reader sends with the file request: a student's PDF link only opens with it.
  const [state, setState] = useState<(Ticket & { data?: ArrayBuffer }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  // "Try again" asks for a fresh link.
  const [attempt, setAttempt] = useState(0);
  // PDFs open in our own reader (zoom works everywhere); the browser's viewer is the fallback.
  const [pdfFailed, setPdfFailed] = useState(false);
  const onPdfFail = useCallback(() => setPdfFailed(true), []);
  // The quick check is offered once they reach the last page.
  const [atEnd, setAtEnd] = useState(false);
  const [checking, setChecking] = useState(false);
  // Remember the page, so Notes can offer "Continue reading" next time.
  const onPage = useCallback(
    (p: number, total: number) => {
      if (total > 0 && p >= total) setAtEnd(true);
      savePosition(noteId, p, total);
      setActivityNotePage(noteId, p, total);
    },
    [noteId],
  );
  // Reading time and pages, for Hamza's Activity page (only counted for students).
  useEffect(() => {
    setActivityNote(noteId);
    return () => setActivityNote(null);
  }, [noteId]);

  // Inside the app only: keep this note offline, or let it go. `keeping` is the progress while saving.
  const kept = useKept();
  const [keeping, setKeeping] = useState<{ done: number; of: number } | null>(null);
  const [keepError, setKeepError] = useState("");
  const isKept = !!kept?.includes(noteId);
  async function toggleKeep() {
    const door = keepDoor();
    if (!door || keeping || !state) return;
    setKeepError("");
    if (isKept) {
      door({ op: "remove", id: noteId });
      return;
    }
    setKeeping({ done: 0, of: 0 });
    try {
      const bytes = state.data ?? (await fetchNoteBytes(state));
      await keepPages(noteId, title, bytes, (done, of) => setKeeping({ done, of }));
    } catch {
      setKeepError("Couldn't keep it offline. Check your space and internet, then try again.");
    } finally {
      setKeeping(null);
    }
  }

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);
  // The phone's Back button closes the note instead of leaving the page.
  useBackToClose(onClose);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Focus moves into the reader, so the keyboard and screen readers follow,
    // and goes back to the row that opened it when the reader closes.
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
      // Tab stays inside the reader instead of wandering onto the page underneath.
      const box = panel.current;
      if (e.key === "Tab" && box) {
        const items = [...box.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),iframe,[tabindex]:not([tabindex="-1"])')].filter((el) => el.offsetParent !== null);
        const first = items[0];
        const last = items[items.length - 1];
        const at = document.activeElement;
        if (!first) e.preventDefault();
        else if (e.shiftKey && (at === first || at === box)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (at === last || !box.contains(at))) {
          e.preventDefault();
          first.focus();
        }
      }
      // Notes are read on screen only: Ctrl+P / Cmd+P (print) and Ctrl+S / Cmd+S (save page) do nothing while one is open.
      if ((e.ctrlKey || e.metaKey) && /^[ps]$/i.test(e.key)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    document.addEventListener("keydown", onKey, true);
    // The browser's own Print menu (and "Save as PDF", which goes through it)
    // gets a blank page with a short line instead of the note: see globals.css.
    document.documentElement.classList.add("note-open");
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.documentElement.classList.remove("note-open");
      document.body.style.overflow = prev;
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        // The link asked for when the note was touched, or a fresh one ("Try again" always asks afresh).
        const ticket = await ((attempt === 0 && warmNote(noteId)) || askFor(noteId));
        warm.delete(noteId);
        // A PDF comes down here (or is already here, fetched ahead or read a moment ago).
        // If that fails, the reader fetches it itself and says so if it can't.
        const data = isPdfTicket(ticket, title) ? await noteFile(noteId, ticket).catch(() => undefined) : undefined;
        if (!cancelled) setState({ ...ticket, data });
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "This note didn't open. Check your internet and try again.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [noteId, attempt, title]);

  if (typeof document === "undefined") return null;

  const isImage = state?.fileType?.startsWith("image/");
  const isPdf = !!state && (state.fileType?.includes("pdf") || /\.pdf($|\?)/i.test(title));
  const isOffice = !!state && !isPdf && (OFFICE.test(state.fileType) || OFFICE.test(state.fileName ?? "") || OFFICE.test(title));
  // The viewer reads the file from our short-lived link; the name at the end tells it the file type.
  const officeSrc =
    isOffice && state
      ? `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(`${window.location.origin}${state.url}&f=${encodeURIComponent(state.fileName || title)}`)}`
      : "";

  return createPortal(
    <div
      ref={panel}
      tabIndex={-1}
      // No right-click menu (no "Print…", "Save image as…") and no dragging pages out.
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      className="fixed inset-0 z-[70] flex flex-col bg-paper outline-none select-none [-webkit-touch-callout:none]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="flex shrink-0 items-center gap-3 border-b border-hairline bg-surface pb-1.5 pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] pt-[max(0.375rem,env(safe-area-inset-top))]">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-semibold text-ink">{title}</span>
          {highlight?.length ? (
            <span className="block truncate text-sm text-ink-3">
              Showing &ldquo;{highlight.join(" ")}&rdquo;{page ? ` on page ${page}` : ""}
            </span>
          ) : null}
        </span>
        {kept && state && isPdfFile(state, title) && (
          <button
            type="button"
            onClick={() => void toggleKeep()}
            disabled={!!keeping}
            aria-label={isKept ? "Kept offline. Tap to remove it from this phone." : "Keep offline"}
            className={`flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition-colors duration-150 disabled:opacity-80 ${isKept ? "text-ink-3 hover:bg-surface-2" : "border border-gold-border bg-gold-tint text-ink hover:bg-gold/20"}`}
          >
            {isKept ? (
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            ) : null}
            {keeping ? (keeping.of ? `Saving ${keeping.done} of ${keeping.of}` : "Saving") : isKept ? "Offline" : "Keep offline"}
          </button>
        )}
        <button
          onClick={onClose}
          aria-label="Close"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink active:bg-surface-2"
        >
          <Icon.Close className="h-5 w-5" />
        </button>
      </div>

      <div className={isPdf && !pdfFailed ? "relative flex-1 overflow-hidden bg-surface-2/40" : "flex flex-1 items-center justify-center overflow-auto bg-surface-2/40 p-3"}>
        {error ? (
          <div className="max-w-xs text-center">
            <p className="text-base text-ink-2">{error}</p>
            {!DEMO && (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setAttempt((n) => n + 1);
                }}
                className={buttonClasses({ className: "mt-4" })}
              >
                Try again
              </button>
            )}
          </div>
        ) : !state ? (
          <div className="flex h-full w-full flex-col items-center px-3 py-3" role="status">
            <PageSkeleton />
            <span className="sr-only">Opening</span>
          </div>
        ) : isOffice ? (
          <iframe src={officeSrc} title={title} className="h-full w-full rounded-field border border-hairline bg-white" />
        ) : isPdf && !pdfFailed ? (
          <PdfView url={state.url} authToken={state.token} data={state.data} onFail={onPdfFail} startPage={page} highlight={highlight} onPage={onPage} autoFocus />
        ) : isPdf ? (
          // Never fall back to the browser's own PDF viewer: it has Print and Download buttons.
          <div className="max-w-xs text-center">
            <p className="text-base text-ink-2">This note didn&apos;t open. Check your internet and try again.</p>
            <button
              type="button"
              onClick={() => {
                setPdfFailed(false);
                setState(null);
                setAttempt((n) => n + 1);
              }}
              className={buttonClasses({ className: "mt-4" })}
            >
              Try again
            </button>
          </div>
        ) : isImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={state.direct ?? state.url}
            alt={title}
            className="max-h-full max-w-full rounded-field"
            // Straight from storage first; the site's own link if that fails.
            onError={(e) => {
              if (state.direct && e.currentTarget.src !== new URL(state.url, location.href).href) e.currentTarget.src = state.url;
            }}
          />
        ) : (
          <iframe src={state.url} title={title} className="h-full w-full rounded-field border border-hairline bg-surface" />
        )}
        {keepError && (
          <p role="alert" className="absolute inset-x-4 top-3 z-10 mx-auto max-w-sm rounded-tile bg-surface px-4 py-3 text-center text-sm text-error shadow-[var(--shadow-lg)]">
            {keepError}
          </p>
        )}
        {checking && quiz && (
          <QuickCheck book={quiz.book} slot={quiz.slot} onDone={(r, n) => onQuiz?.(r, n)} onClose={() => setChecking(false)} />
        )}
      </div>
      {/* At the end of the note (or straight away for a file with no pages): the quick check. */}
      {quiz && state && !error && !checking && (atEnd || !(isPdf && !pdfFailed)) && (
        <div className="flex shrink-0 animate-fade-up items-center gap-3 border-t border-hairline bg-surface px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-8">
          <span className="min-w-0 flex-1">
            <span className="block text-base font-semibold text-ink">{quiz.last ? "Quick check again?" : "Finished? Quick check"}</span>
            <span className="block text-sm text-ink-3">{quiz.last ? `Last time ${quiz.last.s} of ${quiz.last.n}. Five new questions.` : "Five questions on this chapter, about two minutes."}</span>
          </span>
          <button type="button" onClick={() => setChecking(true)} className={buttonClasses({ size: "sm", className: "shrink-0" })}>
            {quiz.last ? "Try again" : "Start"}
          </button>
        </div>
      )}
    </div>,
    document.body,
  );
}
