import Link from "next/link";
import { cn } from "@/lib/cn";
import { EXAMINER_REPORTS, reportHref } from "@/lib/examiner-reports";
import {
  filesFor,
  paperHref,
  seriesHref,
  sessionKey,
  sessionLabel,
  type Paper,
  type PaperSession,
  type PastPaperSyllabus,
} from "@/lib/past-papers";
import { directPaperPdf } from "@/lib/paper-files";
import { THRESHOLD_PAGES, sessionsOf, type Session } from "@/lib/threshold-pages";

/*
 * Moving around one paper's series, server-rendered (no script):
 * PaperPicker sits above the viewer (year, session, paper and variant toggles),
 * SessionFiles below it (every file this series has on the site).
 * Links only to files and pages that exist in the data. The viewer remembers
 * Paper, Mark scheme or Side by side, so switching keeps the same view.
 */

const SHORT: Record<PaperSession["s"], string> = { m: "Feb/Mar", s: "May/Jun", w: "Oct/Nov" };
const ORDER: PaperSession["s"][] = ["m", "s", "w"];

const group = "inline-flex max-w-full gap-0.5 overflow-x-auto rounded-full bg-white/[0.05] p-1 [scrollbar-width:none]";
const chip =
  "inline-flex min-h-10 min-w-11 shrink-0 items-center justify-center whitespace-nowrap rounded-full px-3.5 text-sm font-semibold tabular-nums transition-colors duration-150 pointer-coarse:min-h-11 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";
const chipOff = "text-muted-foreground hover:bg-white/5 hover:text-foreground";
const chipOn = "bg-white/[0.09] text-foreground";
const chipNone = "cursor-default text-faint opacity-40";

const Chevron = ({ back }: { back?: boolean }) => (
  <svg aria-hidden viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={back ? "M10 3 5 8l5 5" : "m6 3 5 5-5 5"} />
  </svg>
);

/**
 * The closest paper to the one on screen that also fits `want`: same paper
 * number, variant, session and year where it can, the nearest year where it can't.
 */
function closest(all: Paper[], p: Paper, want: (o: Paper) => boolean): Paper | null {
  let best: Paper | null = null;
  let top = -Infinity;
  for (const o of all) {
    if (!want(o)) continue;
    const score =
      (o.num === p.num ? 1000 : 0) +
      (o.session.y === p.session.y ? 300 : 0) +
      (o.session.s === p.session.s ? 100 : 0) +
      (o.pv.slice(-1) === p.pv.slice(-1) ? 30 : 0) -
      Math.abs(o.session.y - p.session.y);
    if (score > top) {
      top = score;
      best = o;
    }
  }
  return best;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="pl-1 text-xs font-semibold text-faint">{label}</span>
      {children}
    </div>
  );
}

/** One choice in a toggle: the page it opens, or a greyed step when that paper was never set. */
function Choice({ slug, to, on, label, say }: { slug: string; to: Paper | null; on: boolean; label: string; say: string }) {
  if (on)
    return (
      <span aria-current="page" className={cn(chip, chipOn)}>
        {label}
      </span>
    );
  if (!to)
    return (
      <span aria-disabled className={cn(chip, chipNone)} title={`No ${say}`}>
        {label}
      </span>
    );
  return (
    <Link prefetch={false} href={paperHref(slug, to)} className={cn(chip, chipOff)} aria-label={say} title={say}>
      {label}
    </Link>
  );
}

/**
 * The toggles above the viewer: year, session, paper and variant. Server-rendered
 * links, so every step is a real page. Each choice keeps the rest of what is on
 * screen where that paper exists; the viewer remembers Paper, Mark scheme or
 * Side by side, so switching keeps the same view.
 */
export function PaperPicker({ s, all, p, numbers }: { s: PastPaperSyllabus; all: Paper[]; p: Paper; numbers: Array<{ num: string; title: string | null }> }) {
  const y = p.session.y;
  const years = [...new Set(all.filter((o) => o.num === p.num).map((o) => o.session.y))].sort((a, b) => a - b);
  const olderY = years.filter((x) => x < y).at(-1);
  const newerY = years.find((x) => x > y);
  const older = olderY ? closest(all, p, (o) => o.num === p.num && o.session.y === olderY) : null;
  const newer = newerY ? closest(all, p, (o) => o.num === p.num && o.session.y === newerY) : null;
  const variants = all.filter((o) => sessionKey(o.session) === sessionKey(p.session) && o.num === p.num);
  const arrow = cn(chip, "px-0");

  return (
    <nav aria-label="Choose a paper" className="flex flex-wrap gap-x-7 gap-y-4">
      <Row label="Year">
        <div className={group}>
          {older ? (
            <Link prefetch={false} href={paperHref(s.slug, older)} className={cn(arrow, chipOff)} aria-label={`${olderY}, the year before`} title={`${olderY}`}>
              <Chevron back />
            </Link>
          ) : (
            <span aria-hidden className={cn(arrow, chipNone)}><Chevron back /></span>
          )}
          <span aria-current="page" className={cn(chip, chipOn, "min-w-16")}>
            {y}
          </span>
          {newer ? (
            <Link prefetch={false} href={paperHref(s.slug, newer)} className={cn(arrow, chipOff)} aria-label={`${newerY}, the year after`} title={`${newerY}`}>
              <Chevron />
            </Link>
          ) : (
            <span aria-hidden className={cn(arrow, chipNone)}><Chevron /></span>
          )}
        </div>
      </Row>
      <Row label="Session">
        <div className={group}>
          {ORDER.map((k) => (
            <Choice key={k} slug={s.slug} on={k === p.session.s} to={closest(all, p, (o) => o.num === p.num && o.session.y === y && o.session.s === k)} label={SHORT[k]} say={`${SHORT[k]} ${y} paper`} />
          ))}
        </div>
      </Row>
      {numbers.length > 1 && (
        <Row label="Paper">
          <div className={group}>
            {numbers.map((n) => (
              <Choice key={n.num} slug={s.slug} on={n.num === p.num} to={closest(all, p, (o) => o.num === n.num)} label={n.num} say={`Paper ${n.num}${n.title ? `, ${n.title}` : ""}`} />
            ))}
          </div>
        </Row>
      )}
      {variants.length > 1 && (
        <Row label="Variant">
          <div className={group}>
            {variants.map((o) => (
              <Choice key={o.key} slug={s.slug} on={o.key === p.key} to={o} label={o.pv.slice(-1)} say={`Paper ${o.pv}`} />
            ))}
          </div>
        </Row>
      )}
    </nav>
  );
}

