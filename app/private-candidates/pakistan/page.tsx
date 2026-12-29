import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { MarketingShell, FaqList } from "@/components/landing/MarketingShell";
import "@/components/landing/public-calm.css";
import { Dates } from "@/components/blog/kit/Infographics";
import { DATES, dayInPakistan, dayWords, todayOn } from "@/app/results-day/rules";
import { Crumbs, Section, Table, TrialBox } from "@/components/study/StudyBits";
import { EntryList, type EntryChoice } from "@/components/study/EntryList";
import { EXAM_SERIES } from "@/lib/exam-dates";
import { dateShort, timetableForCode } from "@/lib/exam-timetable";
import { SYLLABI } from "@/lib/syllabus";
import { PAST_PAPER_SYLLABI } from "@/lib/past-papers";
import { articleLd, breadcrumbLd, faqLd, fitTitle } from "@/lib/seo";

/**
 * Private candidates in Pakistan: how to enter Cambridge O Level, IGCSE and
 * AS/A Level through the British Council, and how to prepare Accounting,
 * Business and Economics without a school. Facts checked against official
 * British Council and Cambridge pages on 21 November 2026
 * (seo/research-private-candidates-pk-2026-11-21.md). May / June 2027
 * deadlines added 6 December 2026 from the British Council registration page.
 * 29 December 2026: Edexcel and OxfordAQA dates and the timetable clash rule read
 * from the live British Council pages; IBCC section read from ibcc.edu.pk; study
 * section taken over from the old self study article.
 * The entry sentence, the "Passed" words and the list change by themselves with
 * the Cambridge dates in app/results-day/rules.ts.
 * The Express Tribune's figure was read on its own page on 29 December 2026.
 * Still to update when published: late fee amounts,
 * private candidate centre cities, June 2027 IGCSE / O Level results date.
 */
const title = "Private Candidate Pakistan 2027: Dates and Fees Explained";
const description =
  "How to register as a private candidate in Pakistan for 2027: Cambridge, Edexcel and OxfordAQA deadlines, where to see each paper's fee, and how to pay.";
const PUBLISHED = "2026-11-21";
const UPDATED = "2026-12-29";

/** The date sentences change with the day in Pakistan, so the page is made again every hour. */
export const revalidate = 3600;

export const metadata: Metadata = {
  title: fitTitle(title),
  description,
  alternates: { canonical: "/private-candidates/pakistan" },
  openGraph: { title, description, url: "/private-candidates/pakistan", type: "article", images: ["/opengraph-image"] },
  twitter: { card: "summary_large_image", title, description, images: ["/opengraph-image"] },
};

const BC_REG = "https://www.britishcouncil.pk/exam/international-schools-igcse-a-levels/private-candidates/registration";
const IBCC_RULES = "https://ibcc.edu.pk/equivalence-intro/british-system/";
const IBCC_MARKS = "https://ibcc.edu.pk/conversion-for-equivalence/";
const IBCC_FAQ = "https://ibcc.edu.pk/faq-new/equivalence-faqs/";
const IBCC_NOTICE =
  "https://ibcc.edu.pk/wp-content/uploads/2026/05/Notification-for-calculation-of-A-level-Equivalent-Qual-based-on-compulsory-subjects-of-O-Lvl.pdf";
const SRS = "https://schoolexams.britishcouncil.org/select-country";

const inLink =
  "text-ink underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:decoration-current";
/** On a phone a table reads as a list without its headings, so the dates carry their own label there. */
const dated = (label: string, day: string, today: string) => (
  <>
    <span className="sm:hidden">{label}: </span>
    {dayWords(day, { year: true })}
    {today > day && <span className="text-faint">. Passed</span>}
  </>
);
/** Read from the live British Council page on 29 December 2026. The Cambridge dates are in app/results-day/rules.ts. */
const BOARDS = [
  { name: "Cambridge", normal: DATES.privatePakistan, late: DATES.privatePakistanLate },
  { name: "Pearson Edexcel", normal: "2027-03-12", late: "2027-04-13" },
  { name: "OxfordAQA", normal: "2027-02-22", late: "2027-04-14" },
];
const TRIBUNE = "https://tribune.com.pk/story/2578650/Foreign-boards-funnel-billions-out-of-Pakistan-annually";

/** The nine syllabuses as they are entered for 2027, with their own papers and dates. */
const CHOICES: EntryChoice[] = ["7707", "7081", "2281", "0452", "0264", "0455", "9706", "9609", "9708"].flatMap((code) => {
  const page = timetableForCode(code);
  const s = SYLLABI.find((x) => x.code === code);
  const library = PAST_PAPER_SYLLABI.find((x) => x.code === code || x.next?.code === code);
  if (!page || !s || !library) return [];
  return [
    {
      code,
      subject: page.subject,
      level: library.level,
      practice: `/past-papers/${library.slug}`,
      papers: page.papers.map((p) => ({ num: p.paper, date: p.date, day: dateShort(p.date), stage: p.level === "AS" || p.level === "A2" ? p.level : null })),
    },
  ];
});
const srcLink = "underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:text-muted-foreground";

