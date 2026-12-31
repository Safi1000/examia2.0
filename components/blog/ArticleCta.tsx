import { StartLink, StartWords } from "@/components/study/NextStart";
import { startsSoon } from "@/lib/next-start";
import Link from "next/link";
import { TrackedLink } from "@/components/landing/TrackedLink";
import { waLink, waTextLink, type LevelName, type SubjectName } from "@/lib/landing";
import { SUBJECT_PAGES, levelPath, levelSlugFor } from "@/lib/subjects";
import { noWeeklyClass } from "@/lib/timetable";

/**
 * The two quiet lines in an article, where a gold trial box used to be. No box and no button:
 * the navigation bar keeps "Book free trial".
 */
const link =
  "font-semibold text-ink underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:decoration-current focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

/** Where the writer put <BookingBox />, in an article with no exam question of its own. */
export function AskLine({ slug, topic }: { slug: string; topic: string }) {
  return (
    <p className="my-10 text-base leading-relaxed text-muted-foreground">
      Stuck on this?{" "}
      <TrackedLink href={waTextLink(`Hi, I read your article on ${topic}. I have a question.`)} props={{ from: `blog:${slug}:ask` }} className={link}>
        Ask me on WhatsApp
      </TrackedLink>
      .
    </p>
  );
}

/** The same quiet line under a key term. */
export function AskTermLine({ slug, term }: { slug: string; term: string }) {
  return (
    <p className="mt-10 text-base leading-relaxed text-muted-foreground">
      Still not clear?{" "}
      <TrackedLink href={waTextLink(`Hi, I read your page on ${term}. I have a question.`)} props={{ from: `key-term:${slug}:ask` }} className={link}>
        Ask me on WhatsApp
      </TrackedLink>
      .
    </p>
  );
}

/**
 * Part of the author line. A plain Link on purpose: TrackedLink would count as a WhatsApp lead.
 * A subject and level with no weekly class on the timetable says so, and there the link is WhatsApp.
 */
export function ClassLine({ subject, level }: { subject: SubjectName; level: LevelName }) {
  const page = SUBJECT_PAGES.find((p) => p.subject === subject);
  const none = noWeeklyClass(level, subject);
  if (none && startsSoon(level, subject))
    return (
      <p className="mt-1.5 text-base leading-relaxed text-muted-foreground">
        <StartWords kind="foot" />{" "}
        <StartLink from="blog:next_start" className={link}>
          Message me to join
        </StartLink>
        .
      </p>
    );
  if (none)
    return (
      <p className="mt-1.5 text-base leading-relaxed text-muted-foreground">
        {none}{" "}
        <TrackedLink href={waLink({ subject, level })} props={{ from: "blog:no_class", subject, level }} className={link}>
          Message me for the next one
        </TrackedLink>
        .
      </p>
    );
  const classes = `${level === "O Level / IGCSE" ? "O Level and IGCSE" : "A Level"} ${subject} classes`;
  return (
    <p className="mt-1.5 text-base leading-relaxed text-muted-foreground">
      I teach {subject} live, with a test every week that I mark myself. See my{" "}
      <Link prefetch={false} href={page ? levelPath(page.slug, levelSlugFor(level)) : "/online-classes"} className={link}>
        {classes}
      </Link>
      .
    </p>
  );
}
