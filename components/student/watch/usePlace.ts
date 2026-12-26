"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PIECES, markWatched, newPlace, savePlaceHere, type Place } from "@/lib/watch-place";

/**
 * Counts what was really watched and keeps the student's place: on this device
 * every few seconds, on their account when they pause, leave or a minute passes.
 */
export function usePlace(
  who: string,
  recKey: string,
  from: Place | null,
  onKeep: (p: Place, seconds: number) => void,
) {
  const [seen, setSeen] = useState<boolean[]>(() => from?.c ?? newPlace(0).c);
  const at = useRef({ s: from?.s ?? 0, d: from?.d ?? 0, c: from?.c ?? newPlace(0).c, last: null as number | null, sec: 0, here: 0, kept: 0, moved: false });
  const keep = useRef(onKeep);
  useEffect(() => {
    keep.current = onKeep;
  }, [onKeep]);

  /** Save now. On the account too when `everywhere`. */
  const save = useCallback(
    (everywhere: boolean | "pause") => {
      const a = at.current;
      if (!a.d || !a.moved) return;
      const now = Date.now();
      const p: Place = { s: a.s, d: a.d, c: a.c, at: now };
      a.here = now;
      savePlaceHere(who, recKey, p);
      // The account copy at most every 20 seconds while they pause and play; always when they leave.
      if (!everywhere || (everywhere === "pause" && a.kept && now - a.kept < 20_000)) return;
      a.kept = now;
      a.moved = false;
      const sec = a.sec;
      a.sec = 0;
      keep.current(p, sec);
    },
    [who, recKey],
  );

  /** The video's length is known. A different length means it is a different video: old ticks don't count. */
  const length = useCallback((d: number) => {
    const a = at.current;
    if (a.d && Math.abs(a.d - d) > 5) {
      a.c = Array(PIECES).fill(false);
      a.s = 0;
      setSeen(a.c);
    }
    a.d = d;
  }, []);

  /** Playback reached `t`. `playing` false (or after a jump) moves the place without counting. */
  const reach = useCallback(
    (t: number, rate: number, playing: boolean) => {
      const a = at.current;
      const step = a.last === null ? 0 : t - a.last;
      if (playing && step > 0 && step < 3 * rate + 0.5) {
        const c = markWatched(a.c, a.d, a.last!, t);
        if (c !== a.c) {
          a.c = c;
          setSeen(c);
        }
        a.sec += step / rate;
      }
      a.last = t;
      if (t !== a.s) {
        a.s = t;
        a.moved = true;
      }
      const now = Date.now();
      if (!a.kept) a.kept = now;
      if (now - a.kept > 60_000) save(true);
      else if (now - a.here > 5000) save(false);
    },
    [save],
  );
  const jump = useCallback(() => {
    at.current.last = null;
  }, []);

  // Leaving in any way (another app, closing the tab, closing the player) keeps the place.
  useEffect(() => {
    const hide = () => document.visibilityState === "hidden" && save(true);
    const leave = () => save(true);
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", leave);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", leave);
      save(true);
    };
  }, [save]);

  return { seen, reach, jump, length, save };
}
