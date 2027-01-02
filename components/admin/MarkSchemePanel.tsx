"use client";

import { useEffect, useRef, useState } from "react";
import { PaperImage } from "@/components/PageStack";
import { paperBuilder } from "@/components/admin/PastPaperSheet";
import { idsInText, sourceLabel } from "@/lib/paper-builder";
import { directPaperImg } from "@/lib/paper-files";

type Ms = { name: string; start: number; pages: number };
/**
 * For the whole marking session: each question's mark scheme (null: none on
 * file) and the page last shown, so from the second paper on it appears at
 * once, where you left it.
 */
const msFound = new Map<string, Ms | null>();
const msPageAt = new Map<string, number>();

/**
 * Beside a written past paper answer in the marking screen: the Cambridge mark
 * scheme, opened at the page where this question's answers start, with the
 * pages before and after a tap away. Found from the source line in the prompt.
 */
export function MarkSchemePanel({ prompt, tall = false }: { prompt: string; /** It has a pane of its own: no small window inside it. */ tall?: boolean }) {
  const id = idsInText(prompt)[0] ?? null;
  // "none": the paper has no mark scheme on file; "failed": it could not be loaded.
  const [ms, setMs] = useState<Ms | null | "none" | "failed">(() => (id && msFound.has(id) ? (msFound.get(id) ?? "none") : null));
  const [attempt, setAttempt] = useState(0);
  const [page, setPageRaw] = useState(() => (id && msPageAt.get(id)) || (id && msFound.get(id)?.start) || 1);
  const box = useRef<HTMLDivElement>(null);
  // A new page starts at its top, not wherever the last one was scrolled to.
  const setPage = (next: number | ((p: number) => number)) => {
    setPageRaw((p) => {
      const v = typeof next === "function" ? next(p) : next;
      if (id) msPageAt.set(id, v);
      return v;
    });
    box.current?.scrollTo({ top: 0 });
  };

  useEffect(() => {
    if (!id || msFound.has(id)) return;
    let live = true;
    paperBuilder<{ ms: Ms | null }>({ action: "ms", id })
      .then((r) => {
        msFound.set(id, r.ms ?? null);
        if (!live) return;
        setMs(r.ms ?? "none");
        if (r.ms) setPageRaw(msPageAt.get(id) ?? r.ms.start);
      })
      .catch(() => live && setMs("failed"));
    return () => {
      live = false;
    };
  }, [id, attempt]);

  if (!id) return null;
  // Said plainly, instead of leaving an empty half of the screen beside the answer.
  if (ms === "none" || ms === "failed") {
    return (
      <section aria-label="Mark scheme" className="min-w-0 rounded-tile bg-surface-2 p-4 text-sm text-ink-2">
        <p className="text-base font-semibold text-ink">Mark scheme</p>
        {ms === "none" ? (
          <p className="mt-1">There is no mark scheme on file for {sourceLabel(id)}.</p>
        ) : (
          <>
            <p className="mt-1">The mark scheme didn&apos;t load. Check the connection and try again.</p>
            <button
              type="button"
              onClick={() => { setMs(null); setAttempt((n) => n + 1); }}
              className="mt-3 inline-flex min-h-11 items-center rounded-full border border-border-strong px-4 font-semibold text-ink transition-colors duration-150 hover:border-ink-3 hover:bg-surface"
            >
              Try again
            </button>
          </>
        )}
      </section>
    );
  }
  const url = ms ? `/papers/img/${ms.name}/${page}.jpg` : "";

  return (
    <section aria-label={`Mark scheme for ${sourceLabel(id)}`} className="min-w-0 space-y-2">
      <p className="text-base font-semibold text-ink">Mark scheme</p>
      <div ref={box} className={tall ? "overflow-hidden rounded-lg bg-white" : "max-h-[26rem] overflow-auto rounded-tile border border-hairline bg-white"}>
        {ms ? <PaperImage key={url} url={url} width={1100} alt={`Mark scheme, page ${page}`} loading="eager" /> : <div className="skeleton h-72" aria-busy="true" aria-label="Loading the mark scheme" />}
      </div>
      {ms && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-ink-3">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="h-11 min-w-11 rounded-full border border-border-strong px-3 text-base text-ink-2 transition-colors duration-150 hover:bg-surface-2 hover:text-ink disabled:opacity-40"
            aria-label="Previous mark scheme page"
          >
            ‹
          </button>
          <span className="tabular-nums">Page {page} of {ms.pages}</span>
          <button
            type="button"
            onClick={() => setPage((p) => Math.min(ms.pages, p + 1))}
            disabled={page >= ms.pages}
            className="h-11 min-w-11 rounded-full border border-border-strong px-3 text-base text-ink-2 transition-colors duration-150 hover:bg-surface-2 hover:text-ink disabled:opacity-40"
            aria-label="Next mark scheme page"
          >
            ›
          </button>
          {page !== ms.start && (
            <button type="button" onClick={() => setPage(ms.start)} className="inline-flex min-h-11 items-center px-1 font-semibold text-ink-2 underline-offset-4 hover:text-ink hover:underline">
              Back to this question
            </button>
          )}
          <a href={directPaperImg(url)} target="_blank" rel="noreferrer" className="ml-auto inline-flex min-h-11 items-center font-semibold text-ink-2 underline-offset-4 hover:text-ink hover:underline">
            Open in new tab
          </a>
        </div>
      )}
    </section>
  );
}
