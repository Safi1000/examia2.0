import { paperPageUpdated } from "@/lib/paper-seo";
import { DIAGRAM_SETS } from "@/lib/econ-diagrams";
import { FORMULA_SHEETS } from "@/lib/formula-sheets";
import { KEY_TERMS, KEY_TERMS_UPDATED } from "@/lib/key-terms";
import { ASKED_QUESTIONS, ASKED_UPDATED, askedPath } from "@/lib/asked-questions";
import type { MetadataRoute } from "next";
import { allArticles } from "@/lib/blog";
import { SYLLABI } from "@/lib/syllabus";
import { EDEXCEL } from "@/lib/edexcel";
import { PAPERS, liveSyllabuses, paperSlug } from "@/lib/mcq-papers";
import { PUBLIC_ROUTES, absolute } from "@/lib/seo";
import { THRESHOLD_PAGES } from "@/lib/threshold-pages";
import { PAPERS_UPDATED, PAST_PAPER_SYLLABI, paperHref, papersFor, seriesHref, sessionKey } from "@/lib/past-papers";
import { seriesFor } from "@/lib/series";
import { paperNumberData, paperNumberHref, paperNumberPages } from "@/lib/paper-number";
import { STAGES_PUBLISHED, stageData, stageHref, stagePages } from "@/lib/stage";
import { TIMETABLE_HUB, TIMETABLE_PAGES, TIMETABLE_UPDATED, timetableHref } from "@/lib/exam-timetable";
import { hasTopical, topicalFor } from "@/lib/topical";
import { paperInGoogle } from "@/lib/paper-in-search";
import { sessionInSearch, topicInSearch } from "@/lib/search-visible";
import { TOPIC_INSIGHTS_ADDED, topicMistakes } from "@/lib/topic-insights";
import { EXAMINER_REPORTS, EXAMINER_REPORTS_HUB, reportForPaper, reportHref, reportPublished } from "@/lib/examiner-reports";
import { MOCKS, MOCKS_PATH, MOCKS_PUBLISHED, mockHref, mockInSearch } from "@/lib/mocks-2027";
import { FINDINGS_UPDATED, PREDICTED_PATH } from "@/lib/findings";
import { QUESTION_MAPS_PUBLISHED, mapInSearch, questionMapHref, questionMapSyllabuses } from "@/lib/question-map";
import { QUESTION_PAGES, questionHref } from "@/lib/question-pages";
import { LEVEL_PAGES, SUBJECT_PAGES, levelPath, tuitionPath } from "@/lib/subjects";
import { MIXED_UP_ADDED, MIXED_UP_PATH } from "@/lib/mixed-up";

/**
 * Only pages that belong in search (lib/search-visible.ts). No priority or
 * change frequency: Google ignores both.
 * Change dates are the ones the pages themselves print: the day the paper data
 * was last updated, or the day newer examiner report notes were added to the
 * page, and never earlier than the day a page type went live.
 */
