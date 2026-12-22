"use client";

import { useRef, useState } from "react";
import { cn } from "@/lib/cn";

const KEY = "ht_mark_split";
const HALF = 50;
const fit = (n: number) => (Math.abs(n - HALF) < 1.5 ? HALF : Math.min(75, Math.max(25, n)));
function kept() {
  try {
    const n = Number(localStorage.getItem(KEY));
    return n >= 25 && n <= 75 ? n : HALF;
  } catch {
    return HALF;
  }
}

/**
 * The question paper on the left, the answer on the right. Drag the bar
 * between them (it settles on the middle); a double tap puts it back there.
 * A phone has no room for both: `show` says which one is up.
 */
export function Split({ left, right, show }: { left: React.ReactNode; right: React.ReactNode; show: "left" | "right" }) {
  const [at, setAt] = useState(kept);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef(false);
  const put = (n: number) => {
    const v = fit(n);
    setAt(v);
    try {
      localStorage.setItem(KEY, String(v));
    } catch {}
  };
  return (
    <div ref={box} className="flex min-h-0 flex-1" style={{ "--split": `${at}%` } as React.CSSProperties}>
      <div className={cn("min-w-0 shrink-0 max-md:w-full md:block md:w-[calc(var(--split)-0.625rem)]", show !== "left" && "hidden")}>{left}</div>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Drag to resize"
        aria-valuenow={Math.round(at)}
        aria-valuemin={25}
        aria-valuemax={75}
        tabIndex={0}
        onDoubleClick={() => put(HALF)}
        onKeyDown={(e) => {
          if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
          e.preventDefault();
          e.stopPropagation();
          put(at + (e.key === "ArrowLeft" ? -5 : 5));
        }}
        onPointerDown={(e) => {
          e.preventDefault();
          drag.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const r = box.current?.getBoundingClientRect();
          if (drag.current && r) put(((e.clientX - r.left) / r.width) * 100);
        }}
        onPointerUp={() => (drag.current = false)}
        onPointerCancel={() => (drag.current = false)}
        className="group hidden w-5 shrink-0 cursor-col-resize touch-none items-center justify-center focus-visible:outline-2 focus-visible:outline-brand md:flex"
      >
        <span className="h-14 w-1.5 rounded-full bg-white/20 transition-colors duration-150 group-hover:bg-white/45 group-active:bg-brand" />
      </div>
      <div className={cn("min-w-0 flex-1 md:block", show !== "right" && "hidden")}>{right}</div>
    </div>
  );
}
