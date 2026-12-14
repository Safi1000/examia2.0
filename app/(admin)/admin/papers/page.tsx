import { PAST_PAPER_SYLLABI, SERIES_NAME, papersFor } from "@/lib/past-papers";
import { PapersLibrary, type LibSyllabus } from "@/components/admin/PapersLibrary";

/**
 * Past papers and mark schemes, for Hamza and every staff member (lib/staff.ts
 * ALWAYS): pick a subject and a year, then open any question paper, its mark
 * scheme or its insert. They open on the site's own paper pages, in a new tab,
 * which already show the mark scheme side by side. Built here on the server so
 * the paper list (a large file) never goes to the browser whole: only the few
 * fields this page needs.
 */
export default function PapersPage() {
  const syllabi: LibSyllabus[] = PAST_PAPER_SYLLABI.map((s) => ({
    slug: s.slug,
    name: s.name,
    level: s.level,
    papers: papersFor(s.code).map((p) => ({
      href: `/past-papers/${s.slug}/${p.slug}`,
      year: p.session.y,
      series: SERIES_NAME[p.session.s],
      label: `Paper ${p.pv}${p.title ? `, ${p.title}` : ""}`,
      ms: p.ms,
      insert: p.insert,
    })),
  }));
  return <PapersLibrary syllabi={syllabi} />;
}
