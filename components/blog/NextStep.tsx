import Link from "next/link";
import type { NextStep as Step } from "@/lib/article-next";

/** Straight after the last paragraph: the one page to read next, as one large line. See lib/article-next.ts. */
export function NextStep({ step }: { step: Step }) {
  return (
    <nav aria-label="Next" className="mt-14">
      <Link
        href={step.href}
        className="group flex items-center justify-between gap-6 rounded-lg py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold"
      >
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-faint">Next</span>
          <span className="mt-1.5 block text-balance text-2xl font-bold leading-tight text-ink md:text-3xl">{step.title}</span>
          {step.note && <span className="mt-2 block text-base text-muted-foreground">{step.note}</span>}
        </span>
        <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" className="h-7 w-7 shrink-0 text-gold transition-transform duration-200 ease-[var(--ease-out)] motion-safe:group-hover:translate-x-1">
          <path d="M9 5l7 7-7 7" />
        </svg>
      </Link>
    </nav>
  );
}
