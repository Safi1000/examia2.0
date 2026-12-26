"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import type { Box } from "@/lib/board-view";

export type Corner = "tl" | "tr" | "bl" | "br";
type Point = { x: number; y: number };

/**
 * The camera from the recording, in a small round window over the board. It is
 * drawn from the same video, so it costs no extra data. Drag it to any corner.
 */
export function FaceBubble({
  video,
  face,
  size,
  stage,
  corner,
  onCorner,
  local,
  clearTop,
  clearBottom,
}: {
  video: React.RefObject<HTMLVideoElement | null>;
  face: Box;
  size: number;
  stage: { w: number; h: number };
  corner: Corner;
  onCorner: (c: Corner) => void;
  /** A pointer's place on the stage. */
  local: (e: { clientX: number; clientY: number }) => Point;
  /** Room to leave for the buttons above and below while they show. */
  clearTop: number;
  clearBottom: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [drag, setDrag] = useState<Point | null>(null);
  const grip = useRef<Point>({ x: 0, y: 0 });
  const box = useRef(face);
  useEffect(() => {
    box.current = face;
  }, [face]);

  useEffect(() => {
    const v = video.current;
    const g = canvas.current?.getContext("2d");
    if (!v || !g) return;
    let timer = 0;
    const draw = () => {
      window.clearTimeout(timer);
      if (v.readyState >= 2 && v.videoWidth && document.visibilityState === "visible") {
        const f = box.current;
        const w = f.w * v.videoWidth;
        const h = f.h * v.videoHeight;
        // The middle square of the camera, a touch smaller so Meet's rounded edge stays out.
        const s = Math.min(w, h) * 0.94;
        try {
          g.drawImage(v, f.x * v.videoWidth + (w - s) / 2, f.y * v.videoHeight + (h - s) / 2, s, s, 0, 0, g.canvas.width, g.canvas.height);
        } catch {}
      }
      timer = window.setTimeout(draw, v.paused ? 400 : 66);
    };
    draw();
    v.addEventListener("seeked", draw);
    return () => {
      window.clearTimeout(timer);
      v.removeEventListener("seeked", draw);
    };
  }, [video]);

  const gap = 10;
  const home: Point = {
    x: corner[1] === "l" ? gap : stage.w - size - gap,
    y: corner[0] === "t" ? gap + clearTop : stage.h - size - gap - clearBottom,
  };
  const at = drag ?? home;
  return (
    <canvas
      ref={canvas}
      width={240}
      height={240}
      aria-hidden
      className={cn(
        "absolute left-0 top-0 cursor-grab touch-none rounded-full bg-surface shadow-[0_4px_18px_rgb(0_0_0/0.45)] active:cursor-grabbing",
        !drag && "transition-transform duration-300 ease-[var(--ease-out)] motion-reduce:transition-none",
      )}
      style={{ width: size, height: size, transform: `translate3d(${at.x}px,${at.y}px,0)` }}
      onPointerDown={(e) => {
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        const p = local(e);
        grip.current = { x: p.x - at.x, y: p.y - at.y };
        setDrag(at);
      }}
      onPointerMove={(e) => {
        if (!drag) return;
        const p = local(e);
        setDrag({ x: p.x - grip.current.x, y: p.y - grip.current.y });
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
        if (drag) onCorner(`${drag.y + size / 2 < stage.h / 2 ? "t" : "b"}${drag.x + size / 2 < stage.w / 2 ? "l" : "r"}`);
        setDrag(null);
      }}
      onPointerCancel={() => setDrag(null)}
    />
  );
}
