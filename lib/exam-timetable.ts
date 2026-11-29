import { EXAM_PAPERS, EXAM_SERIES, type ExamPaper } from "@/lib/exam-dates";
import { PAST_PAPER_SYLLABI, type PastPaperSyllabus } from "@/lib/past-papers";
import { fitDescription } from "@/lib/topic-seo";

/**
 * The public exam date pages (/tools/exam-timetable and one page per subject and
 * level). Every date, code and length is read from lib/exam-dates.ts, which was
 * copied from Cambridge's final timetable; nothing here is typed again. When
 * that file moves to the next series, these pages move with it.
 */

/** Cambridge's own timetable, the document lib/exam-dates.ts was copied from. */
export const TIMETABLE_SOURCE = "https://www.cambridgeinternational.org/Images/766282-june-2027-zone-4-timetable.pdf";
export const TIMETABLE_HUB = "/tools/exam-timetable";
/** The day these pages last changed (went live), for the sitemap; a later timetable check moves it on by itself. */
export const TIMETABLE_UPDATED = ["2026-11-29", EXAM_SERIES.checked].sort().at(-1)!;

export interface TimetableGroup {
  /** "AS Level", "A2" or "" when the page has one group. */
  label: string;
  papers: ExamPaper[];
  /** Whole days from the first paper of the group to the last. */
  spanDays: number;
}

export interface TimetablePage {
  slug: string;
  subject: ExamPaper["subject"];
  /** Syllabus codes as they are sat in this series: ["9706"] or ["7707", "0452"]. */
  codes: string[];
  /** "AS and A Level" or "O Level and IGCSE". */
  level: string;
  /** "AS and A Level Accounting 9706" / "O Level and IGCSE Accounting". */
  name: string;
  /** In date order. */
  papers: ExamPaper[];
  groups: TimetableGroup[];
  /** The past paper libraries to practise from (7081 is practised from the 7115 papers). */
  practice: PastPaperSyllabus[];
}

const MS_DAY = 86_400_000;
const at = (date: string) => Date.parse(`${date}T00:00:00Z`);
export const daysBetween = (a: string, b: string) => Math.round((at(b) - at(a)) / MS_DAY);

/** "7707/22 · 0452/22" → ["7707/22", "0452/22"]. */
export const componentCodes = (p: ExamPaper) => p.codes.split(/\s*[^\d/\s]+\s*/).filter(Boolean);
const syllabusCodes = (p: ExamPaper) => componentCodes(p).map((c) => c.split("/")[0]);

/** "Monday 10 May 2027" (or without the year). */
export function dateLong(date: string, year = true): string {
  return new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", ...(year ? { year: "numeric" } : {}), timeZone: "UTC" }).format(new Date(at(date)));
}
/** "10 May". */
export const dateShort = (date: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(at(date)));
/** "Mon". */
export const weekdayShort = (date: string) => new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" }).format(new Date(at(date)));

const paperSyllabus = (code: string) => PAST_PAPER_SYLLABI.find((s) => s.code === code) ?? PAST_PAPER_SYLLABI.find((s) => s.next?.code === code) ?? null;

function group(label: string, papers: ExamPaper[]): TimetableGroup {
  return { label, papers, spanDays: papers.length > 1 ? daysBetween(papers[0].date, papers.at(-1)!.date) : 0 };
}

export const TIMETABLE_PAGES: TimetablePage[] = (() => {
  const out: TimetablePage[] = [];
  const subjects = [...new Set(EXAM_PAPERS.map((p) => p.subject))].sort();
  for (const subject of subjects) {
    const mine = EXAM_PAPERS.filter((p) => p.subject === subject);
    const senior = mine.filter((p) => p.level !== "O");
    const junior = mine.filter((p) => p.level === "O");
    if (senior.length) {
      const codes = [...new Set(senior.flatMap(syllabusCodes))];
      const practice = codes.map(paperSyllabus).filter((s): s is PastPaperSyllabus => !!s);
      out.push({
        slug: practice[0]?.slug ?? `a-level-${subject.toLowerCase()}-${codes.join("-")}`,
        subject,
        codes,
        level: "AS and A Level",
        name: `AS and A Level ${subject} ${codes.join(" and ")}`,
        papers: senior,
        groups: [group("AS Level", senior.filter((p) => p.level === "AS")), group("A2", senior.filter((p) => p.level === "A2"))].filter((g) => g.papers.length),
        practice,
      });
    }
    if (junior.length) {
      const codes = [...new Set(junior.flatMap(syllabusCodes))];
      out.push({
        slug: `o-level-igcse-${subject.toLowerCase()}-${codes.join("-")}`,
        subject,
        codes,
        level: "O Level and IGCSE",
        name: `O Level and IGCSE ${subject}`,
        papers: junior,
        groups: [group("", junior)],
        practice: codes.map(paperSyllabus).filter((s): s is PastPaperSyllabus => !!s),
      });
    }
  }
  // A Level pages first, then O Level and IGCSE, each in subject order.
  return out.sort((a, b) => Number(a.level !== "AS and A Level") - Number(b.level !== "AS and A Level") || a.subject.localeCompare(b.subject));
})();

