/// <reference types="react/canary" />
"use client";

import { ViewTransition, useState } from "react";

/**
 * Shared element move between a card and the page it opens (motion law 2:
 * grow the tapped thing into its next state). Give the card and the page the
 * same `page` word; the browser then moves one into the other. Browsers that
 * cannot do it just change page as before, and reduced motion switches it off
 * (see ::view-transition rules in app/globals.css).
 */
export function MorphTo({ page, children }: { page: string; children: React.ReactNode }) {
  return (
    <ViewTransition name={`page-${page}`} share="page-morph" default="none">
      {children}
    </ViewTransition>
  );
}

const entered = new Set<string>();

/**
 * True only the first time a screen is opened since the page was loaded. A
 * screen opened many times a day plays its entrance once, then is simply
 * there (motion law 7: the more often something is used, the less it moves).
 */
export function useFirstOpen(key: string): boolean {
  const [first] = useState(() => {
    if (entered.has(key)) return false;
    entered.add(key);
    return true;
  });
  return first;
}
