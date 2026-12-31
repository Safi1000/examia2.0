import { StartWords } from "@/components/study/NextStart";
import { hasNextStart } from "@/lib/next-start";
import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { MarketingShell, FaqList } from "@/components/landing/MarketingShell";
import "@/components/landing/public-calm.css";
import { Crumbs, Section, Table, TrialBox } from "@/components/study/StudyBits";
import { BC_PRIVATE, COUNTRY_NOTES, countryTimes, shiftMinutes } from "@/lib/country-pages";
import { breadcrumbLd, faqLd, fitTitle } from "@/lib/seo";
import { LEVEL_LABEL, RECORDING_HOURS, classDaysWords, clock, daysAWeekWords, levelBlocks, noClassLine, span } from "@/lib/timetable";

const title = "Online O Level, IGCSE and A Level Classes";
const description =
  "Live online Accounting, Business and Economics classes for O Level, IGCSE, AS and A Level. See class times in your country. Recorded, with weekly marked tests.";

export const metadata: Metadata = {
  title: fitTitle(title),
  description,
  alternates: { canonical: "/online-classes" },
  openGraph: { title, description, url: "/online-classes", type: "website", images: ["/opengraph-image"] },
  twitter: { card: "summary_large_image", title, description, images: ["/opengraph-image"] },
};

const link = "text-ink underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:decoration-current";

const AS_BLOCK = levelBlocks().find((b) => b.level === "AS");

const FAQ = [
  {
    q: "Do you teach Cambridge or Edexcel?",
    a: "Both. The Cambridge syllabuses I teach are O Level 7707, 7081 (formerly 7115) and 2281, IGCSE 0452, 0264 (formerly 0450) and 0455, and AS and A Level 9706, 9609 and 9708. For Pearson Edexcel, send me your specification on WhatsApp before the trial.",
  },
  {
    q: "What happens in the free trial lesson?",
    a: "You join a real class at your level, see how lessons and tests work, and ask anything before you decide.",
  },
  {
    q: "Can private candidates join?",
    a: "Yes. The classes are the same, and I mark your weekly test, so someone checks your written answers before the exam.",
  },
];

