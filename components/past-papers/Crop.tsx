"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { canFallBack, paperImgSrc } from "@/lib/paper-files";
import type { Seg } from "@/lib/topical";

/** Cambridge pages have wide white margins: crop them so the question fills the width (easier to read on a phone). */
const MARGIN = 0.075;
const ZOOM = 1 / (1 - 2 * MARGIN);

/** A quiet text button under a question: 44px tall, no box. */
export const quietButton =
  "inline-flex min-h-11 items-center text-sm font-semibold text-muted-foreground underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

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

/**
 * A question as pictures of the paper. On a phone the paper's print is small, so one tap draws it
 * wider inside its own frame, which slides sideways while the page stays still.
 * `sticky` keeps the bigger size from one picture to the next; `extra` sits beside the size button.
 */
export function PaperPicture({ segs, night, alt, className, sticky, extra }: { segs: Seg[]; night: boolean; alt: string; className?: string; sticky?: [big: boolean, set: (big: boolean) => void]; extra?: ReactNode }) {
  const own = useState(false);
  const [big, setBig] = sticky ?? own;
  const size = (
    <button type="button" onClick={() => setBig(!big)} className={cn(quietButton, "mt-1", !big && "sm:hidden")}>
      {big ? "Make it smaller" : "Make it bigger"}
    </button>
  );
  return (
    <>
      <div className={cn("overflow-hidden", className)}>
        <div
          {...(big ? { role: "region", tabIndex: 0, "aria-label": `${alt}, bigger. Slide sideways to read it all.` } : {})}
          className="overflow-x-auto overscroll-x-contain focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-gold"
        >
          <div style={big ? { width: "180%" } : undefined}>
            {segs.map((seg, i) => (
              <Crop key={i} seg={seg} night={night} alt={segs.length > 1 ? `${alt}, part ${i + 1}` : alt} />
            ))}
          </div>
        </div>
      </div>
      {extra ? (
        <div className="flex flex-wrap items-center gap-x-6">
          {size}
          {extra}
        </div>
      ) : (
        size
      )}
    </>
  );
}
