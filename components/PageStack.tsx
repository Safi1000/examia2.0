"use client";

import { cld } from "@/lib/cld";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/ui";
import { useBackToClose } from "@/components/student/useBackToClose";
import { isPaperImage, parseCrop } from "@/lib/paper-builder";
import { PaperCrop, usePaperUrls } from "@/components/PaperCrop";
import { directPaperImg, paperImgFallBack } from "@/lib/paper-files";

/**
 * One attached page. A past paper question is the paper's page image with a
 * crop on its link (#crop=top,bottom,ratio, see lib/paper-builder.ts): only
 * that part of the page is shown, at its own shape, from the full size image
 * so it stays sharp. Every other link is shown as it is.
 */
export function PaperImage({
  url,
  width,
  alt,
  className,
  loading = "lazy",
  onLoad,
}: {
  url: string;
  width: number;
  alt: string;
  className?: string;
  loading?: "lazy" | "eager";
  onLoad?: (el: Element) => void;
}) {
  const crop = parseCrop(url);
  if (!crop) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={directPaperImg(cld(url, width))} onError={paperImgFallBack(url)} loading={loading} decoding="async" alt={alt} className={className ?? "block w-full"} onLoad={onLoad && ((e) => onLoad(e.currentTarget))} />;
  }
  return (
    <div className={`overflow-hidden ${className ?? ""}`}>
      <PaperCrop crop={crop} alt={alt} onLoad={onLoad} />
    </div>
  );
}

/**
 * Read-only viewer for attached pages.
 *
 * A PDF is stored as one image URL per page, so "showing the PDF" is just
 * showing those images — no download, no plugin. One page is displayed at a
 * time inside its own scroller: a 50-page paper must not push everything below
 * it (the answer box, the marks) a mile down the screen. Clicking it opens the
 * same full-screen reader the grader gets for answers, minus the markup tools.
 */
export function PageStack({ urls: given, label, pageWord = "Page" }: { urls: string[]; label: string; pageWord?: string }) {
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState(false);
  // Past paper pictures saved before the crops were measured again are brought up to date.
  const { urls, ready } = usePaperUrls(given);
  if (!ready) return <div className="skeleton h-40 w-full rounded-lg" aria-busy="true" aria-label={`Loading ${label}`} />;
  if (!urls.length) return null;

  const shown = Math.min(page, urls.length - 1);
  const url = urls[shown];

  return (
    <figure className="overflow-hidden rounded-lg border border-border bg-surface">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="block max-h-[32rem] w-full overflow-auto bg-surface-2 text-left"
        aria-label={`Open ${label} full screen`}
      >
        <PaperImage url={url} width={1000} alt={urls.length > 1 ? `${label}, page ${shown + 1}` : label} />
      </button>
      <figcaption className="flex flex-wrap items-center gap-2 border-t border-border px-3 py-2 text-xs text-ink-3">
        {urls.length > 1 && (
          <>
            <button
              onClick={() => setPage(Math.max(0, shown - 1))}
              disabled={shown === 0}
              className="h-11 min-w-11 rounded-md border border-border-strong px-2.5 text-base text-ink-2 disabled:opacity-40"
              aria-label="Previous page"
            >
              ‹
            </button>
            <span className="tabular">{pageWord} {shown + 1} of {urls.length}</span>
            <button
              onClick={() => setPage(Math.min(urls.length - 1, shown + 1))}
              disabled={shown === urls.length - 1}
              className="h-11 min-w-11 rounded-md border border-border-strong px-2.5 text-base text-ink-2 disabled:opacity-40"
              aria-label="Next page"
            >
              ›
            </button>
          </>
        )}
        <button onClick={() => setOpen(true)} className="inline-flex min-h-11 items-center font-semibold text-brand hover:underline">
          Open full screen
        </button>
        {/* A past paper picture never opens its whole page: that shows other questions and the paper's name. */}
        {!isPaperImage(url) && (
          <a href={url} target="_blank" rel="noreferrer" className="ml-auto inline-flex min-h-11 items-center font-semibold text-brand hover:underline">
            Open in new tab
          </a>
        )}
      </figcaption>

      {open && <PageViewerModal urls={urls} startAt={shown} label={label} onClose={() => setOpen(false)} />}
    </figure>
  );
}

/**
 * Every page in one scrollable reader. Read-only — no markup tools.
 *
 * Also used for a student's own marked pages (results): `renderPage` draws
 * each page (with Hamza's marks on top), and `wide` opens every page at
 * double size on a phone, to move around with a finger.
 */