/** The grade threshold page's name for a series, when it has one ("June 2025"). */
const thresholdSession = (x: PaperSession) => `${x.s === "s" ? "June" : x.s === "w" ? "November" : "March"} ${x.y}` as Session;

export function SessionFiles({ s, all, p }: { s: PastPaperSyllabus; all: Paper[]; p: Paper }) {
  const k = sessionKey(p.session);
  const papers = all.filter((o) => sessionKey(o.session) === k);
  const f = filesFor(p);
  const report = EXAMINER_REPORTS.find((r) => r.code === s.code && r.series === k);
  const tp = THRESHOLD_PAGES.find((t) => t.code === s.code && t.syllabuses.some((x) => sessionsOf(x).includes(thresholdSession(p.session))));
  const extras = [
    report ? { href: reportHref(report), label: "Examiner report", internal: true } : f.er ? { href: directPaperPdf(f.er), label: "Examiner report (PDF)", internal: false } : null,
    tp ? { href: `/grade-thresholds/${tp.slug}`, label: "Grade thresholds", internal: true } : f.gt ? { href: directPaperPdf(f.gt), label: "Grade thresholds (PDF)", internal: false } : null,
  ].filter((x) => !!x);
  const count = papers.reduce((n, o) => n + 1 + (o.ms ? 1 : 0) + (o.insert ? 1 : 0), 0) + extras.length;
  /** For the paper already open, a plain # link: the viewer hears it and switches document. */
function FileLink({ here, href, doc, ...rest }: { here: boolean; href: string; doc: "qp" | "ms" | "in"; className: string; "aria-label": string; children: React.ReactNode }) {
  return here ? <a href={`#${doc}`} {...rest} /> : <Link prefetch={false} href={`${href}#${doc}`} {...rest} />;
}

const fileLink =
    "inline-flex min-h-11 min-w-11 items-center justify-center rounded-full px-2.5 text-sm font-semibold text-muted-foreground transition-colors duration-150 hover:bg-white/5 hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold";

  return (
    <section aria-labelledby="session-h" className="pc-surface mt-8 rounded-card px-4 pb-3 pt-4 sm:px-5">
      <h2 id="session-h" className="flex flex-wrap items-baseline justify-between gap-x-4 text-base font-semibold text-foreground">
        <span>
          Everything from{" "}
          <Link prefetch={false} href={seriesHref(s.slug, p.session)} className="underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:decoration-foreground">
            {sessionLabel(p.session)}
          </Link>
        </span>
        <span className="text-sm font-normal tabular-nums text-faint">
          {count} file{count === 1 ? "" : "s"}
        </span>
      </h2>
      <ul className="mt-2 grid grid-cols-1 gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
        {papers.map((o) => {
          const href = paperHref(s.slug, o);
          const here = o.key === p.key;
          return (
            <li key={o.key} className={cn("flex items-center justify-between gap-2 border-b border-hairline py-0.5", here && "-mx-2 rounded-tile border-transparent bg-white/[0.04] px-2")}>
              <span className="min-w-0 truncate text-sm tabular-nums text-foreground" aria-current={here ? "page" : undefined}>
                <span className="font-semibold">Paper {o.pv}</span>
                {o.title ? <span className="text-faint">, {o.title}</span> : null}
              </span>
              <span className="flex shrink-0">
                <FileLink here={here} href={href} doc="qp" className={fileLink} aria-label={`Paper ${o.pv} question paper`}>QP</FileLink>
                {o.ms && (
                  <FileLink here={here} href={href} doc="ms" className={fileLink} aria-label={`Paper ${o.pv} mark scheme`}>MS</FileLink>
                )}
                {o.insert && (
                  <FileLink here={here} href={href} doc="in" className={fileLink} aria-label={`Paper ${o.pv} insert`}>Insert</FileLink>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      {extras.length > 0 && (
        <p className="mt-2 flex flex-wrap gap-x-5">
          {extras.map((x) =>
            x.internal ? (
              <Link prefetch={false} key={x.href} href={x.href} className="inline-flex min-h-11 items-center text-sm font-semibold text-foreground underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:decoration-foreground">
                {x.label}
              </Link>
            ) : (
              <a key={x.href} href={x.href} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center text-sm font-semibold text-foreground underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:decoration-foreground">
                {x.label}
              </a>
            ),
          )}
        </p>
      )}
    </section>
  );
}
