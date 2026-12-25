import { formatClock, formatRelative } from "@/lib/time";

/** An open test's line. In the hour before the last start that still gives the full time, that time leads. */
export function closingMeta(closesAt: string, startBy: number | undefined, nowMs: number): { meta: string; urgent?: boolean } {
  if (startBy === undefined || nowMs < startBy - 3_600_000 || nowMs > startBy) return { meta: `Test, closes ${formatRelative(closesAt, nowMs)}` };
  return { meta: `Start by ${formatClock(startBy)}. Closes at ${formatClock(+new Date(closesAt))}.`, urgent: true };
}
