/**
 * Exam eve: Home changes for one evening before each of the student's own
 * papers (lib/exam-dates.ts). Pure, so it can be checked with any clock.
 *
 * Pakistan time (UTC+5, no daylight saving):
 *   6 pm to 10 pm the day before: "eve", the calm card with the examiners' lines.
 *   10 pm to 4 am: "sleep", one line telling them to close the books.
 *   4 am to noon on the day: "morning", one line for the morning of the paper.
 * exam-dates.ts holds no session (morning or afternoon), so no time is shown.
 */
import { daysUntil, paperName, type ExamPaper } from "@/lib/exam-dates";
import { EXAM_EVE_TAKEAWAYS } from "@/lib/exam-eve-takeaways";

export type ExamEve = { kind: "eve" | "sleep" | "morning"; papers: ExamPaper[]; name: string; /** Past midnight: the paper is today. */ today?: boolean };

/** The hour (0 to 23) in Pakistan. */
const pkHour = (ms: number) => new Date(ms + 5 * 3_600_000).getUTCHours();

/** Which exam eve moment it is now, or null on any other evening. */
export function examEveNow(papers: ExamPaper[], nowMs: number): ExamEve | null {
  const h = pkHour(nowMs);
  const on = (days: number) => papers.filter((p) => daysUntil(p.date, nowMs) === days);
  const build = (kind: ExamEve["kind"], list: ExamPaper[], today = false): ExamEve | null =>
    list.length ? { kind, papers: list, name: list.map(paperName).join(" and "), ...(today ? { today } : {}) } : null;
  if (h >= 18) return build(h >= 22 ? "sleep" : "eve", on(1));
  if (h < 4) return build("sleep", on(0), true);
  if (h < 12) return build("morning", on(0));
  return null;
}

/** The past paper syllabus whose examiner reports speak for this paper (the portal's own codes, as in syllabus-progress). */
export function eveSyllabusCode(p: Pick<ExamPaper, "level" | "subject">): string {
  if (p.level === "O") return { Accounting: "0452", Economics: "0455", Business: "0450" }[p.subject];
  return { Accounting: "9706", Economics: "9708", Business: "9609" }[p.subject];
}

/** Three lines the examiners keep saying about this paper's syllabus (newest report), or none. */
export function eveTakeaways(p: Pick<ExamPaper, "level" | "subject">): string[] {
  return EXAM_EVE_TAKEAWAYS[eveSyllabusCode(p)]?.lines ?? [];
}

export const EXAM_EVE_COPY = {
  takeawaysIntro: "Three things the examiners keep saying about this paper:",
  button: "Ten minute last look",
  sleep: "You've done the work. Close the books and sleep. Good luck tomorrow.",
  /** The same line once it is past midnight, when the paper is today. */
  sleepToday: "You've done the work. Close the books and sleep. Good luck today.",
  morning: "Today's the day. Breakfast, pens, calculator. You've got this.",
};
