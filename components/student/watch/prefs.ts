"use client";

import { useCallback, useState } from "react";
import type { Corner } from "./FaceBubble";

/** How this student likes to watch, remembered on this device. */
export interface WatchPrefs {
  rate: number;
  /** The board fills the screen. Off: the recording as it is. */
  big: boolean;
  /** Show the camera in its round window. */
  face: boolean;
  corner: Corner;
  muted: boolean;
}
const KEY = "ht-watch-v1";
const usual: WatchPrefs = { rate: 1, big: true, face: true, corner: "tr", muted: false };

function read(): WatchPrefs {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<WatchPrefs>;
    return {
      rate: typeof p.rate === "number" && p.rate >= 0.5 && p.rate <= 2 ? p.rate : usual.rate,
      big: p.big !== false,
      face: p.face !== false,
      corner: p.corner && ["tl", "tr", "bl", "br"].includes(p.corner) ? p.corner : usual.corner,
      // Never remembered: a class that opens silent looks broken.
      muted: false,
    };
  } catch {
    return usual;
  }
}

export function useWatchPrefs() {
  const [now, setNow] = useState(read);
  const set = useCallback(
    (next: Partial<WatchPrefs>) =>
      setNow((o) => {
        const all = { ...o, ...next };
        try {
          localStorage.setItem(KEY, JSON.stringify({ ...all, muted: undefined }));
        } catch {}
        return all;
      }),
    [],
  );
  return { ...now, set };
}
