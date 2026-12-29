"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import { canFallBack, paperImgSrc } from "@/lib/paper-files";
import type { SchemePages } from "@/lib/topical";
import { quietButton } from "./Crop";

/** Shown first: most answers finish by here, and nobody waits for pages they do not read. */
const FIRST = 2;

/** One whole page. Its shape is only certain once it has loaded, so the space kept for it is a guess. */
function Page({ name, n, wide, night, onShape }: { name: string; n: number; wide: boolean; night: boolean; onShape: (wide: boolean) => void }) {
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const src = `/papers/img/${name}/${n}.jpg`;
  if (failed)
    return (
      <div className="sticky left-0 flex w-[calc(100vw-4.5rem)] flex-col items-center gap-2 border border-hairline-strong bg-card px-4 py-6 text-center sm:w-full">
        <p className="text-sm text-muted-foreground">This page didn&apos;t load.</p>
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
  return (
    <div className={cn(!ready && "skeleton")} style={ready ? undefined : { aspectRatio: wide ? "1.414" : "0.707" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={paperImgSrc(src, tries)}
        alt={`Mark scheme, page ${n}`}
        loading="lazy"
        decoding="async"
        onLoad={(e) => {
          setReady(true);
          onShape(e.currentTarget.naturalWidth > e.currentTarget.naturalHeight);
        }}
        onError={() => (canFallBack(src, tries) ? setTries(1) : setFailed(true))}
        className={cn("block h-auto w-full bg-white transition-opacity duration-300", ready ? "opacity-100" : "opacity-0", night && "invert hue-rotate-180")}
      />
    </div>
  );
}

/**
 * The mark scheme for one written question, opened under it. Sideways pages are drawn wide enough
 * to read on a phone, inside their own frame, so the page itself never slides.
 */
export function MarkSchemePages({ scheme, n, night }: { scheme: SchemePages; n: number; night: boolean }) {
  const [wide, setWide] = useState(!!scheme.wide);
  const [big, setBig] = useState(false);
  const [all, setAll] = useState(false);
  const pages = Array.from({ length: scheme.to - scheme.from + 1 }, (_, i) => scheme.from + i);
  // One page more is not worth a button.
  const shown = all || pages.length <= FIRST + 1 ? pages : pages.slice(0, FIRST);
  const slides = wide || big;
  return (
    <div>
      <p className="text-sm text-muted-foreground">
        Question {n} starts on this page.{slides && <span className="sm:hidden"> Slide sideways to see the marks.</span>}
      </p>
      <div
        role="region"
        tabIndex={0}
        aria-label={`Mark scheme for question ${n}`}
        className="mt-2 overflow-x-auto overscroll-x-contain rounded-field focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
      >
        <div className={cn("space-y-2", slides && "w-[720px] sm:w-full")}>
          {shown.map((p) => (
            <Page key={p} name={scheme.name} n={p} wide={wide} night={night} onShape={(w) => p === scheme.from && setWide(w)} />
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-6">
        {!wide && (
          <button type="button" onClick={() => setBig(!big)} className={cn(quietButton, "sm:hidden")}>
            {big ? "Make it smaller" : "Make it bigger"}
          </button>
        )}
        {shown.length < pages.length && (
          <button type="button" onClick={() => setAll(true)} className={quietButton}>
            Show the rest, {pages.length - shown.length} more pages
          </button>
        )}
      </div>
    </div>
  );
}