export function PageViewerModal({
  urls,
  startAt,
  label,
  onClose,
  renderPage,
  wide = false,
}: {
  urls: string[];
  startAt: number;
  label: string;
  onClose: () => void;
  renderPage?: (url: string, index: number) => React.ReactNode;
  wide?: boolean;
}) {
  const [page, setPage] = useState(startAt);
  const scrollRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);
  // The phone's Back button closes the reader instead of leaving the page.
  useBackToClose(onClose);
  useEffect(() => {
    // Focus moves into the reader (so arrows and Space scroll it) and back on close.
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    scrollRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
      // Tab stays inside the reader instead of wandering onto the page underneath.
      const box = dialogRef.current;
      if (e.key === "Tab" && box) {
        const items = [...box.querySelectorAll<HTMLElement>('button:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])')];
        const first = items[0];
        const last = items[items.length - 1];
        const at = document.activeElement;
        if (!first) e.preventDefault();
        else if (e.shiftKey && (at === first || !box.contains(at))) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (at === last || !box.contains(at))) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  // Pages drawn by `renderPage` have no onLoad of their own: the page tapped
  // is brought into view once its picture has loaded.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !renderPage) return;
    const onLoad = (e: Event) => {
      const page = (e.target as Element | null)?.closest?.("[data-page]");
      if (page && page.getAttribute("data-page") === String(startAt)) page.scrollIntoView({ block: "start" });
    };
    el.addEventListener("load", onLoad, true);
    return () => el.removeEventListener("load", onLoad, true);
    // Only when the reader opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The counter and arrows follow the page on screen as it is scrolled.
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
      });
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("scroll", onScroll);
    };
  }, []);

  if (typeof document === "undefined") return null;

  function goto(i: number) {
    const clamped = Math.max(0, Math.min(urls.length - 1, i));
    setPage(clamped);
    scrollRef.current?.querySelector(`[data-page="${clamped}"]`)?.scrollIntoView({ block: "start" });
  }

  return createPortal(
    <div ref={dialogRef} className="fixed inset-0 z-50 flex animate-fade-in flex-col bg-paper" role="dialog" aria-modal="true" aria-label={label}>
      <div className="flex shrink-0 items-center gap-2 border-b border-border bg-surface pb-1.5 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pt-[max(0.375rem,env(safe-area-inset-top))] sm:pl-[max(1rem,env(safe-area-inset-left))] sm:pr-[max(1rem,env(safe-area-inset-right))]">
        <span className="truncate text-sm font-semibold text-ink">{label}</span>
        {urls.length > 1 && (
          <div className="ml-auto flex shrink-0 items-center gap-1.5 text-sm text-ink-2">
            <button onClick={() => goto(page - 1)} disabled={page === 0} className="h-11 min-w-11 rounded-md border border-border-strong px-2.5 disabled:opacity-40" aria-label="Previous page">‹</button>
            <span className="tabular">{page + 1} / {urls.length}</span>
            <button onClick={() => goto(page + 1)} disabled={page === urls.length - 1} className="h-11 min-w-11 rounded-md border border-border-strong px-2.5 disabled:opacity-40" aria-label="Next page">›</button>
          </div>
        )}
        <button
          onClick={onClose}
          aria-label="Close"
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-ink-3 hover:bg-surface-2 hover:text-ink ${urls.length > 1 ? "" : "ml-auto"}`}
        >
          <Icon.Close className="h-5 w-5" />
        </button>
      </div>

      <div
        ref={scrollRef}
        // Focusable, so the keyboard can scroll the pages.
        tabIndex={-1}
        className="flex-1 overflow-auto bg-surface-2/40 px-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 outline-none sm:px-4 sm:pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:pt-6"
      >
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
          {urls.map((u, i) => (
            // A past paper picture opens at double size on a phone (move around it with a finger), so its small print is easy to read.
            <div key={u} data-page={i} className={wide || parseCrop(u) ? "min-w-[42rem] sm:min-w-0" : undefined}>
              {urls.length > 1 && (
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-3">Page {i + 1} of {urls.length}</p>
              )}
              <div className="overflow-hidden rounded-lg border border-border bg-surface shadow-[var(--shadow-sm)]">
                {renderPage ? (
                  renderPage(u, i)
                ) : (
                  <PaperImage
                    url={u}
                    width={1800}
                    loading={i === startAt ? "eager" : "lazy"}
                    alt={`${label}, page ${i + 1}`}
                    onLoad={i === startAt ? (el) => (el.closest("[data-page]") ?? el).scrollIntoView({ block: "start" }) : undefined}
                  />
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  );
}
