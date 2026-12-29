"use client";

import Link from "next/link";
import { track } from "@/lib/landing";
import type { NextPaper } from "@/lib/past-papers";
import { useProgress } from "./progress";

const gold =
  "inline-flex min-h-12 items-center justify-center rounded-full bg-gold px-6 text-base font-semibold text-band-b transition-[background-color,transform] duration-150 hover:bg-gold-hover active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";
const link =
  "inline-flex min-h-11 items-center font-semibold text-foreground underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:decoration-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

/** The first paper on the list they have not done. */
export function useNextPaper(next: NextPaper[] | null): NextPaper | undefined {
  const { done } = useProgress();
  return next?.find((x) => !done[x.key]);
}
/** Straight to the questions: opening the next paper on its mark scheme would give the answers away. */
export function openNext(from: string) {
  try {
    sessionStorage.removeItem("ht-pp-view");
  } catch {}
  track("paper_next", { paper: from });
}

/**
 * What comes after the last page, inside the viewer: one thing to do now, or
 * the next paper they have not done. The caller says which; nothing shows when
 * there is neither.
 */
export function PaperEnd({ title, action, next, code }: { title?: string; action?: { label: string; onClick: () => void } | null; next: NextPaper[] | null; code: string }) {
  const up = useNextPaper(next);
  if (!action && !next?.length) return null;

  return (
    <div className="px-5 pb-16 pt-10 text-center">
      {title && action && <p className="mb-4 text-lg font-semibold text-foreground">{title}</p>}
      {action && (
        <button type="button" onClick={action.onClick} className={gold}>
          {action.label}
        </button>
      )}
      {next && next.length > 0 && (
        <div className={action ? "mt-6" : undefined}>
          {up ? (
            <>
              <Link
                prefetch={false}
                href={up.href}
                onClick={() => openNext(code)}
                className={action ? link : gold}
              >
                {`Next: ${up.code}`}
              </Link>
              {up.a && <p className="mt-1.5 text-sm tabular-nums text-muted-foreground">{`An A needed ${up.a.mark} of ${up.a.max}.`}</p>}
            </>
          ) : (
            <>
              <p className="text-base text-muted-foreground">{next.length < 12 ? "You have done them all." : "You have done the next 12."}</p>
              <Link prefetch={false} href="/past-papers/progress" className={link}>
                See your progress
              </Link>
            </>
          )}
        </div>
      )}
    </div>
  );
}
