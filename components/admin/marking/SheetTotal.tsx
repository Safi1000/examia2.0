"use client";

import { useEffect, useEffectEvent } from "react";

/** Keeps the paper's own total in step with the marks given part by part: only once nothing is missing, never a half total. */
export function SheetTotal({ total, saved, on, send }: { total: number | null; saved: number | undefined; on: boolean; send: (n: number | null) => void }) {
  const go = useEffectEvent((n: number | null) => {
    if (on && (n ?? undefined) !== saved) send(n);
  });
  useEffect(() => go(total), [total, on]);
  return null;
}
