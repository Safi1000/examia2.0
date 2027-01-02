"use client";

import Link from "next/link";
import { VideoPlayer } from "./VideoPlayer";
import { useBooking } from "./BookingModal";
import { LANDING, posterFor, track } from "@/lib/landing";
import { COMPANY_NAME } from "@/lib/config";
import { CRASH_PAGE } from "@/lib/crash-course";

/**
 * Above the fold: the crash course link, the headline, the tagline and one button.
 * Who and what (subjects, boards, online) is in the trust cards just below.
 */
export function Hero() {
  const { open } = useBooking();

  return (
    <section id="top">
      <div className="intro-rise mx-auto flex max-w-4xl flex-col items-center px-5 pb-14 pt-10 text-center md:pb-20 md:pt-16">
        {/* Goes to the crash course. Quiet on purpose: the gold button below is still the main thing to tap. */}
        <Link
          href={CRASH_PAGE}
          prefetch={false}
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-hairline-strong bg-band-a/50 pl-4 pr-3 text-sm text-body transition-colors duration-200 hover:border-white/40 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
        >
          <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-gold" />
          Accounting crash course, from 18 January
          <svg aria-hidden viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m6 3.5 4.5 4.5L6 12.5" />
          </svg>
        </Link>

        <h1 className="mt-7 text-[2.5rem] leading-[1.06] sm:text-6xl md:text-[4.25rem]">
          <span className="block">You know the syllabus.</span>
          <span className="block text-muted-foreground">You still lose the marks.</span>
        </h1>

        <p className="mt-6 whitespace-nowrap max-[359px]:whitespace-normal font-hand text-[clamp(1.5rem,4.6vw,2.4rem)] font-bold text-gold">
          Start from scratch. Finish{" "}
          <span className="relative inline-block">
            exam ready.
            <svg aria-hidden className="absolute -bottom-2 left-0 w-full" viewBox="0 0 220 16" fill="none" preserveAspectRatio="none">
              <path
                d="M5 10 C 40 4, 75 14, 112 8 C 150 2, 180 12, 215 7"
                stroke="#FBC159"
                strokeWidth="8"
                strokeLinecap="round"
                pathLength="1"
                className="draw-underline"
              />
            </svg>
          </span>
        </p>

        <p className="mt-7 flex items-center justify-center gap-3 text-sm font-semibold text-muted-foreground sm:gap-4 sm:text-base">
          <span>Accounting</span>
          <span aria-hidden className="h-3.5 w-px bg-hairline-strong" />
          <span>Business</span>
          <span aria-hidden className="h-3.5 w-px bg-hairline-strong" />
          <span>Economics</span>
        </p>

        <button
          type="button"
          data-hero-cta
          onClick={() => open({ from: "hero" })}
          className="group mt-9 inline-flex min-h-14 items-center gap-2 rounded-full bg-gold px-8 text-base font-semibold text-band-b transition-[background-color,transform] duration-200 ease-out hover:bg-gold-hover active:scale-[0.98] active:bg-[#f0b444] motion-reduce:active:scale-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
        >
          Book your free trial lesson
          <span aria-hidden className="transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transform-none">→</span>
        </button>
        <p className="mt-4 text-balance text-sm text-faint">Free. You sit in on a real class first.</p>
      </div>

      <div className="mx-auto max-w-5xl px-5 pb-9 md:pb-20">
        <div
          onClick={() => track("vsl_play")}
          className="pc-frame relative aspect-video w-full overflow-hidden rounded-card bg-band-c"
        >
          <VideoPlayer
            big
            src={LANDING.heroVideo}
            poster={LANDING.heroPoster || posterFor(LANDING.heroVideo)}
            title={`${COMPANY_NAME}: introduction video`}
          />
        </div>
      </div>
    </section>
  );
}
