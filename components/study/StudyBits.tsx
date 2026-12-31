import Link from "next/link";
import type { ReactNode } from "react";
import { BookButton } from "@/components/landing/BookingModal";
import { TrackedLink } from "@/components/landing/TrackedLink";
import { waLink, type LevelName, type SubjectName } from "@/lib/landing";
import { SUBJECT_PAGES, tuitionPath } from "@/lib/subjects";
import { noWeeklyClass } from "@/lib/timetable";
import { startsSoon } from "@/lib/next-start";
import { StartLink, StartWords } from "@/components/study/NextStart";

/** Shared pieces for the public study pages (thresholds, guides, city pages). */
export function Crumbs({ trail }: { trail: Array<{ name: string; href?: string }> }) {
  return (
    <nav aria-label="Breadcrumb" className="text-sm text-faint">
      {trail.map((t, i) => (
        <span key={t.name}>
          {i > 0 && <span aria-hidden className="mx-2">/</span>}
          {t.href ? (
            <Link prefetch={false} href={t.href} className="transition-colors duration-150 hover:text-foreground">
              {t.name}
            </Link>
          ) : (
            <span aria-current="page" className="text-muted-foreground">
              {t.name}
            </span>
          )}
        </span>
      ))}
    </nav>
  );
}

export function Section({ title, id, children, intro }: { title: string; id?: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} className="mt-16 scroll-mt-24">
      <h2 className="text-2xl font-bold leading-tight text-foreground md:text-3xl">{title}</h2>
      {intro && <div className="mt-3 max-w-[68ch] text-lg leading-relaxed text-muted-foreground">{intro}</div>}
      <div className="mt-6">{children}</div>
    </section>
  );
}

