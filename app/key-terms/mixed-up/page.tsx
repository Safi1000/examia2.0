import type { Metadata } from "next";
import { JsonLd } from "@/components/JsonLd";
import { MarketingShell } from "@/components/landing/MarketingShell";
import { SharePaper } from "@/components/past-papers/SharePaper";
import { MixedUp } from "@/components/study/MixedUp";
import { Crumbs } from "@/components/study/StudyBits";
import { PrintButton } from "@/components/tools/PrintButton";
import "@/components/tools/formula-sheet.css";
import { MIXED_UP, MIXED_UP_PATH, MIXED_UP_SOURCE } from "@/lib/mixed-up";
import { absolute, breadcrumbLd, fitTitle } from "@/lib/seo";
import "./mixed-up.css";

const title = "Terms Students Mix Up: Examiner Reports Counted";
const description =
  "Cash and profit, mark up and margin, production and productivity: the terms examiners say students mix up, how to tell them apart, and a quick check for each.";

export const metadata: Metadata = {
  title: fitTitle(title),
  description,
  alternates: { canonical: MIXED_UP_PATH },
  openGraph: { title, description, url: MIXED_UP_PATH, type: "website", images: ["/opengraph-image"] },
};

export default function MixedUpPage() {
  const { reports, from, to } = MIXED_UP_SOURCE;
  return (
    <MarketingShell>
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Key terms", path: "/key-terms" }, { name: "Easily mixed up", path: MIXED_UP_PATH }])} />
      <div className="fs-page mx-auto max-w-3xl px-5 pb-20 pt-14 md:pt-20">
        <div className="fs-noprint">
          <Crumbs trail={[{ name: "Home", href: "/" }, { name: "Key terms", href: "/key-terms" }, { name: "Easily mixed up" }]} />
        </div>
        <div className="fs-sheet">
          <h1 className="mt-8 text-balance text-4xl font-bold leading-[1.08] tracking-tight text-foreground md:text-5xl">Easily mixed up</h1>
          <p className="fs-noprint mt-5 max-w-[56ch] text-lg leading-relaxed text-muted-foreground">
            Examiners say it again and again: students know both words and swap them. These are the pairs, and how to tell them apart.
          </p>
          <MixedUp pairs={MIXED_UP} />
          <p className="fs-printonly">hamzateaches.com{MIXED_UP_PATH}</p>
        </div>
        <div className="fs-noprint">
          <div className="mt-16 flex flex-wrap items-center gap-3">
            <PrintButton label="Print this list" what="mixed up" />
            <SharePaper url={absolute(MIXED_UP_PATH)} title="Easily mixed up: terms students swap in exams" />
          </div>
          <p className="mt-8 max-w-[64ch] text-sm leading-relaxed text-faint">
            Counted from my summaries of {reports} Cambridge examiner reports, {from} to {to}. Not every report is covered yet. When an O Level and an IGCSE report are about the same exam, I count them once.
          </p>
        </div>
      </div>
    </MarketingShell>
  );
}
