import { useSyncExternalStore } from "react";

/** Same rules as the tab, tab-tall and tab-wide variants in app/globals.css: a finger or pen screen, never a laptop. */
const TALL = "(any-pointer: coarse) and (min-device-height: 600px) and (min-width: 768px) and (max-width: 1099.98px)";
const WIDE = "(any-pointer: coarse) and (min-device-height: 600px) and (min-width: 1100px)";

const read = (): "tall" | "wide" | null => (window.matchMedia(WIDE).matches ? "wide" : window.matchMedia(TALL).matches ? "tall" : null);

function subscribe(changed: () => void) {
  const lists = [window.matchMedia(TALL), window.matchMedia(WIDE)];
  lists.forEach((m) => m.addEventListener("change", changed));
  return () => lists.forEach((m) => m.removeEventListener("change", changed));
}

/** How the teaching tablet is held, or null on a phone or laptop (and on the server). Follows a turn of the tablet. */
export const useTablet = () => useSyncExternalStore(subscribe, read, () => null);