/** A table that scrolls sideways on its own on a phone, never the page. */
export function Table({ head, rows, caption }: { head: ReactNode[]; rows: ReactNode[][]; caption?: string }) {
  // Short tables (3 columns or fewer) read as a list on a phone: nothing runs
  // off the edge, nothing to swipe. Wider tables keep the sideways scroll.
  const stack = head.length <= 3;
  return (
    <>
      {stack && (
        <ul className="sm:hidden" aria-label={caption}>
          {rows.map((r, i) => (
            <li key={i} className={i > 0 ? "border-t border-hairline py-4" : "pb-4"}>
              <p className="font-semibold text-foreground">{r[0]}</p>
              {r.slice(1).map((c, j) => (
                <p key={j} className={j === 0 ? "mt-1 tabular-nums text-body" : "mt-0.5 text-muted-foreground"}>
                  {c}
                </p>
              ))}
            </li>
          ))}
        </ul>
      )}
      <div className={(stack ? "hidden sm:block " : "") + "overflow-x-auto rounded-tile border border-hairline"}>
      <table className="w-full min-w-[480px] border-collapse text-left text-base">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead className="bg-card-raised">
          <tr>
            {head.map((h, i) => (
              <th key={i} scope="col" className="whitespace-nowrap px-4 py-3 text-sm font-semibold text-muted-foreground">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-hairline">
              {r.map((c, j) =>
                j === 0 ? (
                  <th key={j} scope="row" className="whitespace-nowrap px-4 py-3 font-semibold text-foreground">
                    {c}
                  </th>
                ) : (
                  <td key={j} className="whitespace-nowrap px-4 py-3 tabular-nums text-body">
                    {c}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </>
  );
}

const gold =
  "inline-flex min-h-12 w-full items-center justify-center rounded-full bg-gold px-7 text-base font-semibold text-on-brand transition-[background-color,transform] duration-150 ease-[var(--ease-out)] hover:bg-gold-hover active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold sm:w-auto";

const quietLink =
  "font-semibold text-ink underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:decoration-current";

/**
 * One quiet line at the foot of a reference page. A plain Link on purpose: TrackedLink would count as a WhatsApp lead.
 * `level` is the page's own ("O Level", "IGCSE", "AS and A Level"): with no weekly class there, the line says so.
 */
export function QuietClassLine({ subject, level }: { subject?: SubjectName; level?: string }) {
  const page = subject ? SUBJECT_PAGES.find((p) => p.subject === subject) : undefined;
  const none = subject && level ? noWeeklyClass(level, subject) : null;
  if (none && startsSoon(level, subject))
    return (
      <p className="mt-16 max-w-[56ch] text-base leading-relaxed text-muted-foreground">
        <StartWords kind="foot" />{" "}
        <StartLink from="study:next_start" className={quietLink}>
          Message me to join
        </StartLink>
        , or{" "}
        <Link prefetch={false} href={page ? tuitionPath(page.slug) : "/online-classes"} className={quietLink}>
          see what my {subject} classes cover
        </Link>
        .
      </p>
    );
  if (none)
    return (
      <p className="mt-16 max-w-[56ch] text-base leading-relaxed text-muted-foreground">
        {none}{" "}
        <TrackedLink href={waLink({ subject, level: /O Level|IGCSE/.test(level!) ? "O Level / IGCSE" : undefined })} props={{ from: "study:no_class", subject }} className={quietLink}>
          Message me for the next one
        </TrackedLink>
        , or{" "}
        <Link prefetch={false} href={page ? tuitionPath(page.slug) : "/online-classes"} className={quietLink}>
          see what my {subject} classes cover
        </Link>
        .
      </p>
    );
  return (
    <p className="mt-16 max-w-[56ch] text-base leading-relaxed text-muted-foreground">
      My {page ? `${page.subject} classes` : "classes"} are live, with a test every week that I mark myself.{" "}
      <Link prefetch={false} href={page ? tuitionPath(page.slug) : "/online-classes"} className={quietLink}>
        {page ? "See what they cover" : "See how they work"}
      </Link>
      .
    </p>
  );
}

/**
 * The one ask on a study page: a free trial lesson. `classes` adds one quiet line
 * linking to the online classes pages (leave it off on those pages themselves),
 * and to the subject's tuition page when `subject` is set.
 */
export function TrialBox({
  from,
  subject,
  level,
  title,
  body,
  classes,
  noClass,
  starts,
}: {
  from: string;
  subject?: SubjectName;
  level?: LevelName;
  title: ReactNode;
  body: ReactNode;
  classes?: boolean;
  /** This subject and level has no weekly class just now: the button opens WhatsApp instead of the booking form. */
  noClass?: boolean;
  /** It has a start date (lib/next-start.ts): the button joins that class. */
  starts?: boolean;
}) {
  const tuition = subject ? SUBJECT_PAGES.find((p) => p.subject === subject) : undefined;
  return (
    <aside className="mt-16 rounded-card border border-hairline bg-card-raised p-6 md:p-10">
      <h2 className="max-w-[24ch] text-2xl font-bold leading-tight text-foreground md:text-3xl">{title}</h2>
      <p className="mt-3 max-w-[56ch] text-lg leading-relaxed text-muted-foreground">{body}</p>
      <div className="mt-7">
        {starts ? (
          <StartLink from={`${from}:next_start`} className={gold} />
        ) : noClass ? (
          <TrackedLink href={waLink({ subject, level })} props={{ from: `${from}:no_class`, subject, level }} className={gold}>
            Message me on WhatsApp
          </TrackedLink>
        ) : (
          <BookButton from={from} subject={subject} level={level} className={gold}>
            Book your free trial lesson
          </BookButton>
        )}
      </div>
      {classes && (
        <p className="mt-5 text-base leading-relaxed text-muted-foreground">
          {tuition && (
            <>
              See what my{" "}
              <Link prefetch={false} href={tuitionPath(tuition.slug)} className={quietLink}>
                {tuition.subject} classes
              </Link>{" "}
              cover, and how the{" "}
            </>
          )}
          {!tuition && <>See how the </>}
          <Link prefetch={false} href="/online-classes" className={quietLink}>
            online classes
          </Link>{" "}
          work, with class times for Pakistan and for{" "}
          <Link prefetch={false} href="/online-classes/gulf" className={quietLink}>
            students in the Gulf
          </Link>
          .
        </p>
      )}
    </aside>
  );
}