const SOURCES = [
  { href: BC_REG, label: "British Council Pakistan, private candidate registration" },
  { href: "https://www.britishcouncil.pk/exam/international-schools-igcse-a-levels/private-candidates/exam-day", label: "exam day" },
  { href: "https://www.britishcouncil.pk/exam/international-schools-igcse-a-levels/private-candidates/results", label: "results" },
  { href: "https://www.britishcouncil.pk/exam/international-schools-igcse-a-levels/private-candidates/results/refunds", label: "refunds and withdrawals" },
  { href: "https://www.britishcouncil.pk/exam/school/results/retakes-remarking", label: "retakes and remarks" },
  {
    href: "https://www.britishcouncil.pk/sites/default/files/pakistan_british_council_guide_to_making_entries_-_november_2026.pdf",
    label: "British Council guide to making entries (November 2026)",
  },
  { href: "https://internationalschools.britishcouncil.org/hubfs/International%20school%20exams%20B2C%20FAQs.pdf", label: "British Council candidate FAQs" },
  { href: SRS, label: "British Council SRS" },
  { href: "https://www.cambridgeinternational.org/Images/766282-june-2027-zone-4-timetable.pdf", label: "Cambridge June 2027 zone 4 timetable" },
  {
    href: "https://www.cambridgeinternational.org/news/news-details/view/as-a-level-june-results-released-earlier-from-2027-20261030/",
    label: "Cambridge, June AS and A Level results earlier from 2027",
  },
  { href: "https://www.cambridgeinternational.org/Images/746006-key-dates-for-november-2026-series-international-.pdf", label: "Cambridge November 2026 key dates" },
  { href: "https://www.cambridgeinternational.org/Images/718211-2027-2029-syllabus.pdf", label: "Cambridge O Level Business 7081 syllabus" },
  { href: "https://www.cambridgeinternational.org/Images/718123-2027-2029-syllabus.pdf", label: "Cambridge IGCSE Business 0264 syllabus" },
  {
    href: "https://www.cambridgeinternational.org/Images/723192-carry-forward-regulations-supplement.pdf",
    label: "Cambridge carry forward rules",
  },
  { href: TRIBUNE, label: "The Express Tribune, 23 November 2025" },
  { href: IBCC_RULES, label: "IBCC, O and A Levels" },
  { href: IBCC_MARKS, label: "IBCC, grades to marks" },
  { href: "https://ibcc.edu.pk/example-for-calculating-o-level-marks-1/", label: "IBCC, worked O Level example" },
  { href: "https://ibcc.edu.pk/equivalence-intro/rules-for-equivalence/", label: "IBCC, rules for equivalence" },
  { href: IBCC_FAQ, label: "IBCC, common questions" },
  { href: IBCC_NOTICE, label: "IBCC notice, 17 February 2026" },
];

const FAQ = [
  {
    q: "Can I sit O Levels or A Levels without a school in Pakistan?",
    a: "Yes. You enter as a private candidate through the British Council. It registers you, takes your fees and gives you a Venue Letter for your exams.",
  },
  {
    q: "What is the last date to register for O Level and A Level in May / June 2027?",
    a: "For Cambridge, the normal deadline is Thursday 4 February 2027. The late stage 1 deadline is Wednesday 17 March 2027, and entering then costs more. The fee has to be paid by the deadline too, not just the form filled in. These are the British Council Pakistan dates for private candidates.",
  },
  {
    q: "What are the Edexcel and OxfordAQA deadlines for May / June 2027?",
    a: "With the British Council in Pakistan, the Pearson Edexcel normal deadline is 12 March 2027 and the late one is 13 April 2027. For OxfordAQA the normal deadline is 22 February 2027 and late stage 1 is 14 April 2027. You must pay by the same date. Check the date in SRS before you pay.",
  },
  {
    q: "Can I register after the deadline?",
    a: "Sometimes. The British Council says registering or changing an entry after the deadline incurs a late fee and needs its approval. Your fee must also be paid by the deadline, not just your registration. Its retakes page notes that late entries can double or triple the fee.",
  },
  {
    q: "How much are the O Level and A Level paper fees in Pakistan for 2027?",
    a: "There is no public price list in rupees. The British Council shows the fee for each subject inside its registration system (SRS).",
  },
  {
    q: "What is the Statement of Entry?",
    a: "It is the British Council document that confirms your exam registration: your subjects, the exam date for each paper, your name, date of birth and school. You collect it with your Venue Letter 2 to 3 weeks before the series starts, and you bring a printed copy to every exam.",
  },
  {
    q: "What if my Statement of Entry has a mistake?",
    a: "Tell the British Council as soon as possible so it can submit an amendment. Cambridge says late fees may be charged for corrections made after the entry deadline.",
  },
  {
    q: "What ID do I need on exam day?",
    a: "Your printed Statement of Entry and your original CNIC. If you are a Pakistani under 18, the British Council page says SMART Card in one place and B form in another, so ask which one to bring. Candidates who are not Pakistani bring their passport.",
  },
  {
    q: "Where are the exam centres for private candidates?",
    a: "The British Council does not publish a current list of private candidate centres. Your venue is printed on the Venue Letter you collect with your Statement of Entry.",
  },
  {
    q: "When are the June 2027 exams and results?",
    a: "Pakistan sits zone 4 papers. The June 2027 zone 4 timetable runs from 26 April to 11 June 2027. Cambridge will release June 2027 AS and A Level results on 28 July 2027. IGCSE and O Level results follow on 17 August 2027.",
  },
  {
    q: "What if two of my exams are at the same time?",
    a: "You sit both, one after the other, with a supervised break of 10 minutes between them. This is for two exams you entered through the British Council. It does not arrange clashes between a school exam and a private one.",
  },
  {
    q: "How many O Level subjects does IBCC need?",
    a: "If you sit them in Pakistan, IBCC asks for eight subjects at grade E or above: English, Mathematics, Urdu, Islamiyat, Pakistan Studies and three more. Non Muslim students can take Ethics in place of Islamiyat. If you sit them abroad, it asks for five: English, Mathematics and three more.",
  },
  {
    q: "Are Accounting, Business and Economics a good choice as a private candidate?",
    a: "Yes. They are assessed by written papers only, so you do not need a school laboratory or a teacher to sign off coursework. What you do need is past paper practice and feedback on your written answers.",
  },
  {
    q: "Can I retake a subject to improve my grade?",
    a: "Yes. You can enter again in a later session as a private candidate. The British Council lists the retake deadline with each session's dates. For October / November 2026 it was 3 September 2026.",
  },
];

