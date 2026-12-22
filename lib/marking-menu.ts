"use client";

import { useSyncExternalStore } from "react";

/** The side menu while marking: away by default, so the paper gets the whole screen; one button brings it back. */
let open = false;
const listeners = new Set<() => void>();
export function setMarkingMenu(v: boolean) {
  open = v;
  listeners.forEach((l) => l());
}
export const useMarkingMenu = () => useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), () => open, () => false);
/** The full screen marking page, where the menu, top bar and phone tabs step aside. */
export const isMarking = (path: string) => /^\/admin\/grading\/[^/]+/.test(path);
