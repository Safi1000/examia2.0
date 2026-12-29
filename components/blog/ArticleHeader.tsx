import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { articleCodes } from "@/lib/article-codes";
import type { Article } from "@/lib/blog";
import { articleH1 } from "@/lib/article-h1";
import { formatDate } from "@/lib/blog";
import "./article.css";

/**
 * The top of every article, kept editorial and quiet: subject, short title (lib/article-h1.ts), then my
 * name with the date and reading time. One authored moment: the gold ring
 * around my photo and the rule under the byline draw themselves once.
 * Server rendered; the motion is CSS only and skipped with reduced motion.
 */

const d = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;

/** 32 px on a phone, 44 px from there up. */
function Portrait() {
  const size = 44;
  const r = size / 2 - 1.5;
  return (
    <span className="ah-photo relative inline-block h-8 w-8 shrink-0 md:h-11 md:w-11">
      <svg aria-hidden viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 h-full w-full -rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth="1" className="ah-ring-track" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth="1.5" strokeLinecap="round" pathLength={1} className="ah-ring" />
      </svg>
      <span className="absolute inset-[3px] overflow-hidden rounded-full bg-card md:inset-[4px]">
        <Image src="/hamza.jpg" alt="" fill sizes={`${size}px`} priority className="object-cover object-top" />
      </span>
    </span>
  );
}

export function ArticleHeader({ a }: { a: Article }) {
  const when = a.updated ?? a.date;
  return (
    <header className="mt-6 md:mt-14">
      <p className="ah-in text-sm font-semibold" style={d(0)}>
        <span className="text-gold">{a.subject}</span>
        <span className="text-faint">
          <span aria-hidden className="mx-2">/</span>
          <span className="tabular-nums">{articleCodes(a.code)}</span>
        </span>
      </p>

      <h1 className="ah-title mt-3 text-balance text-[2rem] font-bold leading-[1.1] md:mt-5 md:leading-[1.06] tracking-[-0.022em] text-ink md:text-[3.25rem]">
        {articleH1(a)}
      </h1>

      <div className="ah-in mt-5 flex md:mt-9 items-center gap-3" style={d(160)}>
        <Portrait />
        <div className="min-w-0 leading-tight">
          <Link
            href="/about"
            className="text-[0.95rem] font-semibold text-ink underline decoration-transparent underline-offset-4 transition-colors duration-200 hover:decoration-current focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
          >
            Hamza Sadakat
          </Link>
          <p className="mt-1 text-sm text-faint">
            {a.updated ? "Updated " : ""}
            <time dateTime={when}>{formatDate(when)}</time>
<span className="ml-2.5">{a.minutes} min read</span>
          </p>
        </div>
      </div>

      <div aria-hidden className="ah-rule mt-9 hidden h-px w-full md:block" />
    </header>
  );
}