const SERIES_PUBLISHED = "2026-11-28";
const PAPER_NUMBERS_PUBLISHED = "2026-11-29";
const QUESTIONS_PUBLISHED = "2026-12-02";
const latest = (...dates: Array<string | undefined>) => dates.filter((d): d is string => !!d).sort().at(-1)!;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const articles = await allArticles();
  return [
    ...PUBLIC_ROUTES.map((r) => ({
      url: absolute(r.path),
    })),
    // Subject tuition pages: Accounting, Business, Economics, under the /tuition hub.
    { url: absolute("/tuition") },
    ...SUBJECT_PAGES.map((s) => ({ url: absolute(tuitionPath(s.slug)) })),
    ...LEVEL_PAGES.map((p) => ({ url: absolute(levelPath(p.subjectSlug, p.slug)) })),
    // One page per syllabus: refreshed when a new session's thresholds are added.
    ...THRESHOLD_PAGES.map((p) => ({
      url: absolute(`/grade-thresholds/${p.slug}`),
    })),
    ...PAST_PAPER_SYLLABI.map((p) => ({ url: absolute(`/past-papers/${p.slug}`) })),
    { url: absolute(EXAMINER_REPORTS_HUB), lastModified: EXAMINER_REPORTS.map(reportPublished).sort().at(-1) },
    ...EXAMINER_REPORTS.map((r) => ({ url: absolute(reportHref(r)), lastModified: reportPublished(r) })),
    // One page per exam series: every paper, the grade marks and the topics tested.
    ...PAST_PAPER_SYLLABI.flatMap((s) =>
      seriesFor(s).filter(sessionInSearch).map((x) => {
        const report = EXAMINER_REPORTS.find((r) => r.code === s.code && r.series === sessionKey(x));
        return { url: absolute(seriesHref(s.slug, x)), lastModified: latest(SERIES_PUBLISHED, PAPERS_UPDATED, report && reportPublished(report)) };
      }),
    ),
    // One page per paper number: every Paper 3, its A grade marks, topics and examiner notes.
    ...paperNumberPages().map(({ s, num }) => {
      const report = paperNumberData(s, num).reports[0]?.r;
      return { url: absolute(paperNumberHref(s.slug, num)), lastModified: latest(PAPER_NUMBERS_PUBLISHED, PAPERS_UPDATED, report && reportPublished(report)) };
    }),
    // The AS Level and A2 halves of the three A Level syllabuses.
    ...stagePages().map(({ s, stage }) => {
      const report = stageData(s, stage).report?.r;
      return { url: absolute(stageHref(s.slug, stage)), lastModified: latest(STAGES_PUBLISHED, PAPERS_UPDATED, report && reportPublished(report)) };
    }),
    // Exam dates for the next series, one page per subject and level.
    { url: absolute(TIMETABLE_HUB), lastModified: TIMETABLE_UPDATED },
    ...TIMETABLE_PAGES.map((p) => ({ url: absolute(timetableHref(p)), lastModified: TIMETABLE_UPDATED })),
    { url: absolute("/past-papers/search") },
    { url: absolute("/past-papers/topics") },
    { url: absolute("/past-papers/2027-changes") },
    // Paper 1 mocks in the 40 question shape of 2027 (lib/mocks-2027.ts).
    ...[MOCKS_PATH, ...MOCKS.filter(mockInSearch).map((m) => mockHref(m.id))].map((path) => ({ url: absolute(path), lastModified: MOCKS_PUBLISHED })),
    // My own counting of the past papers (lib/findings.json).
    { url: absolute(PREDICTED_PATH), lastModified: FINDINGS_UPDATED },
    // Every question by topic on one sheet. Four syllabuses for now: see mapInSearch.
    ...questionMapSyllabuses().filter(mapInSearch).map((s) => ({ url: absolute(questionMapHref(s)), lastModified: latest(QUESTION_MAPS_PUBLISHED, PAPERS_UPDATED) })),
    ...PAST_PAPER_SYLLABI.filter((s) => hasTopical(s.code)).flatMap((s) => [
      { url: absolute(`/past-papers/${s.slug}/topics`) },
      { url: absolute(`/past-papers/${s.slug}/most-repeated-topics`) },
      ...topicalFor(s.code)
        .filter(topicInSearch)
        .map((e) => ({ url: absolute(`/past-papers/${s.slug}/topics/${e.slug}`), lastModified: topicMistakes(s.code, e.slug).length ? TOPIC_INSIGHTS_ADDED : PAPERS_UPDATED })),
    ]),
    ...PAST_PAPER_SYLLABI.flatMap((s) =>
      papersFor(s.code).filter(paperInGoogle).map((p) => {
        const report = reportForPaper(p);
        return { url: absolute(paperHref(s.slug, p)), lastModified: paperPageUpdated(p, report?.mistakes.length ? report.published : undefined) };
      }),
    ),
    // One page per past paper question with a full worked solution (lib/question-pages.ts).
    ...QUESTION_PAGES.map((q) => ({ url: absolute(questionHref(q)), lastModified: QUESTIONS_PUBLISHED })),
    ...SYLLABI.map((s) => ({ url: absolute(`/syllabus/${s.slug}`) })),
    ...["/syllabus/edexcel", ...EDEXCEL.map((q) => `/syllabus/edexcel/${q.slug}`)].map((path) => ({ url: absolute(path), lastModified: "2026-11-24" })),
    { url: absolute("/online-classes/pakistan"), lastModified: "2026-12-29" },
    { url: absolute("/online-classes/islamabad-rawalpindi"), lastModified: "2026-12-29" },
    { url: absolute("/results-day"), lastModified: "2026-12-29" },
    // Questions families ask before joining: one page per question (lib/asked-questions.ts).
    { url: absolute("/questions"), lastModified: ASKED_UPDATED },
    ...ASKED_QUESTIONS.map((q) => ({ url: absolute(askedPath(q.slug)), lastModified: ASKED_UPDATED })),
    // Key terms: one page per term, from my own flashcard decks (lib/key-terms.ts).
    { url: absolute("/key-terms"), lastModified: KEY_TERMS_UPDATED },
    { url: absolute(MIXED_UP_PATH), lastModified: MIXED_UP_ADDED },
    ...KEY_TERMS.map((t) => ({ url: absolute(`/key-terms/${t.slug}`), lastModified: KEY_TERMS_UPDATED })),
    { url: absolute("/tools/formula-sheet") },
    ...FORMULA_SHEETS.map((f) => ({ url: absolute(`/tools/formula-sheet/${f.slug}`) })),
    { url: absolute("/tools/accounting-formats"), lastModified: "2026-12-29" },
    { url: absolute("/tools/economics-diagrams") },
    ...DIAGRAM_SETS.flatMap((d) => SYLLABI.filter((x) => x.code === d.code)).map((x) => ({ url: absolute(`/tools/economics-diagrams/${x.slug}`) })),
    // The MCQ checker is listed only once it has papers (lib/mcq-papers.ts).
    ...(PAPERS.length ? ["/tools/past-paper-mcq"] : []).map((path) => ({ url: absolute(path) })),
    ...liveSyllabuses().map((m) => ({ url: absolute(`/tools/past-paper-mcq/${m.slug}`) })),
    ...PAPERS.map((p) => ({ url: absolute(`/tools/past-paper-mcq/${p.syllabus}/${paperSlug(p)}`) })),
    ...articles.map((a) => ({
      url: absolute(`/blog/${a.slug}`),
      lastModified: a.updated ?? a.date,
    })),
  ];
}