export default function OnlineClasses() {
  const times = countryTimes();
  return (
    <MarketingShell>
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Online classes", path: "/online-classes" }])} />
      <JsonLd data={faqLd(FAQ)} />
      <div className="public-calm mx-auto max-w-3xl px-5 pb-24 pt-12 md:pt-20">
        <Crumbs trail={[{ name: "Home", href: "/" }, { name: "Online classes" }]} />
        <h1 className="mt-8 text-title leading-[1.1] sm:text-title-lg">
          Online O Level and A Level classes in Accounting, Business and Economics
        </h1>
        <p className="mt-5 text-lg leading-relaxed text-muted-foreground">
          I teach live on Google Meet, so you can join from any country. Every lesson is recorded. I make and mark a test every week, with
          feedback on the exact mistakes that cost you marks.
        </p>

        <Section title="Class times" intro={<p>{classDaysWords()}, Pakistan time. Each subject is a 40 minute class.</p>}>
          <Table
            caption="Weekly class times"
            head={["Level", "Time", "Subjects"]}
            rows={levelBlocks().map((b) => [LEVEL_LABEL[b.level], span(b.from, b.to), b.subjects.join(", ")])}
          />
          {(hasNextStart() || noClassLine()) && <p className="mt-4 text-base leading-relaxed text-muted-foreground">{hasNextStart() ? <StartWords kind="line" /> : noClassLine()}</p>}
        </Section>

        <Section title="Class times in your country" intro={<p>The same classes, on your own clock. None of these countries changes its clocks in summer.</p>}>
          <Table caption="Class times by country" head={times.head} rows={times.rows} />
          <div className="mt-4 space-y-3 text-base leading-relaxed text-muted-foreground">
            {AS_BLOCK && (
              <p>
                AS is the last class of the day. In Malaysia it ends at {clock(shiftMinutes(AS_BLOCK.to, 180))}. If that is too late, watch the
                recording, which stays open for {RECORDING_HOURS} hours.
              </p>
            )}
            <p>WIB is the time in Java, Jakarta included, and Sumatra. In Bali and Makassar, add one hour. In Papua and Maluku, add two.</p>
          </div>
        </Section>

        <Section title="What you get">
          <ul className="list-disc space-y-2 pl-5 text-lg leading-relaxed text-body">
            <li>Live classes {daysAWeekWords()}, the full syllabus plus past papers.</li>
            <li>A recording of every class, open for {RECORDING_HOURS} hours.</li>
            <li>Weekly tests made and marked by me, with written feedback.</li>
            <li>A dedicated past paper window in March and April, before May / June exams.</li>
            <li>A direct line to me for questions between classes.</li>
          </ul>
        </Section>

        <Section title="More for where you live">
          <ul className="list-disc space-y-2 pl-5 text-lg leading-relaxed text-body">
            <li>
              <Link href="/online-classes/islamabad-rawalpindi" className={link}>Islamabad and Rawalpindi</Link>, where I also teach in person.
            </li>
            <li>
              <Link href="/online-classes/pakistan" className={link}>Pakistan</Link>, with the Cambridge schools that accept private candidates.
            </li>
            <li>
              <Link href="/online-classes/gulf" className={link}>The Gulf</Link>, with the school week and exam entry in each country.
            </li>
          </ul>
        </Section>

        <Section
          title="Exams in India, Bangladesh, Malaysia and Indonesia"
          intro={
            <p>
              You sit your exams where you live. If your school enters you, it handles everything. With the{" "}
              <a href={BC_PRIVATE} rel="noopener" className={link}>British Council</a>, private candidates register online and then pay. If you are
              under 18, a parent or guardian fills in the form.
            </p>
          }
        >
          <div className="space-y-10">
            {COUNTRY_NOTES.map((c) => (
              <div key={c.country}>
                <h3 className="text-xl font-bold text-ink">{c.country}</h3>
                <div className="mt-3 space-y-3 text-lg leading-relaxed text-body">
                  {c.notes.map((n) => (
                    <p key={n.slice(0, 32)}>{n}</p>
                  ))}
                </div>
                <p className="mt-3 text-sm leading-relaxed text-faint">
                  Sources:{" "}
                  {c.links.map((l, i) => (
                    <span key={l.href}>
                      {i > 0 && ", "}
                      <a href={l.href} rel="noopener" className="underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:text-muted-foreground">
                        {l.label}
                      </a>
                    </span>
                  ))}
                  .
                </p>
              </div>
            ))}
          </div>
          <p className="mt-10 text-lg leading-relaxed text-body">
            Cambridge does not offer O Level in every country. If it is not offered where you live, take the matching IGCSE. I teach both in the
            same class.
          </p>
        </Section>

        <Section title="Free study tools">
          <ul className="space-y-2 text-lg">
            <li>
              <Link href="/grade-thresholds" className="text-ink underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:decoration-current">Official grade thresholds</Link>{" "}
              <span className="text-muted-foreground">for every syllabus and variant.</span>
            </li>
            <li>
              <Link href="/tools/grade-predictor" className="text-ink underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:decoration-current">Grade predictor</Link>{" "}
              <span className="text-muted-foreground">for your mock marks.</span>
            </li>
            <li>
              <Link href="/private-candidates/pakistan" className="text-ink underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:decoration-current">Private candidate guide</Link>{" "}
              <span className="text-muted-foreground">for entering without a school.</span>
            </li>
            <li>
              <Link href="/past-papers" className="text-ink underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:decoration-current">Past papers with mark schemes</Link>
            </li>
            <li>
              <Link href="/syllabus" className="text-ink underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:decoration-current">Cambridge syllabus checklists</Link>
            </li>
            <li>
              <Link href="/blog" className="text-ink underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:decoration-current">The Exam Room</Link>{" "}
              <span className="text-muted-foreground">for topic guides and exam technique.</span>
            </li>
          </ul>
        </Section>

        <TrialBox
          from="online-classes"
          title="Try one class before you decide"
          body="Join a real class at your level, free, and see how it works."
        />

        <Section title="Questions">
          <FaqList items={FAQ} />
        </Section>
      </div>
    </MarketingShell>
  );
}