export const timetableHref = (p: TimetablePage) => `${TIMETABLE_HUB}/${p.slug}`;
export const timetableBySlug = (slug: string) => TIMETABLE_PAGES.find((p) => p.slug === slug) ?? null;
/** The exam date page for a syllabus code, old or new (7115 finds the 7081 page). */
export function timetableForCode(code: string): TimetablePage | null {
  const s = PAST_PAPER_SYLLABI.find((x) => x.code === code);
  return TIMETABLE_PAGES.find((p) => p.codes.includes(code) || (!!s?.next && p.codes.includes(s.next.code))) ?? null;
}
/** The row of the timetable for one paper number of a syllabus, when it is sat this series. */
export function examFor(code: string, num: string): ExamPaper | null {
  const page = timetableForCode(code);
  return page?.papers.find((p) => String(p.paper) === num) ?? null;
}

/** One "Keep exploring" row for a syllabus's exam dates, or null when it has none this series. */
export function timetableLink(code: string): { href: string; label: string } | null {
  const page = timetableForCode(code);
  return page ? { href: timetableHref(page), label: `${page.codes.join(" and ")} exam dates, ${EXAM_SERIES.name}` } : null;
}

/** "9706" / "7707 and 0452". */
export const codesText = (p: TimetablePage) => p.codes.join(" and ");
/** "A Level" / "O Level and IGCSE", short enough for a title. */
const shortLevel = (p: TimetablePage) => (p.level === "AS and A Level" ? "A Level " : "");

/** "9706 Exam Dates May/June 2027: A Level Accounting Timetable", within 60 characters. */
export function timetableTitle(p: TimetablePage): string {
  const base = `${codesText(p)} Exam Dates ${EXAM_SERIES.name}`;
  const options = [`${base}: ${shortLevel(p)}${p.subject} Timetable`, `${base}: ${p.subject} Timetable`, `${base}: ${p.subject}`, base];
  return options.find((o) => o.length <= 60) ?? options.at(-1)!;
}

/** Opens with the code and series the student typed, then every paper's date: 140 to 158 characters. */
export function timetableDescription(p: TimetablePage): string {
  const list = p.papers.map((x) => `Paper ${x.paper} on ${dateShort(x.date)}`);
  const dates = list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list.at(-1)}` : list[0];
  const head = `${codesText(p)} ${p.subject} exam dates, ${EXAM_SERIES.name}: ${dates}.`;
  return fitDescription([
    `${head} From Cambridge's final timetable for zone 4, with each paper's length.`,
    `${head} From Cambridge's final timetable for zone 4 (Pakistan).`,
    `${head} From Cambridge's final timetable for zone 4 (Pakistan), with each paper's length and past papers.`,
    `${head} From Cambridge's final timetable for zone 4.`,
    `${head} Cambridge's final timetable, zone 4.`,
    head,
  ]);
}

export const hubTimetableTitle = () => `${EXAM_SERIES.name} Exam Dates: Accounting, Business, Economics`;
export function hubTimetableDescription(): string {
  const first = EXAM_PAPERS[0];
  const last = EXAM_PAPERS.at(-1)!;
  const head = `Cambridge ${EXAM_SERIES.name} exam dates for O Level, IGCSE and A Level Accounting, Business and Economics: ${EXAM_PAPERS.length} papers from ${dateShort(first.date)} to ${dateShort(last.date)}.`;
  return fitDescription([`${head} Zone 4, from Cambridge's final timetable.`, `${head} Zone 4 timetable.`, head]);
}
