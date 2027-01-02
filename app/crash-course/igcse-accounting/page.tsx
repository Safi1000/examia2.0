import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Logo, LogoTight } from "@/components/Brand";
import { Backdrop } from "@/components/landing/Backdrop";
import { CookieBanner } from "@/components/landing/CookieBanner";
import { CrashCheck } from "@/components/landing/CrashCheck";
import { CrashBar, CrashButton, CrashHeaderButton, CrashLink } from "@/components/landing/CrashCourse";
import { Card, LiveArt, RecordedArt, TestArt } from "@/components/landing/InsideLesson";
import { Reveal } from "@/components/landing/Reveal";
import { SwipeItem, SwipeRow } from "@/components/landing/ReviewSlider";
import { FaqItem, VideoReviewCard } from "@/components/landing/Sections";
import { SeatTicket } from "@/components/landing/Vignette";
import { Signature } from "@/components/spell/signature";
import { WordsStagger } from "@/components/spell/words-stagger";
import { ASK_FREE_CLASS, ASK_RECORDING, CLASS_TIMES, DETAILS_PAGE, FREE_CLASS_PLAN, FREE_CLASS_TIMES, crashStage, untilFreeClass } from "@/lib/crash-course";
import { LANDING } from "@/lib/landing";
import { VIDEO_REVIEWS } from "@/lib/reviews";
import { RECORDING_HOURS } from "@/lib/timetable";
import "@/components/landing/public-calm.css";
import "./crash-course.css";

/**
 * Where the crash course ads land. Built from the homepage's own parts, with one
 * job: a student or parent opens WhatsApp. So there is no menu, no other offer
 * and no booking window, and every gold button says the same thing.
 *
 * The dates look after themselves (lib/crash-course.ts): once the free class on
 * Saturday 16 January is over, the page offers its recording instead. It is
 * rebuilt at most once an hour, so nobody has to edit it that evening.
 *
 * Kept out of Google on purpose (robots below): it is for ads. To let Google
 * show it, delete that line and add the path to PUBLIC_ROUTES in lib/seo.ts.
 *
 * Exam facts: lib/syllabus-changes-2027.ts (0452 and 7707, first exam 2027).
 * Lost marks: see components/landing/CrashCheck.tsx, which names the report behind each.
 */
export const revalidate = 3600;

const path = "/crash-course/igcse-accounting";
const title = "IGCSE and O Level Accounting Crash Course | Hamza Teaches";
const description =
  "Live online Accounting classes, Monday to Friday, with a test every Saturday. From the first topic to full papers, for May / June 2027. First class free.";

export const metadata: Metadata = {
  title,
  description,
  robots: { index: false, follow: true },
  alternates: { canonical: path },
  openGraph: { title, description, url: path, type: "website", images: ["/opengraph-image"] },
  twitter: { card: "summary_large_image", title, description, images: ["/opengraph-image"] },
};

const PARENT_MESSAGE = "assalam o alaikum. My child is taking Accounting and I have a question about your crash course.";

const h2 = "mx-auto max-w-[22ch] text-balance text-[2rem] leading-[1.08] md:text-5xl";

function Section({ id, children, width = "max-w-6xl" }: { id: string; children: ReactNode; width?: string }) {
  return (
    <section aria-labelledby={id} className="py-16 md:py-24">
      <div className={`mx-auto px-5 ${width}`}>{children}</div>
    </section>
  );
}

/** One time in three places. Most students are in these. */
function Times({ items, left = false }: { items: typeof CLASS_TIMES; left?: boolean }) {
  return (
    <dl className={`flex divide-x divide-hairline-strong ${left ? "" : "mx-auto max-w-md justify-center"}`}>
      {items.map((t) => (
        <div key={t.place} className="flex flex-col-reverse px-4 text-center first:pl-0 last:pr-0 sm:px-7">
          <dt className="mt-0.5 whitespace-nowrap text-sm text-muted-foreground">{t.place}</dt>
          <dd className="whitespace-nowrap text-lg font-bold tabular-nums tracking-[-0.01em] text-ink">{t.time}</dd>
        </div>
      ))}
    </dl>
  );
}

