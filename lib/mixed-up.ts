/**
 * /key-terms/mixed-up: the pairs of terms examiners say candidates mix up.
 *
 * lib/mixed-up.json holds my wording and, for each pair, references to the
 * report lines behind it ("0452:s25:0:3" = code, series, paper section, mistake;
 * "0452:s25:0:q3" = a question note in that section). The count shown is worked
 * out here from those references, never typed. Checked by
 * scripts/check-mixed-up.mjs.
 */
import data from "@/lib/mixed-up.json";
import { EXAMINER_REPORTS, reportHref, reportMonthLabel, reportSyllabus } from "@/lib/examiner-reports";
import { PAST_PAPER_SYLLABI } from "@/lib/past-papers";
import type { SubjectWord } from "@/lib/my-subjects-list";
import { topicalFor } from "@/lib/topical";

export const MIXED_UP_PATH = "/key-terms/mixed-up";
export const MIXED_UP_ADDED = "2026-12-29";

interface RawPair {
  id: string;
  subject: string;
  title: string;
  terms: Array<{ name: string; means: string }>;
  tell: string;
  check: { q: string; choices: string[]; answer: number; reason: string };
  refs: string[];
  /** "0452/5-2-partnerships", O Level and IGCSE first. */
  topics: string[];
  /** The key term page that is about this pair. */
  term?: string;
}
const RAW = data as RawPair[];

export interface MixedUpPair extends Omit<RawPair, "subject" | "refs" | "topics" | "term"> {
  subject: SubjectWord;
  /** Different exams whose reports say it. An O Level and IGCSE report on the same exam count once. */
  count: number;
  reports: Array<{ label: string; links: Array<{ code: string; href: string }> }>;
  practise: Array<{ level: string; href: string }>;
  aLevelOnly: boolean;
}

/** O Level codes that share their papers with an IGCSE. */
const SAME_PAPER: Record<string, string> = { "7707": "0452", "7115": "0450", "2281": "0455" };
const isALevel = (code: string) => code.startsWith("9");

export function resolveRef(ref: string) {
  const [code, series, section, line] = ref.split(":");
  const report = EXAMINER_REPORTS.find((r) => r.code === code && r.series === series);
  const paper = report?.papers[Number(section)];
  const note = line?.startsWith("q") ? paper?.questions[Number(line.slice(1))] : undefined;
  const text = note?.issue ?? (line?.startsWith("q") ? undefined : paper?.mistakes[Number(line)]);
  return report && paper && text ? { report, text, topic: note?.topic ?? "", href: `${reportHref(report)}#paper-${Number(section) + 1}` } : null;
}

/** Null when a report line or a topic page is missing, so the pair is left off the page. */
function build(p: RawPair): MixedUpPair | null {
  const lines = p.refs.map(resolveRef);
  const practise = p.topics.map((t) => {
    const [code, slug] = t.split("/");
    const s = PAST_PAPER_SYLLABI.find((x) => x.code === code);
    const topic = topicalFor(code).find((x) => x.slug === slug && x.questions.length > 0);
    return s && topic ? { level: isALevel(code) ? "AS and A Level" : "O Level and IGCSE", href: `/past-papers/${s.slug}/topics/${slug}` } : null;
  });
  if (!lines.length || lines.includes(null) || practise.includes(null)) return null;

  // EXAMINER_REPORTS runs newest first, so the list does too.
  const exams = new Map<string, MixedUpPair["reports"][number]>();
  for (const r of EXAMINER_REPORTS) {
    const line = lines.find((l) => l!.report === r);
    if (!line) continue;
    const key = `${SAME_PAPER[r.code] ?? r.code}:${r.series}`;
    const exam = exams.get(key) ?? { label: `${reportSyllabus(r).subject}, ${reportMonthLabel(r.series)}`, links: [] };
    exam.links.push({ code: r.code, href: line.href });
    exams.set(key, exam);
  }
  const { id, title, terms, tell, check } = p;
  return {
    id,
    title,
    terms,
    tell,
    check,
    subject: p.subject as SubjectWord,
    count: exams.size,
    reports: [...exams.values()],
    practise: practise.filter((x) => x !== null),
    aLevelOnly: p.topics.every((t) => isALevel(t)),
  };
}

/** Most reported first. */
export const MIXED_UP: MixedUpPair[] = RAW.map(build)
  .filter((p): p is MixedUpPair => p !== null)
  .sort((a, b) => b.count - a.count);

export interface MixedUpLink {
  title: string;
  /** "Do not mix up cash and profit." */
  line: string;
  href: string;
}
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const linkTo = (raw: RawPair): MixedUpLink[] => {
  const p = MIXED_UP.find((x) => x.id === raw.id);
  return p ? [{ title: p.title, line: `Do not mix up ${lower(p.title)}.`, href: `${MIXED_UP_PATH}#${p.id}` }] : [];
};
/** The pairs that belong on a topic page. None: an empty list. */
export const mixedUpForTopic = (code: string, slug: string) => RAW.filter((p) => p.topics.includes(`${SAME_PAPER[code] ?? code}/${slug}`)).flatMap(linkTo);
/** The pair a key term page is one half of. */
export const mixedUpForTerm = (slug: string): MixedUpLink | null => RAW.filter((p) => p.term === slug).flatMap(linkTo)[0] ?? null;

const years = EXAMINER_REPORTS.map((r) => 2000 + Number(r.series.slice(1)));
export const MIXED_UP_SOURCE = { reports: EXAMINER_REPORTS.length, from: Math.min(...years), to: Math.max(...years) };
