"use client";

import { useEffect } from "react";
import { ViewerBoard } from "@/components/board/Whiteboard";
import { useBoardRoom } from "@/components/board/TeachGate";

/**
 * The class window for Meet (17 Dec 2026): the board alone, following the tablet, in the 4:3 shape
 * Meet's recording gives a shared board, so the board fills that box instead of half of it.
 * It keeps itself in that shape (a window the board opened may set its own size), and draws on
 * plain paper with a slightly bolder pen, which come through Meet's video sharper.
 */
export function ClassWindow() {
  const room = useBoardRoom();

  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | null = null;
    const snap = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (!w || !h) return;
      const want = Math.round((h * 4) / 3);
      if (Math.abs(want - w) > 3) {
        try {
          window.resizeBy(want - w, 0);
        } catch {}
      }
    };
    const later = () => {
      if (t) clearTimeout(t);
      t = setTimeout(snap, 400);
    };
    snap();
    window.addEventListener("resize", later);
    return () => {
      if (t) clearTimeout(t);
      window.removeEventListener("resize", later);
    };
  }, []);

  return room ? <ViewerBoard room={room} present sharp /> : null;
}
