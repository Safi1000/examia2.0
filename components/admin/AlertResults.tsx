"use client";

import { Card } from "@/components/ui";
import { panelTitle } from "@/components/admin/surface";
import { GROUP_DONE, GROUP_LABEL, type AlertTotal } from "@/lib/alert-results";

/**
 * Hamza only: of the phone alerts sent this week, how many led to the thing
 * being done. Counted from work handed in and classes joined, so an alert
 * whose time isn't up yet is not in the figures.
 */
export function AlertResults({ totals }: { totals: AlertTotal[] }) {
  if (!totals.length) return null;
  return (
    <Card className="p-5 sm:p-6">
      <h2 className={panelTitle}>Alerts this week</h2>
      <p className="mt-0.5 text-sm text-ink-3">How many students did it after the alert on their phone.</p>
      <ul className="mt-4 space-y-3.5">
        {totals.map((t) => (
          <li key={t.group} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 text-sm sm:grid-cols-[9rem_minmax(0,1fr)_9.5rem]">
            <span className="text-base font-semibold text-ink">{GROUP_LABEL[t.group]}</span>
            <span aria-hidden className="h-2 overflow-hidden rounded-full bg-white/[0.08] max-sm:order-last max-sm:col-span-full">
              <span className="block h-full rounded-full bg-ink-2" style={{ width: `${Math.round((t.done / t.of) * 100)}%` }} />
            </span>
            <span className="text-right tabular-nums text-ink-2">
              {t.done} of {t.of} {GROUP_DONE[t.group]}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
