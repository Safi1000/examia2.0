import type { MouseEvent as Click } from "react";

/**
 * For a link that opens something on the page instead of leaving it (the site menu).
 * Next.js stops the browser's own jump on every link, so the loading line
 * (components/RouteProgress.tsx) can't tell these apart by itself.
 */
const held = new WeakSet<Event>();
export function holdClick(e: Click) {
  e.preventDefault();
  held.add(e.nativeEvent);
}
export const wasHeld = (e: Event) => held.has(e);
