import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/landing/LegalPage";
import { LANDING, waTextLink } from "@/lib/landing";
import { fitTitle } from "@/lib/seo";

/**
 * /corrections: how to report a mistake, how it is fixed, and a dated list.
 * Only real corrections go in FIXES, newest first, each one traceable to
 * seo/automation-log.md and seo/PROGRESS.md in the project folder. The first
 * three are commit fc7bf56. Change UPDATED whenever the list changes.
 */
const UPDATED = "29 December 2026";
const title = "Corrections: Report a Mistake and See What Changed";
const description =
  "Found a mistake on hamzateaches.com? How to tell me, how I check and fix it, and a dated list of the corrections made to my articles.";

export const metadata: Metadata = {
  title: fitTitle(title),
  description,
  alternates: { canonical: "/corrections" },
  openGraph: { title, description, url: "/corrections", type: "website", images: ["/opengraph-image"] },
  twitter: { card: "summary_large_image", title, description, images: ["/opengraph-image"] },
};

const FIXES: Array<{ date: string; iso: string; items: Array<{ href: string; page: string; what: string }> }> = [
  {
    date: "28 December 2026",
    iso: "2026-12-28",
    items: [
      {
        href: "/blog/a-level-a-star-marks-9706-9708-9609",
        page: "A* marks for 9706, 9708 and 9609",
        what: "I used two totals from a Cambridge example, 108 and 114, as if they were AS marks. They are A Level totals, and each one has its own A line. I also left out that the maximum mark is used to work out the A* line. Both are now right.",
      },
      {
        href: "/blog/igcse-accounting-trial-balance",
        page: "Trial balance for 0452 and 7707",
        what: "Some of an examiner report's words sat outside the quotation marks. I put that part in my own words. One source note also read as if a 0452 report described the mistake. It now says only that the same question was set in 0452 Paper 12.",
      },
      {
        href: "/blog/igcse-o-level-accounting-paper-1-mcq-tips",
        page: "Accounting Paper 1 multiple choice tips",
        what: "I said the paper runs in syllabus order. It mostly does, but 22 of the 23 papers step back at least once. The page now says mostly.",
      },
    ],
  },
];

export default function CorrectionsPage() {
  return (
    <LegalPage
      path="/corrections"
      eyebrow="Corrections"
      title="Corrections"
      updated={UPDATED}
      intro={<p>If something on this site is wrong, I want to fix it. This page says how to tell me and what I have changed.</p>}
      sections={[
        {
          h: "How to report a mistake",
          id: "report",
          body: (
            <>
              <p>
                Message me on{" "}
                <a href={waTextLink("Hi, I think I found a mistake on your site. The page is: ")} target="_blank" rel="noopener noreferrer">
                  WhatsApp
                </a>{" "}
                or email <a href={`mailto:${LANDING.email}`} className="break-words">{LANDING.email}</a>. Please send:
              </p>
              <ul>
                <li>the link to the page</li>
                <li>the line or number you think is wrong</li>
                <li>what you think it should say, and where you saw it, if you know</li>
              </ul>
            </>
          ),
        },
        {
          h: "How I fix it",
          id: "fix",
          body: (
            <>
              <p>
                I check the page against the Cambridge document it came from. That is the syllabus, the question paper, the mark
                scheme, the grade threshold table or the examiner report.
              </p>
              <p>If the page is wrong, I correct it. If the fix changes a fact, a mark or an answer, I add it to the list below with the date.</p>
            </>
          ),
        },
        {
          h: "What I have corrected",
          id: "list",
          body: (
            <>
              <p>This list starts on 28 December 2026. The first three came from a weekly check of articles already on the site.</p>
              {FIXES.map((f) => (
                <div key={f.iso} className="space-y-4">
                  <h3 className="text-lg font-bold text-ink">
                    <time dateTime={f.iso}>{f.date}</time>
                  </h3>
                  <ul>
                    {f.items.map((x) => (
                      <li key={x.href}>
                        <Link href={x.href}>{x.page}</Link>. {x.what}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </>
          ),
        },
      ]}
    />
  );
}
