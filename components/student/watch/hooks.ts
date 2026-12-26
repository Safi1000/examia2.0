"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { FULL, LOOK_H, LOOK_W, findBoard, sameView, type BoardView } from "@/lib/board-view";

/** Follows a media query ("(pointer: coarse)"). */
export function useMedia(query: string): boolean {
  const follow = useCallback(
    (tell: () => void) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", tell);
      return () => m.removeEventListener("change", tell);
    },
    [query],
  );
  return useSyncExternalStore(
    follow,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** The size of an element, kept up to date. */
export function useSize(ref: React.RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const look = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    look.observe(el);
    return () => look.disconnect();
  }, [ref]);
  return size;
}

/**
 * Where the board is in the picture right now. Looks at a tiny copy of the
 * frame about once a second, and right after a jump. The picture only moves
 * when looks in a row agree, so a passing dark slide changes nothing.
 */
export function useBoardView(ref: React.RefObject<HTMLVideoElement | null>, on: boolean): BoardView | null {
  const [view, setView] = useState<BoardView | null>(null);
  const shown = useRef<BoardView | null>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v || !on) return;
    const c = document.createElement("canvas");
    c.width = LOOK_W;
    c.height = LOOK_H;
    const g = c.getContext("2d", { willReadFrequently: true });
    let maybe: BoardView | null = null;
    let same = 0;
    let first = true;
    let timer = 0;
    let blocked = !g;
    const look = () => {
      if (blocked || !g || v.readyState < 2 || v.seeking) return;
      let now: BoardView | null;
      try {
        g.drawImage(v, 0, 0, LOOK_W, LOOK_H);
        now = findBoard(g.getImageData(0, 0, LOOK_W, LOOK_H).data);
      } catch {
        blocked = true; // The browser won't let the picture be read: show it whole.
        return;
      }
      if (sameView(now, shown.current)) {
        same = 0;
        maybe = shown.current;
        first = false;
        return;
      }
      same = sameView(now, maybe) ? same + 1 : 1;
      maybe = now;
      // Losing the board takes three looks, finding it two: a flash of dark is not the end of the lesson.
      if (same < (now ? 2 : 3)) return;
      same = 0;
      first = false;
      shown.current = now;
      setView(now);
    };
    const tick = () => {
      look();
      timer = window.setTimeout(tick, first || same ? 260 : v.paused ? 1500 : 900);
    };
    const jumped = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(tick, 60);
    };
    timer = window.setTimeout(tick, 200);
    v.addEventListener("seeked", jumped);
    return () => {
      window.clearTimeout(timer);
      v.removeEventListener("seeked", jumped);
    };
  }, [ref, on]);
  return on ? view : null;
}

export const boxOf = (view: BoardView | null, big: boolean) => (big && view ? view.board : FULL);
