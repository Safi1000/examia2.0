import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/JsonLd";
import { MarketingShell } from "@/components/landing/MarketingShell";
import { StudyTop } from "@/components/past-papers/StudyTop";
import { Words } from "@/components/past-papers/McqText";
import { Mock2027 } from "@/components/past-papers/Mock2027";
import { Crumbs, Section } from "@/components/study/StudyBits";
import { inlineLink } from "@/components/tools/ToolBits";
import { MOCKS, MOCKS_PATH, mockById, mockInSearch, mockHref, mockMix, mockQuestions, mockTopics, oldGradeA, type Mock } from "@/lib/mocks-2027";
import { searchRobots } from "@/lib/search-visible";
import { breadcrumbLd, fitTitle } from "@/lib/seo";
import "@/components/landing/public-calm.css";

export const dynamicParams = false;
export const generateStaticParams = () => MOCKS.map((m) => ({ mock: m.id }));

type Props = { params: Promise<{ mock: string }> };

const nameOf = (m: Mock) => `${m.subject} mock ${m.n}`;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const m = mockById((await params).mock);
  if (!m) return {};
  const [o, i] = m.levels;
  const title = `${m.subject} ${i.code} and ${o.code} Paper 1 Mock ${m.n} for 2027`;
  const description = `A free 40 question Paper 1 mock for ${i.level} ${m.subject} ${i.code} and ${o.level} ${o.code}, in the 2027 shape. ${m.minutes} minutes, marked at the end, with the reason for every answer.`;
  return {
    title: { absolute: fitTitle(title) },
    description,
    // One mock of each subject is offered to Google: the second reads almost the same from outside.
    ...searchRobots(mockInSearch(m)),
    alternates: { canonical: mockHref(m.id) },
    openGraph: { title, description, url: mockHref(m.id), type: "website", images: ["/opengraph-image"] },
  };
}

export default async function MockPage({ params }: Props) {
  const m = mockById((await params).mock);
  if (!m) notFound();
  const mix = mockMix(m);
  const next = MOCKS.find((x) => x.subject === m.subject && x.n === m.n + 1) ?? null;
  const [o, i] = m.levels;
  // In the page as plain words, for a student deciding whether to start, and for Google.
  const first = mockInSearch(m) ? mockQuestions(m.id).slice(0, 5) : [];
  return (
    <MarketingShell>
      <JsonLd
        data={breadcrumbLd([
          { name: "Home", path: "/" },
          { name: "Past papers", path: "/past-papers" },
          { name: "2027 mocks", path: MOCKS_PATH },
          { name: nameOf(m), path: mockHref(m.id) },
        ])}
      />
      <div className="mx-auto max-w-3xl px-5 pb-20 pt-8 md:pt-12">
        <StudyTop />
        <div>
          <Crumbs trail={[{ name: "Past papers", href: "/past-papers" }, { name: "2027 mocks", href: MOCKS_PATH }, { name: nameOf(m) }]} />
        </div>
        <h1 className="mt-4 text-balance text-4xl font-bold leading-[1.08] tracking-tight text-foreground md:text-5xl">{nameOf(m)}</h1>
        <p className="mt-3 text-lg tabular-nums text-muted-foreground">
          Paper 1 for {i.level} {i.code} and {o.level} {o.code}, in the 2027 shape
        </p>
        <div className="mt-8">
          <Mock2027
            id={m.id}
            minutes={m.minutes}
            questions={mockQuestions(m.id)}
            topics={mockTopics(m)}
            main={Object.fromEntries(mix.map((t) => [t.num, t.name]))}
            levels={m.levels}
            gradeA={oldGradeA(m)}
            next={next && { href: mockHref(next.id), name: nameOf(next) }}
            read={m.subject === "Accounting" ? { href: "/blog/igcse-o-level-accounting-ethics-technology-sustainability-0452-7707", label: "Read about ethics, technology and sustainability" } : undefined}
          />
        </div>

        {first.length > 0 && (
          <Section title="The first five questions">
            <ol className="max-w-[62ch] space-y-8 text-lg leading-relaxed text-body">
              {first.map((q, k) => (
                <li key={k}>
                  <p>
                    <span className="font-semibold tabular-nums text-foreground">{k + 1}. </span>
                    <Words>{q.text.stem}</Words>
                  </p>
                  <ul className="mt-3 space-y-1.5">
                    {q.text.options.map((option, n) => (
                      <li key={n} className="flex gap-3">
                        <span className="w-4 shrink-0 font-semibold text-foreground">{"ABCD"[n]}</span>
                        <span className="min-w-0">
                          <Words>{option}</Words>
                        </span>
                      </li>
                    ))}
                  </ul>
                  {q.mine && <p className="mt-2 text-sm text-muted-foreground">I wrote this question. It is not from a Cambridge paper.</p>}
                </li>
              ))}
            </ol>
            <p className="mt-6 text-base text-muted-foreground">Start the mock to answer them. You get the reason for each one at the end.</p>
          </Section>
        )}

        <Section title="What is in this mock">
          <p className="max-w-[62ch] text-lg leading-relaxed text-body">
            {40 - m.mine} questions from Cambridge past papers of 2022 to 2025, and {m.mine === 1 ? "1 question" : `${m.mine} questions`} I wrote on content that is new in the 2027 syllabus.
          </p>
          <table className="mt-6 w-full max-w-lg border-collapse text-left text-base">
            <caption className="sr-only">Questions for each topic</caption>
            <thead className="sr-only">
              <tr>
                <th scope="col">Topic</th>
                <th scope="col">Questions</th>
              </tr>
            </thead>
            <tbody>
              {mix.map((t) => (
                <tr key={t.num}>
                  <th scope="row" className="py-1.5 pr-4 font-normal text-body">
                    {t.name}
                  </th>
                  <td className="py-1.5 text-right font-semibold tabular-nums text-foreground">{t.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-6 max-w-[62ch] space-y-4 text-base leading-relaxed text-muted-foreground">
            {m.subject === "Accounting" ? (
              <>
                <p>
                  Two names changed for 2027. Old questions say income statement and provision for doubtful debts. The new syllabus says statement of profit or loss and allowance for irrecoverable debts.
                </p>
                <p>The real paper can also set the answers out in a table. This mock is in words only.</p>
              </>
            ) : (
              <p>
                The real paper also has questions with diagrams and tables. This mock is in words only, so{" "}
                <Link prefetch={false} href="/tools/economics-diagrams" className={inlineLink}>
                  practise the diagrams
                </Link>{" "}
                as well.
              </p>
            )}
          </div>
        </Section>
      </div>
    </MarketingShell>
  );
}