function Steps({ items }: { items: ReadonlyArray<{ t: string; d: string }> }) {
  return (
    <ol className="space-y-6">
      {items.map((s, i) => (
        <li key={s.t} className="flex gap-4">
          <span aria-hidden className="w-5 shrink-0 text-2xl font-bold leading-7 tabular-nums text-gold">{i + 1}</span>
          <span>
            <span className="block text-lg font-semibold leading-7 text-ink">{s.t}</span>
            <span className="mt-0.5 block text-base leading-relaxed text-muted-foreground">{s.d}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

const WEEK = [
  { day: "Mon", full: "Monday", what: "Class" },
  { day: "Tue", full: "Tuesday", what: "Class" },
  { day: "Wed", full: "Wednesday", what: "Class" },
  { day: "Thu", full: "Thursday", what: "Class" },
  { day: "Fri", full: "Friday", what: "Class" },
  { day: "Sat", full: "Saturday", what: "Test" },
];

const PATH = [
  { t: "The full 2027 syllabus", d: "From the first topic, new ones included." },
  { t: "Topicals", d: "Past paper questions, one topic at a time." },
  { t: "Yearlies and mocks", d: "Full papers, until mixed questions feel normal." },
  { t: "Your last paper", d: "I stay with you right up to it." },
];

/** Real portal screens, filled in with a made up student (the seed data of demo mode). */
const PORTAL = [
  { src: "/crash-course/portal-home.webp", alt: "Portal home on a phone. Accounting class starts in 2 minutes, with the week's test and homework listed below.", t: "Your evening, in one place", d: "Tonight's class, your next test and your homework." },
  { src: "/crash-course/portal-topics.webp", alt: "A list of Accounting topics on a phone, with the number of past paper questions beside each.", t: "1,788 past paper questions", d: "Sorted by topic. Pick the one you keep getting wrong." },
  { src: "/crash-course/portal-progress.webp", alt: "Progress on a phone: the average of recent tests, the weakest topic and a button to practise it.", t: "Your weakest topic", d: "It shows up after each test, with questions to fix it." },
];

const ALSO = [
  { t: "492 of my flashcards", d: "For Accounting, in the phone app." },
  { t: "Every past paper", d: "With its mark scheme, back to 2020." },
  { t: "Me, on WhatsApp", d: "Stuck on a question? Send it to me." },
];

export default function IgcseAccountingCrashCourse() {
  const stage = crashStage(new Date());
  const before = stage === "before";
  const now = new Date();
  const button = before ? "Join the free class" : "Watch the free class";
  const message = before ? ASK_FREE_CLASS : ASK_RECORDING;
  const head = before ? untilFreeClass(now) : stage === "between" ? "Starts Monday 18 January" : "Classes are running now";

  const faq = [
    stage === "running"
      ? { q: "Is it too late to join?", a: "Message me and tell me what you've covered so far. I'll tell you honestly if it still works for you." }
      : { q: "Is January too late?", a: "No. We start from the first topic, and everyone starts on the same day." },
    { q: "I'm starting from zero. Is that okay?", a: "Yes. You don't need to have studied any Accounting before." },
    { q: "Is it for IGCSE or O Level?", a: "Both. Cambridge IGCSE 0452 and O Level 7707 have the same exam papers, so you learn together." },
    {
      q: "What if I miss a class?",
      a: `Every class is recorded and sent the same night. You have ${RECORDING_HOURS} hours to watch it.${before ? " Free class too: message me and I'll send you the recording." : ""}`,
    },
    { q: "How much does it cost?", a: "Message me on WhatsApp and I'll send you the fees." },
    { q: "Can my parents talk to you first?", a: "Of course. They can message me, and they can sit in on the free class with you." },
  ];

  const videos = VIDEO_REVIEWS.filter((r) => r.meta === "O Level" && r.kind === "video");
  const voices = VIDEO_REVIEWS.filter((r) => r.meta === "O Level" && r.kind === "voice");

  const ask = (from: string, note?: string) => (
    <div className="mt-10 text-center md:mt-12">
      <CrashButton message={message} from={from}>
        {button}
      </CrashButton>
      {note && <p className="mt-4 text-base text-muted-foreground">{note}</p>}
    </div>
  );
  const when = before ? "Saturday 16 January. Free." : "I send you the recording. Free.";

  return (
    <div className="landing crash-course relative isolate">
      <Backdrop />
      <Reveal />
      <a href="#main" className="sr-only focus:not-sr-only fixed left-4 top-4 z-[110] rounded-full bg-gold px-4 py-2 text-sm font-semibold text-band-b">
        Skip to content
      </a>

      <header className="sticky top-0 z-30 px-3 pt-3 max-[899px]:static">
        <div className="cc-head mx-auto flex h-16 max-w-6xl items-center justify-between rounded-full pl-5 pr-2">
          <Link href="/" prefetch={false} aria-label="Hamza Teaches home" className="flex min-h-11 items-center rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
            <Logo className="h-[54px] min-[900px]:h-16" />
          </Link>
          <span className="flex items-center gap-5">
            <span className="pr-3 text-[15px] font-semibold text-body min-[900px]:pr-0 min-[900px]:text-base">{head}</span>
            <CrashHeaderButton message={message}>{button}</CrashHeaderButton>
          </span>
        </div>
      </header>

      <main id="main" className="public-calm">
        {/* The homepage's order: what is this, can I trust it, what do I get, do students like it, who teaches it, last doubts, join. */}
        <section id="top">
          <div className="mx-auto flex max-w-4xl flex-col items-center px-5 pb-12 pt-7 text-center md:pb-16 md:pt-14">
            <p className="inline-flex min-h-9 items-center gap-2 rounded-full border border-hairline bg-band-a/50 px-4 text-[15px] text-body">
              <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-gold" />
              IGCSE and O Level Accounting crash course
            </p>
            <h1 className="mt-6 text-[2.5rem] leading-[1.06] sm:text-6xl md:mt-7 md:text-[4.25rem]">
              <span className="block">You got it right.</span>
              <span className="block text-muted-foreground">You still lost the mark.</span>
            </h1>
            <p className="mt-5 max-w-[44ch] text-balance text-lg leading-relaxed text-body md:mt-6 md:text-xl md:leading-relaxed">
              That is how an A star slips away. I find those marks in your test every Saturday, while you can still fix them.
            </p>
            <div className="mt-7 w-full md:mt-9">
              <CrashButton message={message} from="hero">
                {button}
              </CrashButton>
            </div>
            {before ? (
              <div className="mt-5">
                <p className="mb-4 text-base text-body">
                  <span className="font-semibold text-ink">Saturday 16 January.</span> Free. Then decide.
                </p>
                <Times items={FREE_CLASS_TIMES} />
              </div>
            ) : (
              <p className="mt-5 text-base text-body">See how I teach. Then decide.</p>
            )}
          </div>

          <div className="mx-auto max-w-3xl px-5 pb-9 md:pb-10">
            <h2 className="sr-only">Your teacher</h2>
            <div className="pc-surface rounded-card md:flex md:items-center">
            <p className="flex items-center justify-center gap-3.5 px-5 pt-5 text-left md:shrink-0 md:py-5 md:pl-7 md:pr-2">
              <Image src="/hamza.jpg" alt="" width={56} height={56} priority className="h-14 w-14 shrink-0 rounded-full object-cover object-top" />
              <span>
                <span className="block text-lg font-semibold leading-snug text-ink">Hamza Sadakat</span>
                <span className="block text-base leading-snug text-muted-foreground">ACCA Affiliate</span>
              </span>
            </p>
            <dl className="grid flex-1 grid-cols-3 divide-x divide-hairline">
              {[
                { k: "In the subjects I teach", v: "Straight As" },
                { k: "Students taught", v: "100+" },
                { k: "Years teaching", v: "4+" },
              ].map((s) => (
                <div key={s.k} className="flex flex-col-reverse justify-end px-3 py-4 text-center sm:px-5 sm:py-5">
                  <dt className="mt-1 text-sm leading-snug text-muted-foreground">{s.k}</dt>
                  <dd className="whitespace-nowrap text-base font-extrabold leading-tight tracking-[-0.02em] tabular-nums text-ink sm:text-2xl">{s.v}</dd>
                </div>
              ))}
            </dl>
            </div>
          </div>
        </section>

        <Section id="check-h">
          <h2 id="check-h" className={`${h2} text-center`}>
            Would Cambridge accept this?
          </h2>
          <div className="mt-8 md:mt-12">
            <CrashCheck />
          </div>
          <p className="mt-8 text-center text-base text-muted-foreground">From Cambridge&apos;s own examiner reports and mark scheme.</p>
          {ask("check", when)}
        </Section>

        <Section id="meet-h">
          <div className="grid gap-9 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:items-center md:gap-16">
            <div className="pc-frame relative aspect-square w-full overflow-hidden rounded-card bg-card md:aspect-[3/4] md:max-w-sm">
              <Image src="/hamza.jpg" alt="Hamza, Accounting teacher" fill sizes="(max-width: 768px) 90vw, 384px" className="object-cover object-top" />
              <span className="absolute bottom-4 left-4 rounded-full border border-hairline-strong bg-band-c/80 px-3 py-1 text-sm font-semibold text-ink">ACCA Affiliate</span>
            </div>
            <div data-reveal>
              <h2 id="meet-h" className="max-w-[18ch] text-balance text-[2rem] leading-[1.08] md:text-5xl">
                You won&apos;t be doing it alone.
              </h2>
              <div className="mt-5 max-w-[50ch] space-y-4 text-lg leading-relaxed text-body">
                <p>I took these same exams, so I know what it&apos;s like to sit in that chair.</p>
                <p>
                  Five classes and a test every week is a lot. So when you get stuck, you ask me. Asking twice is normal. Asking three times is fine too.
                </p>
                <p>
                  I teach every class, I mark every test, and I answer my own phone. <span lang="ur-Latn">Bas raat ke do baje call nahi karni.</span>
                </p>
              </div>
              <Signature className="mt-4 h-14 w-auto md:h-16" />
            </div>
          </div>
        </Section>

        <Section id="reviews-h">
          <h2 id="reviews-h" className={`${h2} text-center`}>
            <WordsStagger className="justify-center">What my O Level students say.</WordsStagger>
          </h2>
          <div className="mt-8 space-y-8 md:hidden">
            <SwipeRow label="Video reviews" size="tile">
              {videos.map((r) => (
                <SwipeItem key={r.src}>
                  <VideoReviewCard r={r} tile="aspect-[9/16]" />
                </SwipeItem>
              ))}
            </SwipeRow>
            <SwipeRow label="Voice note reviews" size="tile">
              {voices.map((r) => (
                <SwipeItem key={r.src}>
                  <VideoReviewCard r={r} tile="aspect-square" />
                </SwipeItem>
              ))}
            </SwipeRow>
          </div>
          <div className="mt-12 hidden flex-wrap items-start justify-center gap-4 [--rh:320px] md:flex">
            {[...videos, ...voices].map((r) => (
              <div key={r.src}>
                <VideoReviewCard r={r} />
              </div>
            ))}
          </div>
          {ask("reviews", when)}
        </Section>

        {before && (
          <Section id="free-h">
            <div className="mx-auto max-w-5xl md:grid md:grid-cols-2 md:items-center md:gap-16">
              <div>
                <h2 id="free-h" className="max-w-[14ch] text-balance text-[2rem] leading-[1.08] md:text-5xl">
                  One free class. Saturday 16 January.
                </h2>
                <p className="mt-5 max-w-[40ch] text-lg leading-relaxed text-body">
                  It&apos;s a real class, live on Google Meet. Bring a notebook, because you solve too. Parents can sit in.
                </p>
                <div className="mt-7">
                  <Times items={FREE_CLASS_TIMES} left />
                </div>
              </div>
              <div className="mt-10 md:mt-0">
                <Steps items={FREE_CLASS_PLAN} />
                <div className="mt-9">
                  <CrashButton message={message} from="free-class">
                    {button}
                  </CrashButton>
                </div>
              </div>
            </div>
          </Section>
        )}

        <Section id="week-h">
          <h2 id="week-h" className={`${h2} text-center`}>
            <WordsStagger className="justify-center">Your week with me.</WordsStagger>
          </h2>
          <div data-reveal className="pc-surface mx-auto mt-8 max-w-4xl rounded-card px-3 py-7 md:mt-12 md:px-10 md:py-10">
            <ul className="grid grid-cols-6">
              {WEEK.map((d) => (
                <li key={d.day} className="flex flex-col items-center text-center">
                  <span className="text-[15px] font-semibold text-ink md:text-lg">
                    <span aria-hidden>{d.day}</span>
                    <span className="sr-only">{d.full}</span>
                  </span>
                  <span aria-hidden className={`mt-4 h-9 w-9 rounded-full md:h-14 md:w-14 ${d.what === "Test" ? "bg-gold" : "bg-[#3b4146]"}`} />
                  <span className={`mt-3 text-[15px] md:text-base ${d.what === "Test" ? "font-semibold text-gold" : "text-muted-foreground"}`}>{d.what}</span>
                </li>
              ))}
            </ul>
            <p className="mb-5 mt-8 text-center text-lg text-body">40 minutes, live, Monday to Friday</p>
            <Times items={CLASS_TIMES} />
          </div>

          <div className="mt-6 md:mt-8">
            <SwipeRow labelledBy="week-h" className="md:grid md:grid-cols-3 md:gap-5">
              <SwipeItem>
                <Card title="You solve, live" text="On Google Meet. Stop me and ask, any time." art={<LiveArt level="Accounting" />} />
              </SwipeItem>
              <SwipeItem>
                <Card title="Every Saturday, a test" text="I mark it myself and show you where the marks went." art={<TestArt title="Saturday test" />} />
              </SwipeItem>
              <SwipeItem>
                <Card title="Missed a class?" text={`The recording comes the same night. It stays open for ${RECORDING_HOURS} hours.`} art={<RecordedArt />} />
              </SwipeItem>
            </SwipeRow>
          </div>
        </Section>

        <Section id="portal-h">
          <h2 id="portal-h" className={`${h2} text-center`}>
            What you get, until your last paper.
          </h2>
          <p className="mx-auto mt-4 max-w-[40ch] text-balance text-center text-lg leading-relaxed text-body">You get your own login. This is what&apos;s inside.</p>
          <div className="mt-9 md:mt-14">
            <SwipeRow labelledBy="portal-h" className="md:mx-auto md:grid md:max-w-5xl md:grid-cols-3 md:gap-12">
              {PORTAL.map((p) => (
                <SwipeItem key={p.src}>
                  <figure>
                    <div className="cc-phone">
                      <Image src={p.src} alt={p.alt} width={585} height={1080} sizes="(max-width: 768px) 75vw, 290px" loading="lazy" />
                    </div>
                    <figcaption className="mt-6 text-center">
                      <span className="block text-xl font-bold text-ink">{p.t}</span>
                      <span className="mx-auto mt-1.5 block max-w-[28ch] text-balance text-base leading-relaxed text-muted-foreground">{p.d}</span>
                    </figcaption>
                  </figure>
                </SwipeItem>
              ))}
            </SwipeRow>
          </div>
          <ul className="mx-auto mt-12 grid max-w-5xl gap-7 md:mt-16 md:grid-cols-3 md:gap-12 md:text-center">
            {ALSO.map((x) => (
              <li key={x.t}>
                <span className="block text-xl font-bold text-ink">{x.t}</span>
                <span className="mt-1 block text-base leading-relaxed text-muted-foreground">{x.d}</span>
              </li>
            ))}
          </ul>
          {ask("portal", when)}
        </Section>

        <Section id="paper-h">
          <div className="mx-auto max-w-5xl md:grid md:grid-cols-2 md:items-center md:gap-16">
            <div>
              <h2 id="paper-h" className="max-w-[16ch] text-balance text-[2rem] leading-[1.08] md:text-5xl">
                Your year gets a new paper.
              </h2>
              <p className="mt-5 max-w-[42ch] text-lg leading-relaxed text-body">
                From 2027, Paper 1 has 40 questions, not 35. There are two new topics as well: ethics, and technology and sustainability.
              </p>
              <div className="mt-8">
                <Steps items={PATH} />
              </div>
            </div>
            <figure className="mx-auto mt-10 w-full max-w-[23rem] md:mt-0">
              <div className="cc-grid" role="img" aria-label="Forty numbered questions. The last five, 36 to 40, are marked as new.">
                {Array.from({ length: 40 }, (_, i) => (
                  <span key={i} data-new={i >= 35 ? "" : undefined}>
                    {i + 1}
                  </span>
                ))}
              </div>
              <figcaption className="mt-4 text-base text-muted-foreground">Paper 1, with five more questions than before</figcaption>
            </figure>
          </div>
        </Section>

        <Section id="parent-h" width="max-w-3xl">
          <div data-reveal className="pc-surface rounded-card px-6 py-9 text-center md:px-14 md:py-14">
            <h2 id="parent-h" className="mx-auto max-w-[20ch] text-balance text-[1.75rem] leading-[1.1] md:text-4xl">
              Asking for your child?
            </h2>
            <p className="mx-auto mt-4 max-w-[46ch] text-balance text-lg leading-relaxed text-body">
              I send you a report every month: the classes they joined, every test mark, and the topics they are weak in.
            </p>
            <p className="mt-6">
              <CrashLink
                message={PARENT_MESSAGE}
                from="parent"
                className="inline-flex min-h-14 w-full items-center justify-center rounded-full border border-hairline-strong px-8 text-lg font-semibold text-ink transition-colors duration-200 hover:border-white/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold sm:w-auto"
              >
                Message me as a parent
              </CrashLink>
            </p>
          </div>
        </Section>

        <Section id="faq-h" width="max-w-3xl">
          <h2 id="faq-h" className={`${h2} text-center`}>
            <WordsStagger className="justify-center">Questions people ask me.</WordsStagger>
          </h2>
          <div data-reveal className="pc-surface mt-8 rounded-card px-5 md:mt-12 md:px-10">
            {faq.map((f, i) => (
              <FaqItem key={f.q} q={f.q} a={f.a} defaultOpen={i === 0} last={i === faq.length - 1} />
            ))}
          </div>
        </Section>

        <section aria-labelledby="join-h" className="py-20 md:py-28">
          <div className="mx-auto max-w-3xl px-5 text-center">
            <div data-reveal="ticket" className="mb-10 md:mb-12">
              <SeatTicket
                logo={<LogoTight className="h-full" />}
                label="Accounting crash course"
                line={before ? "One real class, live, with me." : "The recording of my free class."}
                chips={before ? ["Saturday 16 January", "3:00 PM"] : ["IGCSE", "O Level"]}
              />
            </div>
            <h2 id="join-h" className="mx-auto max-w-[16ch] text-balance text-[2.25rem] leading-[1.06] md:text-6xl">
              {before ? "Come to one class. Then decide." : "Watch one class. Then decide."}
            </h2>
            <p className="mt-5 text-lg text-body">Only serious students, please.</p>
            <div className="mt-9">
              <CrashButton message={message} from="closing">
                {button}
              </CrashButton>
            </div>
            <ol className="mx-auto mt-10 grid max-w-2xl gap-6 text-left sm:grid-cols-3 sm:gap-5">
              {[
                { t: "Tap the button", d: "WhatsApp opens with the message ready." },
                { t: "Press send", d: before ? "The class time is in your chat. I send the link." : "I send you the recording." },
                { t: before ? "Join on Saturday" : "Watch and solve", d: "Bring a notebook and solve with me." },
              ].map((s, i) => (
                <li key={s.t} className="flex gap-4 sm:flex-col sm:gap-2">
                  <span aria-hidden className="w-5 shrink-0 text-2xl font-bold leading-7 tabular-nums text-gold">{i + 1}</span>
                  <span>
                    <span className="block text-lg font-semibold leading-7 text-ink">{s.t}</span>
                    <span className="block text-base text-muted-foreground">{s.d}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-7 gap-y-1 px-5 pb-28 pt-4 text-base text-muted-foreground min-[900px]:pb-10">
        <p>© 2027 {LANDING.brand}</p>
        {before && (
          <Link prefetch={false} href={DETAILS_PAGE} className="inline-flex min-h-11 items-center hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
            Free class details
          </Link>
        )}
        <Link prefetch={false} href="/privacy" className="inline-flex min-h-11 items-center hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
          Privacy policy
        </Link>
        <Link prefetch={false} href="/terms" className="inline-flex min-h-11 items-center hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
          Terms
        </Link>
      </footer>

      <CrashBar message={message} note={before ? "Saturday 16 January, free" : "The recording, free"}>
        {button}
      </CrashBar>
      <CookieBanner />
    </div>
  );
}
