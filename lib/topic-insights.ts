/**
 * "What goes wrong here" on each topic page: the mistakes examiners reported on
 * that topic, taken from the checked report summaries in
 * lib/examiner-reports.json. lib/topic-insights.json holds only references
 * ("0452:s25:1:2" = code, series, paper section, mistake), so the wording lives
 * in one place and a correction there corrects every topic page.
 */
import data from "@/lib/topic-insights.json";
import { EXAMINER_REPORTS, reportHref, reportMonthLabel } from "@/lib/examiner-reports";

/** The day these notes went onto the topic pages. */
export const TOPIC_INSIGHTS_ADDED = "2026-12-29";

export interface TopicMistake {
  text: string;
  /** "June 2025, Paper 2" */
  source: string;
  href: string;
}

const REF = String.raw`(?:(?:[Qq]uestions? )?\d+\([a-z]\)(?:\([ivx]+\))?|[Qq]uestions? \d+)`;
const LEAD = new RegExp(`^(?:In|On) ${REF}(?: (?:and|or) ${REF})*,?\\s+`);
const INSIDE = new RegExp(`,? (?:in|on|to|for) ${REF}(?=[\\s,.])`);
/** "In 3(d), many worked out..." means nothing away from its paper, so the question number is left off here. */
const withoutQuestionNumber = (t: string) => {
  const x = t.replace(LEAD, "").replace(INSIDE, "");
  return x.charAt(0).toUpperCase() + x.slice(1);
};

const D = data as Record<string, Record<string, string[]>>;

export function topicMistakes(code: string, slug: string): TopicMistake[] {
  return (D[code]?.[slug] ?? []).flatMap((id) => {
    const [c, series, paper, n] = id.split(":");
    const r = EXAMINER_REPORTS.find((x) => x.code === c && x.series === series);
    const p = r?.papers[Number(paper)];
    const text = p?.mistakes[Number(n)];
    return r && p && text ? [{ text: withoutQuestionNumber(text), source: `${reportMonthLabel(series)}, Paper ${p.num}`, href: `${reportHref(r)}#paper-${Number(paper) + 1}` }] : [];
  });
}
