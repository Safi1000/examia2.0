import type { Metadata } from "next";
import { MarketingShell } from "@/components/landing/MarketingShell";
import { Crumbs } from "@/components/study/StudyBits";
import { StudyTop } from "@/components/past-papers/StudyTop";
import { ProgressView, type ProgressSyllabus } from "@/components/past-papers/ProgressView";
import { EXAMS } from "@/lib/study-plan";
import { fairScale } from "@/lib/fair-scale";
import { PAST_PAPER_SYLLABI, cieCode, paperHref, paperTitle, papersFor, type Paper } from "@/lib/past-papers";

export const metadata: Metadata = {
  title: "My past paper progress | Hamza Teaches",
  description: "Your past paper scores, grades and mistakes, saved on your device.",
  alternates: { canonical: "/past-papers/progress" },
  robots: { index: false, follow: true },
};

/** What each mark on this paper is worth on a normal one, where that can be said. */
const fair = (p: Paper) => {
  const f = fairScale(p)?.points;
  return f ? { f } : {};
};

export default function ProgressPage() {
  const syllabi: ProgressSyllabus[] = PAST_PAPER_SYLLABI.map((s) => ({
    code: s.code,
    short: s.short,
    level: s.level,
    slug: s.slug,
    papers: papersFor(s.code).map((p) => ({ k: p.key, c: cieCode(p), u: paperHref(s.slug, p), t: paperTitle(p), ...(p.mcq ? { q: 1 as const } : {}), ...fair(p) })),
  }));
  return (
    <MarketingShell>
      <div className="mx-auto max-w-4xl px-5 pb-20 pt-8 md:pt-12">
        {/* Same order as the other past paper pages: the trail, then the title. */}
        <StudyTop />
        <div>
          <Crumbs trail={[{ name: "Home", href: "/" }, { name: "Past papers", href: "/past-papers" }, { name: "My progress" }]} />
        </div>
        <h1 className="mt-4 text-4xl font-bold leading-[1.08] tracking-tight text-foreground md:text-5xl">My progress</h1>
        <div className="mt-8">
          <ProgressView syllabi={syllabi} exam={{ name: EXAMS.name, start: EXAMS.start }} />
        </div>
      </div>
    </MarketingShell>
  );
}
