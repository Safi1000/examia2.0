import type { ReactNode } from "react";
import type { ExamPaper } from "@/lib/exam-dates";
import { componentCodes, dateLong, dateShort, weekdayShort } from "@/lib/exam-timetable";

export const examTime = (m: number) => (m < 60 ? `${m} minutes` : `${Math.floor(m / 60)} hour${m >= 120 ? "s" : ""}${m % 60 ? ` ${m % 60} minutes` : ""}`);

/**
 * Exam papers in date order: the date, the paper with its component codes and
 * length, and whatever the page adds on the right (a link to practise it).
 * `first` marks one row with the page's single gold dot.
 */
export function ExamDateList({ papers, name, extra, first }: { papers: ExamPaper[]; name: (p: ExamPaper) => ReactNode; extra?: (p: ExamPaper) => ReactNode; first?: ExamPaper }) {
  return (
    <ol className="space-y-6">
      {papers.map((p) => (
        <li key={`${p.codes}-${p.date}`} className="grid gap-x-8 gap-y-1 sm:grid-cols-[12.5rem_minmax(0,1fr)] sm:items-baseline">
          <time dateTime={p.date} className="flex items-baseline gap-2.5 text-lg font-semibold tabular-nums text-foreground">
            <span aria-hidden className={`h-2.5 w-2.5 shrink-0 self-center rounded-full ${first === p ? "bg-gold" : "bg-transparent"}`} />
            <span className="sm:hidden">{dateLong(p.date, false)}</span>
            <span className="hidden sm:inline">
              {weekdayShort(p.date)} {dateShort(p.date)}
            </span>
          </time>
          <div className="pl-5 sm:pl-0">
            <p className="text-lg font-semibold leading-snug text-foreground">{name(p)}</p>
            <p className="mt-0.5 text-base tabular-nums leading-relaxed text-muted-foreground">
              {componentCodes(p).join(" and ")}, {examTime(p.minutes)}
              {p.multipleChoice ? ", multiple choice" : ""}
            </p>
            {extra ? <div className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-base">{extra(p)}</div> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
