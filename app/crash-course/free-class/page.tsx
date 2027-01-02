import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/Brand";
import { Backdrop } from "@/components/landing/Backdrop";
import { CookieBanner } from "@/components/landing/CookieBanner";
import { CrashButton, MyClassTime } from "@/components/landing/CrashCourse";
import { ASK_FREE_CLASS, ASK_RECORDING, CLASS_TIMES, CRASH_PAGE, FREE_CLASS_PLAN, crashStage, untilFreeClass } from "@/lib/crash-course";
import "@/components/landing/public-calm.css";
import "../igcse-accounting/crash-course.css";

/**
 * Everything a lead needs for the free class, on one screen: the time on their own
 * clock, what to bring, a calendar reminder and how the course runs after it.
 * Meta's own lead form ends here, and the WhatsApp message on the course page links here.
 * After the class it offers the recording. Kept out of Google: it is for leads.
 */
export const revalidate = 3600;

const title = "Your free Accounting class | Hamza Teaches";
const description = "Saturday 16 January 2027, 3:00 PM Pakistan time, live on Google Meet. What to bring, what we do, and how the crash course runs.";

export const metadata: Metadata = {
  title,
  description,
  robots: { index: false, follow: true },
  alternates: { canonical: "/crash-course/free-class" },
  openGraph: { title, description, url: "/crash-course/free-class", type: "website", images: ["/opengraph-image"] },
};

const GOOGLE =
  "https://calendar.google.com/calendar/render?action=TEMPLATE&text=Free%20Accounting%20class%20with%20Hamza&dates=20270116T100000Z/20270116T105000Z&details=Live%20on%20Google%20Meet.%20Bring%20a%20notebook.%20I%20send%20the%20link%20on%20WhatsApp.&location=Google%20Meet";

const focus = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";
const quiet = `inline-flex min-h-12 items-center justify-center rounded-full border border-hairline-strong px-6 text-base font-semibold text-ink transition-colors duration-200 hover:border-white/40 ${focus}`;
const link = `font-semibold text-ink underline decoration-hairline-strong underline-offset-4 hover:decoration-current ${focus}`;

export default function FreeClass() {
  const now = new Date();
  const before = crashStage(now) === "before";

  return (
    <div className="landing crash-course relative isolate">
      <Backdrop />
      <header className="mx-auto flex max-w-5xl items-center justify-between px-5 pt-3">
        <Link href={CRASH_PAGE} prefetch={false} aria-label="The Accounting crash course" className={`flex min-h-11 items-center rounded-lg ${focus}`}>
          <Logo className="h-[54px] min-[900px]:h-16" />
        </Link>
        {before && <p className="text-[15px] font-semibold text-body min-[900px]:text-base">{untilFreeClass(now)}</p>}
      </header>

      <main id="main" className="public-calm">
        <section id="top" className="mx-auto max-w-5xl px-5 pb-12 pt-9 md:grid md:grid-cols-2 md:gap-16 md:pb-20 md:pt-16">
          <div>
            <h1 className="text-balance text-[2rem] leading-[1.08] md:text-5xl">{before ? "Your free Accounting class" : "The free class is over. I recorded it."}</h1>
            {before ? (
              <>
                <p className="mb-5 mt-7 text-xl font-semibold text-ink">Saturday 16 January</p>
                <MyClassTime />
                <p className="mt-7 max-w-[40ch] text-lg leading-relaxed text-body">
                  Live on Google Meet, with me. Bring a notebook and a calculator, because you solve too. Parents can sit in.
                </p>
              </>
            ) : (
              <p className="mt-6 max-w-[40ch] text-lg leading-relaxed text-body">Message me and I&apos;ll send it to you, so you can see how I teach before you decide.</p>
            )}
            <div className="mt-8">
              <CrashButton message={before ? ASK_FREE_CLASS : ASK_RECORDING} from="details" lead={false}>
                {before ? "Get the class link" : "Watch the free class"}
              </CrashButton>
              <p className="mt-4 text-base text-muted-foreground">It opens WhatsApp. I reply myself.</p>
            </div>
            {before && (
              <p className="mt-7 flex flex-wrap gap-3">
                <a href={GOOGLE} target="_blank" rel="noopener noreferrer" className={quiet}>
                  Google Calendar
                </a>
                <a href="/free-accounting-class.ics" className={quiet}>
                  Apple Calendar
                </a>
              </p>
            )}
          </div>

          <div className="mt-14 md:mt-2">
            <h2 className="text-2xl font-bold">What we do in it</h2>
            <ol className="mt-6 space-y-6">
              {FREE_CLASS_PLAN.map((s, i) => (
                <li key={s.t} className="flex gap-4">
                  <span aria-hidden className="w-5 shrink-0 text-2xl font-bold leading-7 tabular-nums text-gold">{i + 1}</span>
                  <span>
                    <span className="block text-lg font-semibold leading-7 text-ink">{s.t}</span>
                    <span className="mt-0.5 block text-base leading-relaxed text-muted-foreground">{s.d}</span>
                  </span>
                </li>
              ))}
            </ol>

            <h2 className="mt-14 text-2xl font-bold">If you join the course</h2>
            <dl className="mt-6 space-y-5 text-lg text-body">
              <div>
                <dt className="font-semibold text-ink">Starts Monday 18 January</dt>
                <dd className="mt-1">It runs until your last paper.</dd>
              </div>
              <div>
                <dt className="font-semibold text-ink">Live class, Monday to Friday</dt>
                <dd className="mt-1">
                  40 minutes. {CLASS_TIMES.map((t) => `${t.time.replace(" ", "\u00a0")} in ${t.place === "UAE" ? "the UAE" : t.place === "Saudi, Qatar" ? "Saudi and Qatar" : t.place}`).join(", ")}.
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-ink">Test every Saturday</dt>
                <dd className="mt-1">I mark it myself.</dd>
              </div>
              <div>
                <dt className="font-semibold text-ink">Your own portal</dt>
                <dd className="mt-1">Your classes, recordings, tests, homework and marks, with 1,788 past paper questions sorted by topic.</dd>
              </div>
              <div>
                <dt className="font-semibold text-ink">Me, on WhatsApp</dt>
                <dd className="mt-1">When you get stuck, you ask me.</dd>
              </div>
            </dl>
            <p className="mt-7 text-lg">
              <Link href={CRASH_PAGE} prefetch={false} className={`inline-flex min-h-11 items-center ${link}`}>
                See the whole course
              </Link>
            </p>
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-7 gap-y-1 px-5 pb-10 pt-2 text-base text-muted-foreground">
        <p>© 2027 Hamza Teaches</p>
        <Link prefetch={false} href="/privacy" className={`inline-flex min-h-11 items-center hover:text-ink ${focus}`}>
          Privacy policy
        </Link>
        <Link prefetch={false} href="/terms" className={`inline-flex min-h-11 items-center hover:text-ink ${focus}`}>
          Terms
        </Link>
      </footer>
      <CookieBanner />
    </div>
  );
}
