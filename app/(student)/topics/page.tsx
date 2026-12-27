"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useAuth } from "@/lib/auth-context";
import { useDatabase } from "@/lib/data/store";
import { studentById } from "@/lib/data/selectors";
import { chapterHref } from "@/lib/chapter-page";
import { syllabusProgress, type BookProgress } from "@/lib/syllabus-progress";
import { SyllabusCard, useTopicalIndex } from "@/components/student/SyllabusCard";
import { PageHeader, SectionTitle } from "@/components/student/PortalKit";
import { NavIcon } from "@/components/nav/NavIcons";
import { Icon } from "@/components/ui";
import { buttonClasses } from "@/components/ui/Button";

/** Ways to practise with no place of their own in the bar. */
const MORE = [
  { href: "/past-papers/topics", title: "Practice", detail: "Past paper questions by topic", Icon: NavIcon.Today },
  { href: "/past-papers", title: "Past papers", detail: "Every paper with answers", Icon: NavIcon.Tasks },
  { href: "/groundwork", title: "Focus timer", detail: "Study one thing at a time", Icon: NavIcon.Groundwork },
  { href: "/plan", title: "My plan", detail: "What each week is for, up to your exams", Icon: NavIcon.Plan },
];

/**
 * Topics (27 Dec 2026, the same place as the phone app's): the syllabus, one topic at a time. The newest
 * chapter with the one gold button, every chapter covered so far, then the other ways to practise.
 */
export default function TopicsPage() {
  const { session } = useAuth();
  const db = useDatabase();
  const student = session?.studentId ? studentById(db, session.studentId) : null;
  const books = useMemo(() => (student ? syllabusProgress(db, student) : []), [db, student]);
  const index = useTopicalIndex();
  if (!student) return null;

  // The newest chapter out, over all their subjects.
  const now = books.reduce<BookProgress | null>((a, b) => (b.latest && (!a?.latest || (b.latest.outAt ?? "") > (a.latest.outAt ?? "")) ? b : a), null);

  return (
    <div className="mx-auto max-w-3xl px-5 pb-16 pt-6 sm:px-6 sm:pt-8">
      <div className="rise space-y-10">
        <PageHeader title="Topics">Your syllabus, one topic at a time.</PageHeader>

        {now?.latest && (
          <section aria-labelledby="topic-now">
            <p className="text-sm font-semibold text-ink-3">Newest in {now.subject}</p>
            <h2 id="topic-now" className="mt-1 text-balance text-2xl font-bold tracking-[-0.025em] text-ink">
              {now.latest.name}
            </h2>
            <p className="mt-1.5 text-base text-ink-2">The notes, then past paper questions on it.</p>
            <Link href={chapterHref(now.key, now.latest.num)} className={buttonClasses({ size: "lg", fullWidth: true, className: "mt-5 sm:w-auto" })}>
              Open this topic
            </Link>
          </section>
        )}

        {books.length > 0 ? (
          <section aria-labelledby="topic-all">
            <SectionTitle id="topic-all">Your subjects</SectionTitle>
            <SyllabusCard books={books} index={index} />
          </section>
        ) : (
          <p className="text-base text-ink-2">Your topics show here once I add your level and subjects.</p>
        )}

        <section aria-labelledby="topic-more">
          <SectionTitle id="topic-more">More ways to practise</SectionTitle>
          <ul className="-mx-5 sm:-mx-6">
            {MORE.map((r) => (
              <li key={r.href}>
                <Link href={r.href} className="row-link flex min-h-[60px] items-center gap-4 rounded-tile px-5 py-3 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand sm:px-6">
                  <r.Icon className="h-5 w-5 shrink-0 text-ink-2" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-semibold text-ink">{r.title}</span>
                    <span className="block text-sm text-ink-3">{r.detail}</span>
                  </span>
                  <Icon.ChevronRight className="h-5 w-5 shrink-0 text-ink-3" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
