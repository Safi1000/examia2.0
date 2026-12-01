"use client";

import { useId, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface PaperTab {
  id: string;
  label: string;
  content: ReactNode;
}

/**
 * One toggle for everything written about a paper (worked solution, questions,
 * grade thresholds, lost marks), one panel on screen at a time. Every panel
 * stays in the page's HTML, so search engines and "find in page" still see it.
 */
export function PaperTabs({ tabs, className }: { tabs: PaperTab[]; className?: string }) {
  const [on, setOn] = useState(tabs[0]?.id);
  const uid = useId();
  if (!tabs.length) return null;
  if (tabs.length === 1) return <div className={className}>{tabs[0].content}</div>;

  return (
    <div className={className}>
      <div role="tablist" aria-label="About this paper" className="inline-flex max-w-full gap-0.5 overflow-x-auto rounded-full bg-white/[0.05] p-1 [scrollbar-width:none]">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`${uid}-t-${t.id}`}
            aria-selected={on === t.id}
            aria-controls={`${uid}-p-${t.id}`}
            onClick={() => setOn(t.id)}
            className={cn(
              "min-h-11 shrink-0 whitespace-nowrap rounded-full px-4 text-sm font-semibold transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold",
              on === t.id ? "bg-white/[0.09] text-foreground" : "text-muted-foreground hover:bg-white/5 hover:text-foreground",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div key={t.id} role="tabpanel" id={`${uid}-p-${t.id}`} aria-labelledby={`${uid}-t-${t.id}`} hidden={on !== t.id} className="[&>section]:mt-6">
          {t.content}
        </div>
      ))}
    </div>
  );
}