export default function PrivateCandidatesPakistan() {
  const today = dayInPakistan(new Date());
  const entries = todayOn(today).privateEntries;
  const nextDate = entries === "open" ? DATES.privatePakistan : DATES.privatePakistanLate;
  const nextWords = dayWords(nextDate, { weekday: true, year: true });
  return (
    <MarketingShell>
      <JsonLd
        data={breadcrumbLd([
          { name: "Home", path: "/" },
          { name: "Private candidate guide, Pakistan", path: "/private-candidates/pakistan" },
        ])}
      />
      <JsonLd
        data={articleLd({ path: "/private-candidates/pakistan", headline: title, description, datePublished: PUBLISHED, dateModified: UPDATED })}
      />
      <JsonLd data={faqLd(FAQ)} />

      <article className="public-calm mx-auto max-w-3xl px-5 pb-24 pt-12 md:pt-20">
        <Crumbs trail={[{ name: "Home", href: "/" }, { name: "Private candidate guide, Pakistan" }]} />
        <h1 className="mt-8 text-title leading-[1.1] sm:text-title-lg">
          Sitting O Level, IGCSE or A Level as a private candidate in Pakistan
        </h1>
        <p className="mt-6 max-w-[64ch] text-xl leading-relaxed text-body">
          There is no public list of the 2027 exam fees in rupees. The British Council shows you the fee for each subject in its online registration
          system (SRS), where you also register and pay. You do not need a school.{" "}
          {entries === "open" ? (
            <>
              For May / June 2027 the normal Cambridge deadline is <strong className="text-foreground">{nextWords}</strong>, and your fee must be paid by
              then too.
            </>
          ) : entries === "late" ? (
            <>
              The normal Cambridge deadline for May / June 2027 has passed. Late entry is open until <strong className="text-foreground">{nextWords}</strong>{" "}
              and costs more.
            </>
          ) : (
            <>Cambridge entries for May / June 2027 have closed. Ask the British Council about October / November.</>
          )}
        </p>
        <p className="mt-4 text-base text-muted-foreground">Updated 29 December 2026.</p>

        <Section id="how-much" title="How much are the O Level and A Level fees for 2027?">
          <p className="max-w-[64ch] text-lg leading-relaxed text-body">
            You see the fee for each subject when you register in SRS. This is what I could check before that.
          </p>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-lg leading-relaxed text-body">
            <li>Each subject has its own fee.</li>
            <li>Paying by card can add a tax: 1% for a tax filer, 3% for a non filer.</li>
            <li>Late entry costs more.</li>
          </ul>
          <p className="mt-4 max-w-[64ch] text-lg leading-relaxed text-body">
            To give you an idea,{" "}
            <a href={TRIBUNE} className={inLink} rel="noopener">
              The Express Tribune
            </a>{" "}
            wrote on 23 November 2025 that eight O Level subjects cost Rs211,000. That was for an earlier exam, so your total can be different.
          </p>
          <p className="mt-3 flex flex-wrap gap-x-8 text-lg font-semibold">
            <a href={SRS} className={`inline-flex min-h-11 items-center ${inLink}`} rel="noopener">
              Open SRS
            </a>
            <a href="#fees" className={`inline-flex min-h-11 items-center ${inLink}`}>
              What each charge is
            </a>
          </p>
        </Section>

        <Section id="all-boards" title="May / June 2027 deadlines for all three boards">
          <Table
            caption="British Council Pakistan deadlines for private candidates, May / June 2027"
            head={["Exam board", "Normal deadline", "Late deadline"]}
            rows={BOARDS.map((b) => [b.name, dated("Normal", b.normal, today), dated("Late", b.late, today)])}
          />
          <p className="mt-4 text-base leading-relaxed text-muted-foreground">
            You must register and pay by the same date. Late entry costs more. Checked on the{" "}
            <a href={BC_REG} className={inLink} rel="noopener">
              British Council site
            </a>{" "}
            on 29 December 2026.
          </p>
        </Section>

        <Section
          id="registration"
          title="How do I apply for O Level or A Level as a private candidate?"
          intro={<p>In Pakistan, private candidates enter through the British Council, not through the exam board. You use the same system, SRS, for Cambridge, Pearson Edexcel and OxfordAQA.</p>}
        >
          <ol className="list-decimal space-y-3 pl-5 text-lg leading-relaxed text-body">
            <li>
              <strong className="text-foreground">
                Register in the{" "}
                <a href={SRS} className={inLink} rel="noopener">
                  British Council registration system (SRS)
                </a>
                .
              </strong>{" "}
              A parent or guardian must register you if you are under 18.
            </li>
            <li>
              <strong className="text-foreground">Choose the exam board, session, qualification and subjects.</strong> Check the syllabus code carefully: O Level
              Accounting is 7707, IGCSE Accounting is 0452, and they are different exams. You enter an option code for each syllabus. You cannot
              enter a single paper on its own.
            </li>
            <li>
              <strong className="text-foreground">Check your details before you submit.</strong> Your name and date of birth must match your ID
              exactly, because they are printed on your certificate. A Cambridge entry must have your CNIC or B form number.
            </li>
            <li>
              <strong className="text-foreground">Pay before the deadline.</strong> The British Council does not process your application until
              it receives payment. The ways to pay are below.
            </li>
            <li>
              <strong className="text-foreground">If you pay at a bank, send the pink payment slip and your registration summary to your British Council office.</strong>{" "}
              The British Council says registration is completed once both are received. Do not hold on to them.
            </li>
            <li>
              <strong className="text-foreground">Collect your Statement of Entry and Venue Letter.</strong> Check them the day you get them and
              report any mistake straight away.
            </li>
          </ol>
        </Section>

        <Section
          id="codes"
          title="Which syllabus code do I enter for 2027?"
          intro={
            <p>
              Business has new codes from 2027. Nobody at a school checks your entry when you are on your own, so match these against SRS.
            </p>
          }
        >
          <Table
            caption="Syllabus codes for 2027"
            head={["Qualification", "Accounting", "Economics", "Business"]}
            rows={[
              ["O Level", "7707", "2281", "7081, was 7115"],
              ["IGCSE", "0452", "0455", "0264, was 0450"],
              ["AS and A Level", "9706", "9708", "9609"],
            ]}
          />
          <p className="mt-5 text-lg leading-relaxed text-body">
            Cambridge accepts private candidates for all nine. They are written papers with no coursework. If you are entering any other
            subject, check in SRS that it is open to you first. For each subject choose O Level or
            IGCSE, because Cambridge does not let you enter both in the same session. If a university or employer asked for one of them, enter
            that one. I explain the new Business codes in{" "}
            <Link href="/blog/igcse-business-0264-o-level-7081-changes-2027-parents" className={inLink}>
              Business 0264 and 7081 from 2027
            </Link>
            .
          </p>
          <p className="mt-4 text-lg leading-relaxed text-body">
            These codes are for Cambridge only. Pearson Edexcel and OxfordAQA use their own, so copy yours from the board&apos;s own
            specification.
          </p>
          <h3 className="mt-8 text-xl font-semibold text-foreground">Can I sit AS first and finish A Level later?</h3>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-lg leading-relaxed text-body">
            <li>Yes. You can carry your AS marks forward, or sit all four papers in one session.</li>
            <li>AS marks last 13 months and can be used twice. An AS from June 2026 works up to June 2027, and one from November 2026 up to November 2027.</li>
            <li>If your AS is older than that, you sit all four papers again.</li>
            <li>
              The marks you need for each grade can differ between the two routes. See{" "}
              <Link href="/blog/a-level-a-star-marks-9706-9708-9609" className={inLink}>
                how many marks an A* needs
              </Link>
              .
            </li>
            <li>Check the entry with the British Council before you pay for the second part.</li>
          </ul>
        </Section>

        <Section id="your-list" title="Your list for registration" intro={<p>Tap the subjects you will enter. Keep this open while you fill in SRS.</p>}>
          <EntryList choices={CHOICES} series={EXAM_SERIES.name} deadline={entries === "closed" ? null : { date: nextDate, words: nextWords, late: entries === "late" }} />
        </Section>
        {/* The list needs scripts. The table of codes above covers a browser without them. */}
        <noscript>
          <style>{"#your-list{display:none}"}</style>
        </noscript>

        <Section
          id="deadlines"
          title="How do the deadlines work?"
          intro={
            <p>
              {entries === "open" ? "Registration for May / June 2027 is open. " : ""}These are the Cambridge dates in order, from the{" "}
              <a href={BC_REG} className={inLink} rel="noopener">
                British Council registration page
              </a>
              .
            </p>
          }
        >
          <div className="mb-9">
          <Dates
            items={[
              ["18 January", "Ask for modified papers"],
              ["4 February", "Normal deadline: register and pay", "g"],
              ["15 February", "Ask for access arrangements"],
              ["17 March", "Late deadline, costs more"],
              ["28 July", "AS and A Level results"],
              ["17 August", "O Level and IGCSE results"],
            ]}
            caption="Cambridge, May / June 2027, with the British Council in Pakistan. All dates are in 2027."
          />
          </div>
          <p className="text-lg leading-relaxed text-body">
            Entering for October / November instead? In 2026 the normal Cambridge deadline for that session was 6 August, and the late one was 3
            September. Use those only as a rough guide for 2027.
          </p>
          <h3 className="mt-8 text-xl font-semibold text-foreground">Pearson Edexcel and OxfordAQA</h3>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-lg leading-relaxed text-body">
            <li>
              <strong className="text-foreground">Pearson Edexcel:</strong> register and pay by 12 March 2027. The late stage ends on 13 April 2027.
            </li>
            <li>
              <strong className="text-foreground">OxfordAQA:</strong> register and pay by 22 February 2027. Late stage 1 ends on 14 April 2027.
            </li>
            <li>
              The British Council page calls 12 March a Monday, but it is a Friday. Check the Edexcel date in SRS before you rely on it.
            </li>
            <li>If you sit subjects with two boards, you have two deadlines. Write down the earlier one first.</li>
          </ul>
          <h3 className="mt-8 text-xl font-semibold text-foreground">Can I register late?</h3>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-lg leading-relaxed text-body">
            <li>Registering or changing an entry after the deadline incurs a late fee and needs British Council approval.</li>
            <li>The deadline covers payment too. A payment made after it is treated as late and charged the extra late fee.</li>
            <li>The late fee amount is not published. The British Council retakes page notes that late entries can double or triple the fee.</li>
          </ul>
          <h3 className="mt-8 text-xl font-semibold text-foreground">Modified papers and access arrangements</h3>
          <p className="mt-3 text-lg leading-relaxed text-body">
            For Cambridge in May / June 2027, ask for modified papers by 18 January 2027 and for access arrangements, such as extra time, by 15 February
            2027. The forms are on the{" "}
            <a href={BC_REG} className={inLink} rel="noopener">
              British Council registration page
            </a>
            . Ask early. Cambridge itself stops taking modified paper requests on 21 January and access arrangement requests on 21 February. You must
            apply again for every series. More detail is in the{" "}
            <a href="https://www.britishcouncil.pk/sites/default/files/pakistan_british_council_guide_to_making_entrries_2027.pdf" className={inLink} rel="noopener">
              British Council guide to making entries 2027
            </a>
            .
          </p>
        </Section>

        <Section id="fees" title="What is each charge?">
          <Table
            caption="Private candidate fees published by the British Council"
            head={["Item", "What the British Council publishes"]}
            rows={[
              ["Exam fee per subject", "Shown inside SRS when you register. There is no public PKR fee table."],
              ["Card payments", "1% advance tax for filers, 3% for non filers, on international card payments. Not refundable."],
              ["Withdrawal before the deadline", "PKR 1,500 per subject is deducted. Its refunds page also mentions 25%, so ask before you withdraw."],
              ["Withdrawal after the deadline", "Only for a serious reason, with 25% of the total fee deducted. No refund in the late period except on medical grounds, at the awarding body's discretion."],
              ["Late entry", "A late fee applies. The amount is not published."],
            ]}
          />
          <p className="mt-4 text-base leading-relaxed text-muted-foreground">
            Retake costs depend on the syllabus and the number of components, says the British Council.
          </p>
        </Section>

        <Section id="payment" title="How do I pay?">
          <ul className="list-disc space-y-2 pl-5 text-lg leading-relaxed text-body">
            <li>
              <strong className="text-foreground">Credit or debit card.</strong> The 1% or 3% advance tax applies.
            </li>
            <li>
              <strong className="text-foreground">ATM or IBFT transfer</strong> to the Virtual Account you are given after you register.
            </li>
            <li>
              <strong className="text-foreground">Bank draft or deposit</strong> at a Standard Chartered Bank branch. Then send the pink slip and
              your registration summary to the British Council.
            </li>
          </ul>
          <p className="mt-4 text-base leading-relaxed text-muted-foreground">
            Registering is not enough on its own. The fee must be paid by the deadline.
          </p>
          <h3 className="mt-8 text-xl font-semibold text-foreground">Check these before you pay</h3>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-lg leading-relaxed text-body">
            <li>The session is the one you want: May / June 2027 or October / November 2027.</li>
            <li>Every syllabus code is right, above all Business: 7081 for O Level or 0264 for IGCSE.</li>
            <li>Your name and date of birth match your ID exactly.</li>
            <li>You know which stage you are paying in, normal or late, and the fee SRS shows for it.</li>
            <li>You are paying a few days early, and you will keep your proof of payment and registration summary.</li>
          </ul>
        </Section>

        <Section id="documents" title="What documents do I need?">
          <Table
            caption="Documents for private candidates"
            head={["When", "What you need"]}
            rows={[
              ["At registration", "Your CNIC number, or your B form number if you are under 18. Candidates who are not Pakistani use their passport."],
              ["On exam day", "A printed Statement of Entry and your original CNIC. Under 18, ask which card to bring (see below). Candidates who are not Pakistani bring their passport."],
            ]}
          />
          <p className="mt-4 text-base leading-relaxed text-muted-foreground">
            Without your ID and Statement of Entry you may not be allowed to sit the exam.
          </p>
          <p className="mt-4 text-lg leading-relaxed text-body">
            <strong className="text-foreground">Pakistani and under 18?</strong> The British Council page says SMART Card in one place and B form
            in another. Ask your British Council office which one it wants, well before your first exam.
          </p>
        </Section>

        <Section id="statement-of-entry" title="What is the Statement of Entry?">
          <p className="text-lg leading-relaxed text-body">
            It is the document that confirms your exam registration. It shows your subjects, the exam date for each paper, your name, date of
            birth and school, along with your candidate number and entry codes.
          </p>
          <h3 className="mt-8 text-xl font-semibold text-foreground">When and how you get it</h3>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-lg leading-relaxed text-body">
            <li>You collect it from the British Council with your Venue Letter, 2 to 3 weeks before the series starts.</li>
            <li>You get an SMS or email when it is ready. Collect it within 3 working days.</li>
            <li>You, or a parent or guardian with a valid passport or national ID, can collect it.</li>
            <li>Bring a printed copy to every exam.</li>
          </ul>
          <h3 className="mt-8 text-xl font-semibold text-foreground">What to check</h3>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-lg leading-relaxed text-body">
            <li>Your name is spelt exactly as you want it on your certificate.</li>
            <li>Your date of birth and gender are correct.</li>
            <li>The number of syllabuses is right, with no components you did not expect.</li>
            <li>There are no warning notices.</li>
          </ul>
          <h3 className="mt-8 text-xl font-semibold text-foreground">If something is wrong</h3>
          <p className="mt-3 text-lg leading-relaxed text-body">
            Tell the British Council as soon as possible so it can submit an amendment. Cambridge says late fees may be charged for corrections made
            after the entry deadline. For queries, the British Council lists info@britishcouncil.org.pk.
          </p>
        </Section>

        <Section id="exam-centres" title="Where will I sit the exam?">
          <ul className="list-disc space-y-2 pl-5 text-lg leading-relaxed text-body">
            <li>The British Council does not publish a current list of private candidate centres or cities.</li>
            <li>Your venue is printed on the Venue Letter you collect with your Statement of Entry.</li>
            <li>To ask for a transfer, contact the centre you first registered with.</li>
            <li>Arrive 60 minutes before the exam starts.</li>
            <li>
              If two of your exams are at the same time, you sit both, one after the other, with a supervised break of 10 minutes between them.
            </li>
            <li>If you sit some subjects at school, the British Council does not arrange clashes between school and private candidate exams.</li>
          </ul>
        </Section>

        <Section id="exam-dates" title="When are the exams and results?">
          <Table
            caption="Cambridge exam and results dates"
            head={["What", "Date"]}
            rows={[
              ["June 2027 exams, zone 4 (Pakistan)", "26 April to 11 June 2027"],
              ["June 2027 AS and A Level results", "28 July 2027"],
              ["June 2027 IGCSE and O Level results", "17 August 2027"],
              ["November 2026 AS and A Level results", "7 January 2027"],
              ["November 2026 IGCSE and O Level results", "14 January 2027"],
            ]}
          />
          <p className="mt-4 text-base leading-relaxed text-muted-foreground">
            Pakistan is Cambridge zone 4. You do not choose your zone or paper version: it follows from entering through the British Council in
            Pakistan. Check your own papers on the Cambridge timetable and your Statement of Entry. Pearson Edexcel and OxfordAQA have their own
            timetables and results dates.
          </p>
        </Section>

        <Section
          id="ibcc"
          title="Will my grades count in Pakistan? IBCC equivalence"
          intro={
            <p>
              IBCC is the office that turns O Level and A Level grades into Pakistani marks. With the right subjects, O Level or IGCSE counts as
              Matric (SSC), and A Level counts as Intermediate (HSSC). Check your subject list against these rules before you register.
            </p>
          }
        >
          <h3 className="text-xl font-semibold text-foreground">Which subjects you need</h3>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-lg leading-relaxed text-body">
            <li>
              <strong className="text-foreground">O Level or IGCSE, sat in Pakistan:</strong> eight subjects at grade E or above. Five are fixed:
              English, Mathematics, Urdu, Islamiyat and Pakistan Studies. You choose the other three.
            </li>
            <li>
              <strong className="text-foreground">O Level or IGCSE, sat abroad:</strong> five subjects at grade E or above. These are English,
              Mathematics and three more.
            </li>
            <li>
              <strong className="text-foreground">A Level:</strong> three subjects at grade E or above, plus the O Level subjects above. The
              science groups name their three. The Humanities group takes any three academic subjects.
            </li>
            <li>
              IBCC does not name Accounting, Business or Economics on that page. Ask it which group your A Levels will go in.
            </li>
            <li>Foreign and dual nationals do not need Urdu, Islamiyat or Pakistan Studies, if they send proof of nationality.</li>
            <li>Your O Levels and A Levels can be from different UK exam boards.</li>
          </ul>
          <h3 className="mb-4 mt-8 text-xl font-semibold text-foreground">What each grade is worth</h3>
          <Table
            caption="IBCC marks for O Level, IGCSE and A Level grades"
            head={["Grade", "Marks out of 100"]}
            rows={[
              ["A*", "Above 90. IBCC sets it for each subject and session."],
              ["A", "85"],
              ["B", "75"],
              ["C", "65"],
              ["D", "55"],
              ["E", "45"],
            ]}
          />
          <p className="mt-5 text-lg leading-relaxed text-body">
            F and G do not count. In its O Level example, IBCC adds the eight marks, divides by 800 and multiplies by 1,100. So eight A grades are
            680 out of 800, which is 935 out of 1,100.
          </p>
          <h3 className="mt-8 text-xl font-semibold text-foreground">Two things to know before you apply</h3>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-lg leading-relaxed text-body">
            <li>IBCC takes a statement of results for six months at most. After that you need the original certificate, so keep it safe.</li>
            <li>
              For the science groups, O Level electives no longer count towards your A Level marks. This starts with students who finish O Level in
              the 2026 session. It is in an{" "}
              <a href={IBCC_NOTICE} className={inLink} rel="noopener">
                IBCC notice of 17 February 2026
              </a>
              .
            </li>
          </ul>
          <p className="mt-4 text-base leading-relaxed text-muted-foreground">
            Read on the{" "}
            <a href={IBCC_RULES} className={inLink} rel="noopener">
              IBCC site
            </a>{" "}
            on 29 December 2026. Ask IBCC about your own case before you choose subjects.
          </p>
        </Section>

        <Section title="May / June or October / November?">
          <p className="text-lg leading-relaxed text-body">
            May / June is the main session and the one most students sit. October / November is smaller and is
            often used for retakes and for finishing A Level after AS. If you are starting a subject from zero now, aim for May / June 2027 and
            keep October / November 2027 as your backup.
          </p>
        </Section>

        <Section id="study-plan" title="A study plan from now to May / June 2027">
          <Table
            caption="Study plan"
            head={["Months", "What to do"]}
            rows={[
              ["Now to the end of January", <>Cover the full <Link href="/syllabus" className={inLink}>syllabus</Link> once, topic by topic. Make one page of notes per topic.</>],
              ["February", <><Link href="/past-papers/topics" className={inLink}>Past paper questions by topic</Link> for every topic. Mark them strictly with the mark scheme.</>],
              ["March to April", "Full timed past papers, two a week per subject. Fix every mistake the same week."],
              ["Exam season", "Last three sessions' papers under exam conditions. Revise only your weakest topics."],
            ]}
          />
          <h3 className="mt-8 text-xl font-semibold text-foreground">Starting from zero?</h3>
          <p className="mb-5 mt-3 text-lg leading-relaxed text-body">
            Then January is not enough. Count the job first. A topic here is one numbered heading in the 2027 syllabus.
          </p>
          <Table
            caption="How much there is to learn and practise in each subject"
            head={["Subject", "Topics to learn", "One full set of papers"]}
            rows={[
              ["Accounting, 0452 or 7707", <>28<span className="sm:hidden"> topics</span></>, <>3 hours 15 minutes<span className="sm:hidden"> for one full set of papers</span></>],
              ["Economics, 0455 or 2281", <>36<span className="sm:hidden"> topics</span></>, <>3 hours<span className="sm:hidden"> for one full set of papers</span></>],
              ["Business, 0264 or 7081", <>29<span className="sm:hidden"> topics</span></>, <>3 hours<span className="sm:hidden"> for one full set of papers</span></>],
            ]}
          />
          <ul className="mt-5 list-disc space-y-2 pl-5 text-lg leading-relaxed text-body">
            <li>
              <strong className="text-foreground">One subject:</strong> learn about 3 or 4 topics a week for 10 weeks, with a few past questions on each.
              Then do 4 weeks of questions by topic. After that, sit one timed set of papers each week.
            </li>
            <li>
              <strong className="text-foreground">All three:</strong> that is 93 topics, so 9 or 10 every week. It is a very heavy load next to
              school or a job. I would rather you sit fewer subjects well now, and the rest in October / November.
            </li>
            <li>
              Put your own weeks into the{" "}
              <Link href="/tools/revision-planner" className={inLink}>
                revision planner
              </Link>
              .
            </li>
          </ul>
          <h3 className="mt-8 text-xl font-semibold text-foreground">How do I mark my own written answers?</h3>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-lg leading-relaxed text-body">
            <li>Finish the whole answer before you open the mark scheme.</li>
            <li>Mark it the next day. By then you read what you wrote, not what you meant.</li>
            <li>Give a mark only for a point that is on the page.</li>
            <li>If a long answer sits between two levels, give yourself the lower one.</li>
            <li>Write one line for every lost mark: the topic, what went wrong and the fix. Read it before each timed paper.</li>
            <li>
              Keep to time. In Paper 2, Economics gives you 1.5 minutes a mark, so an 8 mark part gets 12 minutes. Accounting and Business give you
              just over 1 minute a mark.
            </li>
          </ul>
          <h3 className="mt-8 text-xl font-semibold text-foreground">Are old papers still useful for 2027?</h3>
          <p className="mt-3 text-lg leading-relaxed text-body">
            Yes, but some topics are new and some are gone. In O Level and IGCSE Accounting, ethics (7.2) and technology and sustainability (7.3) are
            new, so no older paper tests them. Business Paper 1 questions now have four parts, not five. See{" "}
            <Link href="/past-papers/2027-changes" className={inLink}>
              what changed for 2027
            </Link>
            , and save the Cambridge specimen papers for your timed weeks.
          </p>
          <h3 className="mt-8 text-xl font-semibold text-foreground">What is hardest on your own?</h3>
          <p className="mt-3 text-lg leading-relaxed text-body">
            The hard part is not finding <Link href="/past-papers" className={inLink}>past papers</Link>. It is knowing why an answer you thought was right only got half the marks.
            Accounting formats, Business evaluation and Economics analysis are where students studying alone lose the most, because nobody marks
            their written answers.
          </p>
          <p className="mt-4 text-lg leading-relaxed text-body">
            To see the marks you need, use the{" "}
            <Link href="/grade-thresholds" className={inLink}>
              official grade thresholds
            </Link>{" "}
            and the{" "}
            <Link href="/tools/grade-predictor" className={inLink}>
              grade predictor
            </Link>
            . To see how many weeks you have left, use the{" "}
            <Link href="/tools/exam-countdown" className={inLink}>
              exam countdown
            </Link>
            .
          </p>
        </Section>

        <Section title="Who sits as a private candidate">
          <ul className="list-disc space-y-2 pl-5 text-lg leading-relaxed text-body">
            <li>Students whose school does not offer the subject, such as O Level Accounting at a school without a commerce teacher.</li>
            <li>Students taking a gap year, studying at home, or finishing A Levels after leaving school.</li>
            <li>Students retaking a subject to improve a grade for a university or scholarship application.</li>
            <li>Students who want to finish O Levels in fewer years by taking extra subjects alongside school.</li>
          </ul>
        </Section>

        <TrialBox
          from="private-candidates:pakistan"
          classes
          title="Classes for private candidates"
          body="Live online classes for O Level, IGCSE, AS and A Level Accounting, Business and Economics, with weekly tests I mark myself. Private candidates are welcome. Start with one free lesson."
        />

        <Section title="Questions private candidates ask">
          <FaqList items={FAQ} />
        </Section>

        <section aria-labelledby="about-guide" className="mt-12 border-t border-hairline pt-6">
          <h2 id="about-guide" className="text-sm font-semibold text-muted-foreground">About this guide</h2>
          <p className="mt-2 max-w-[64ch] text-sm leading-relaxed text-faint">
            How to enter Cambridge, Pearson Edexcel and OxfordAQA exams without a school: how British Council registration
            works, the deadlines, fees, documents and Statement of Entry, what IBCC asks for, and how to prepare Accounting, Business and
            Economics on your own.
          </p>
        </section>

        <p className="mt-12 text-sm leading-relaxed text-faint">
          Sources:{" "}
          {SOURCES.map((s, i) => (
            <span key={s.href}>
              {i > 0 && ", "}
              <a href={s.href} className={srcLink} rel="noopener">
                {s.label}
              </a>
            </span>
          ))}
          . Fees and dates change each session: always confirm on the British Council page before you pay.
        </p>
      </article>
    </MarketingShell>
  );
}
