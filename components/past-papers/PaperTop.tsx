"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * The top of a paper page. On a phone the paper itself has to be on the first
 * screen, so the search and the year, session, paper and variant buttons fold
 * behind "Change paper" and open in place, under the title. From tablet width
 * up everything shows, as before. Closed or open, every link stays in the HTML.
 */
export function PaperTop({ back, share, search, phoneSearch, header, picker }: { back: ReactNode; share: ReactNode; search: ReactNode; phoneSearch: ReactNode; header: ReactNode; picker: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="flex min-h-11 items-center justify-between gap-3">
        {back}
        <div className="flex shrink-0 items-center sm:hidden">
          <button
            type="button"
            aria-expanded={open}
            aria-controls="paper-picker"
            onClick={() => setOpen(!open)}
            className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-semibold text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"
          >
            {open ? "Close" : "Change paper"}
          </button>
          {share}
        </div>
        {/* On the website the menu bar has the search box, a line above this one. */}
        <div className="app-only hidden sm:block sm:w-[320px]">{search}</div>
      </div>
      <div className="sm:mt-5">{header}</div>
      <div id="paper-picker" className={cn("mt-4 sm:mt-7", !open && "max-sm:hidden")}>
        <div className="mb-4 sm:hidden">{phoneSearch}</div>
        {picker}
      </div>
      {/* Scripts off: the button can't open the panel, so it is simply open. */}
      <noscript dangerouslySetInnerHTML={{ __html: "<style>#paper-picker{display:block!important}</style>" }} />
    </>
  );
}
