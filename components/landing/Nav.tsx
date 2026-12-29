"use client";

import { lazy, Suspense, useCallback, useEffect, useRef, useState, type FormEvent, type MouseEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useOptionalAuth } from "@/lib/auth-core";
import { preloadPortal } from "@/components/providers";
import { COMPANY_NAME } from "@/lib/config";
import { track, waLink } from "@/lib/landing";
import { isStudyPath, showResultsRow } from "@/lib/study-paths";
import { sendWords, type SearchPage } from "@/lib/search-words";
import { sawSubject, useMySubjects } from "@/lib/my-subjects";
import { MY_SUBJECTS, codeInPath, type MySubject } from "@/lib/my-subjects-list";
import { PICK_LEVELS, PLACES, onOpenMenu, placeHref, placeOf, subjectFor, type Place } from "@/lib/site-menu";
import { useBackClosesMenu } from "@/components/student/useBackToClose";
import { holdClick } from "@/lib/held-click";
import { Logo } from "@/components/Brand";
import { BookButton } from "./BookingModal";
import { MenuIcon } from "./MenuIcons";
import "./site-menu.css";

const MenuResults = lazy(() => import("./MenuResults"));

const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

/** Below this the menu is the bar at the bottom, from here up the bar at the top. The same number is in site-menu.css. */
const PHONE = "(max-width: 899px)";
const ON_PHONE: Place[] = ["papers", "topics", "search", "grades", "more"];
const ON_LAPTOP: Place[] = ["papers", "topics", "grades", "more"];

type Row = { href: string; label: string; note?: string };

/** Under the nine subjects: what else helps with that place. */
function useful(place: Place, s: MySubject | null): Row[] {
  if (place === "papers")
    return [
      { href: "/past-papers/2027-mocks", label: "2027 practice papers" },
      s ? { href: `/past-papers/${s.papers}/most-repeated-topics`, label: "Most repeated topics" } : { href: "/past-papers/2027-changes", label: "What changed for 2027" },
      { href: "/past-papers/progress", label: "Papers I have done" },
    ];
  if (place === "topics")
    return [
      { href: "/tools/formula-sheet", label: "Formula sheets" },
      { href: "/key-terms", label: "Key terms" },
      { href: "/syllabus", label: "Syllabus checklists" },
    ];
  return [
    { href: "/tools/grade-predictor", label: "Grade predictor" },
    { href: "/results-day", label: "Results day" },
    { href: "/tools/exam-timetable", label: "Exam dates" },
  ];
}

const MORE: Row[] = [
  { href: "/online-classes", label: "Online classes", note: "With me, live" },
  { href: "/blog", label: "The Exam Room", note: "Guides and exam tips" },
  { href: "/tools", label: "Free tools", note: "Calculators and planners" },
  { href: "/past-papers/progress", label: "My progress", note: "Papers done, what to redo" },
  { href: "/my-subjects", label: "My subjects", note: "Everything for your exams" },
];
/** Only between the first results day and the last day for a remark. */
const RESULTS: Row = { href: "/results-day", label: "Results day", note: "Remark, resit or move on" };

const TRY = ["inflation", "9609 threshold", "0452 ratios", "9708 paper 4"];

const Glass = () => (
  <svg aria-hidden viewBox="0 0 20 20" className="sm-glass">
    <circle cx="9" cy="9" r="6" fill="none" stroke="currentColor" strokeWidth="1.8" />
    <path d="m14 14 4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

/** When the menu last opened a page. Each page draws its own menu, so this is kept outside it: the second of two quick taps does nothing. */
let wentAt = 0;
const justWent = () => {
  wentAt = Date.now();
};
const tooSoon = () => Date.now() - wentAt < 400;

/** A click that asks for a new tab or window keeps its normal meaning. */
const plain = (e: MouseEvent) => e.button === 0 && !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey);

/**
 * The public site's menu. On a phone: a bar at the bottom, by the thumb. On a laptop: the same
 * words in the bar at the top. The bar itself grows to show what is inside a place.
 *
 * Every place is a real link in the page, so it works before the scripts arrive and Google can
 * follow it. Once a subject is known (picked, or simply opened), a tap on a phone goes straight
 * to that subject's page.
 *
 * `heroCta`: the page opens with its own gold hero button on screen (the homepage),
 * so the bar's button starts quiet in the first paint instead of flashing gold.
 */
export function Nav({ heroCta: startQuiet = false }: { heroCta?: boolean } = {}) {
  const path = usePathname() ?? "/";
  const router = useRouter();
  // Study pages have their own next step, so the bar's trial button stays quiet there the whole time.
  const studyPage = isStudyPath(path);
  // Public pages render outside AuthProvider (so they reach the server HTML),
  // so there is no session here and the link reads "Log in".
  const isStudent = useOptionalAuth()?.session?.role === "student";
  const account = { href: isStudent ? "/dashboard" : "/login", label: isStudent ? "Dashboard" : "Log in" };

  // A page about one syllabus is remembered on this device, so the menu opens that subject next time.
  useEffect(() => {
    const code = codeInPath(path);
    if (code) sawSubject(code);
  }, [path]);
  const { codes, last } = useMySubjects();
  const subject = subjectFor(path, last);
  const here = placeOf(path);

  const [open, setOpen] = useState<Place | null>(null);
  /** What the bar last showed: it stays drawn while the bar shrinks back. */
  const [shown, setShown] = useState<{ place: Place; phone: boolean } | null>(null);
  const [q, setQ] = useState("");
  const phoneBox = useRef<HTMLInputElement>(null);
  const deskBox = useRef<HTMLInputElement>(null);
  const dock = useRef<HTMLElement>(null);
  const bar = useRef<HTMLDivElement>(null);

  // A new page closes the menu.
  const [lastPath, setLastPath] = useState(path);
  if (lastPath !== path) {
    setLastPath(path);
    setOpen(null);
  }

  const close = useCallback(() => setOpen(null), []);
  // The phone's Back button closes the menu instead of leaving the page.
  const leave = useBackClosesMenu(open !== null, close);
  /** Just before a link inside the menu is followed (it replaces the menu's own step in the history). */
  const go = () => {
    justWent();
    leave();
    setOpen(null);
  };
  /** A link in the menu or beside it. One to the page they are on only closes the menu. */
  const follow = (href: string) => (e: MouseEvent) => {
    if (!plain(e)) return;
    if (href === path) {
      if (open) holdClick(e);
      return close();
    }
    go();
  };

  // The page keeps the words itself, so what is typed before the scripts arrive is not lost.
  const setWords = (words: string) => {
    for (const box of [phoneBox.current, deskBox.current]) if (box) box.value = words;
    setQ(words);
  };
  useEffect(() => {
    const early = deskBox.current?.value;
    if (early) setQ(early);
  }, []);
  /** Opens a search page with the words, by hand: in the address Meta and Google would read them. */
  const seek = (to: SearchPage) => {
    const words = q.trim();
    if (!words) return;
    if (path !== to) {
      sendWords(to, words);
      const inMenu = open !== null;
      go();
      if (inMenu) router.replace(to);
      else router.push(to);
      return;
    }
    // Already there: the menu steps back off its own place in the history first, so the page keeps the words for a reload.
    if (open) {
      window.addEventListener("popstate", () => window.setTimeout(() => sendWords(to, words), 0), { once: true });
      close();
    } else sendWords(to, words);
  };

  const show = useCallback((place: Place) => {
    const phone = window.matchMedia(PHONE).matches;
    // Drawn at once, inside the tap, so an iPhone brings up the keyboard for the search box.
    flushSync(() => {
      setShown({ place, phone });
      setOpen(place);
    });
    if (place === "search") (phone ? phoneBox : deskBox).current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => onOpenMenu(show), [show]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Or the browser empties the search box, which would open the menu again.
      e.preventDefault();
      setOpen(null);
      const inside = (dock.current?.contains(document.activeElement) || bar.current?.contains(document.activeElement)) ?? false;
      if (inside) (shown?.phone ? dock : bar).current?.querySelector<HTMLElement>(`[data-place="${open}"]`)?.focus();
    };
    // The window crossed from phone to laptop size (a turned tablet): start fresh.
    const size = window.matchMedia(PHONE);
    window.addEventListener("keydown", onKey);
    size.addEventListener("change", close);
    return () => {
      window.removeEventListener("keydown", onKey);
      size.removeEventListener("change", close);
    };
  }, [open, shown, close]);

  // "/" goes to the search box, as on most sites with one.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey || !deskBox.current?.offsetParent) return;
      if (e.target instanceof Element && e.target.closest("input, textarea, select, [contenteditable], [role=dialog]")) return;
      if (document.querySelector("[aria-modal=true]")) return;
      e.preventDefault();
      show("search");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [show]);

  // Phones: the bar steps aside while they read down, and comes back on the way up and at the end.
  const [away, setAway] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    let was = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 8);
      const atEnd = window.innerHeight + y >= document.documentElement.scrollHeight - 60;
      if (y < 80 || atEnd || y < was - 6) setAway(false);
      else if (y > was + 6) setAway(true);
      if (Math.abs(y - was) > 6 || y < 80) was = y;
    };
    // A paper scrolls inside its own frame: reading down in there moves the bar away too.
    const inside = new WeakMap<Element, number>();
    const onInner = (e: Event) => {
      const el = e.target;
      if (!(el instanceof HTMLElement) || el.clientHeight < window.innerHeight / 2 || dock.current?.contains(el)) return;
      const y = el.scrollTop;
      const before = inside.get(el) ?? 0;
      if (y < 40) setAway(false);
      else if (y > before + 6) setAway(true);
      if (Math.abs(y - before) > 6) inside.set(el, y);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("scroll", onInner, { passive: true, capture: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("scroll", onInner, { capture: true });
    };
  }, []);

  // One gold button per view: while a page's own hero button is on screen, the bar's
  // button goes quiet (outlined) and turns gold again once the hero scrolls away.
  const [heroCta, setHeroCta] = useState(startQuiet);
  useEffect(() => {
    const el = document.querySelector("[data-hero-cta]");
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setHeroCta(e.isIntersecting), {
      rootMargin: "-80px 0px 0px 0px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const onPlace = (place: Place) => (e: MouseEvent) => {
    if (!plain(e)) return;
    if (tooSoon()) return holdClick(e);
    if (open === place) {
      holdClick(e);
      return close();
    }
    const phone = window.matchMedia(PHONE).matches;
    // On a phone a known subject opens at once. On its own page already: the tap opens the subjects.
    if (phone && subject && place !== "search" && place !== "more" && placeHref(place, subject) !== path) return go();
    holdClick(e);
    show(place);
    // Opened from the keyboard: the reading place moves into what just opened.
    if (e.detail === 0 && place !== "search") {
      const root = (phone ? dock : bar).current;
      (root?.querySelector<HTMLElement>(".sm-subject[data-on]") ?? root?.querySelector<HTMLElement>(".sm-pane a"))?.focus({ preventScroll: true });
    }
  };

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    seek("/search");
  };

  const place = (p: Place) => (
    <Link
      key={p}
      href={placeHref(p, subject)}
      prefetch={false}
      replace={open !== null}
      data-place={p}
      onClick={onPlace(p)}
      aria-current={here === p ? "page" : undefined}
      aria-expanded={open === p}
      aria-controls={shown ? "site-menu" : undefined}
      className="sm-place"
    >
      <MenuIcon place={p} />
      {PLACES[p].label}
    </Link>
  );

  const link = (r: Row) => (
    <li key={r.href}>
      <Link href={r.href} replace prefetch={false} className="sm-row" aria-current={r.href === path ? "page" : undefined} onClick={follow(r.href)}>
        {r.label}
        {r.note && <span>{r.note}</span>}
      </Link>
    </li>
  );

  const box = (phone: boolean) => (
    <form action="/search" role="search" onSubmit={onSearch} className="sm-find">
      <label>
        <span className="sr-only">Search the site</span>
        <Glass />
        <input
          ref={phone ? phoneBox : deskBox}
          type="search"
          name="q"
          defaultValue={q}
          autoComplete="off"
          enterKeyHint="search"
          placeholder={phone ? "Topic, year or paper code" : "Search"}
          onChange={(e) => {
            setQ(e.target.value);
            if (open !== "search") show("search");
          }}
          onClick={() => open !== "search" && show("search")}
          onKeyDown={(e) => {
            if (e.key !== "ArrowDown") return;
            e.preventDefault();
            (phone ? dock : bar).current?.querySelector<HTMLElement>(".sm-hits a, .sm-hits button")?.focus();
          }}
        />
      </label>
    </form>
  );

  const pane = (phone: boolean): ReactNode => {
    if (!shown || shown.phone !== phone) return null;
    const p = shown.place;
    if (p === "search")
      return (
        <div className="sm-pane sm-pane--search">
          {phone && box(true)}
          <div
            className="sm-results"
            // A finger on the results puts a phone's keyboard away, so all of them can be seen.
            onTouchMove={() => phoneBox.current?.blur()}
          >
            {!q.trim() && (
              <>
                <p className="sm-level">Try</p>
                <ul className="sm-hits">
                  {TRY.map((t) => (
                    <li key={t}>
                      <button
                        type="button"
                        className="sm-row"
                        onClick={() => {
                          setWords(t);
                          if (!phone) deskBox.current?.focus();
                        }}
                      >
                        {t}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <Suspense fallback={q.trim() ? <p className="sm-note">Searching</p> : null}>
              <MenuResults q={q} mine={subject?.code ?? null} limit={phone ? 7 : 8} onFollow={follow} onSeek={seek} />
            </Suspense>
          </div>
        </div>
      );
    if (p === "more")
      return (
        <div className="sm-pane">
          <h2 className="sm-title">{PLACES.more.title}</h2>
          <ul className="sm-more">
            {/* Drawn only after a tap, so this reads the visitor's own clock. */}
            {[...MORE.slice(0, 1), ...(showResultsRow(new Date()) ? [RESULTS] : []), ...MORE.slice(1)].map(link)}
            <li>
              <a href={waLink()} target="_blank" rel="noopener noreferrer" className="sm-row" onClick={() => track("whatsapp_click", { from: "menu" })}>
                WhatsApp me<span>Ask me anything</span>
              </a>
            </li>
          </ul>
        </div>
      );
    return (
      <div className="sm-pane sm-pane--pick">
        <div className="sm-head">
          <h2 className="sm-title">{PLACES[p].title}</h2>
          <p>{subject ? "Your subject is marked. Tap another to change it." : "Pick your subject. I will remember it."}</p>
        </div>
        <div className="sm-levels">
          {PICK_LEVELS.map(({ level, label }) => (
            <div key={level}>
              <p className="sm-level" id={`sm-${level.slice(0, 2)}`}>
                {label}
              </p>
              <ul aria-labelledby={`sm-${level.slice(0, 2)}`}>
                {MY_SUBJECTS.filter((s) => s.level === level).map((s) => {
                  const on = s.code === subject?.code;
                  const to = placeHref(p, s);
                  return (
                    <li key={s.code}>
                      <Link
                        href={to}
                        replace
                        prefetch={false}
                        aria-current={to === path ? "page" : undefined}
                        data-on={on ? "" : undefined}
                        className="sm-subject"
                        onClick={follow(to)}
                      >
                        <b>{s.subject}</b>
                        <span>
                          {s.code}
                          {s.next && ` / ${s.next}`}
                          {(on || codes.includes(s.code)) && (
                            <>
                              <i aria-hidden />
                              <span className="sr-only">, one of yours</span>
                            </>
                          )}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
        <div className="sm-useful">
          <p className="sm-level">Also useful</p>
          <ul>{useful(p, subject).map(link)}</ul>
        </div>
      </div>
    );
  };

  const grow = (phone: boolean) => (
    <div className="sm-grow" id={shown?.phone === phone ? "site-menu" : undefined}>
      <div>{pane(phone)}</div>
    </div>
  );

  return (
    <>
      <header className={`sm-top ${studyPage ? "sm-top--study" : ""}`} data-menu-open={open ? "" : undefined}>
        <div className="sm-row-top">
          <div ref={bar} className={`sm-bar glass-bar ${scrolled ? "glass-bar--scrolled" : ""}`} data-scrolled={scrolled ? "" : undefined}>
            <div className="sm-line">
              <Link href="/" replace={open !== null} onClick={open ? follow("/") : undefined} className={`sm-logo flex min-h-11 shrink-0 items-center rounded-lg ${focusRing}`} aria-label={`${COMPANY_NAME} home`}>
                {/* Lettering about 105 px wide on phones, 125 on computers. The narrowest phones keep the old size so the bar still fits. */}
                <Logo className="h-10 min-[360px]:h-[54px] min-[900px]:h-16" />
              </Link>
              <nav aria-label="Main" className="sm-places">
                {ON_LAPTOP.map(place)}
              </nav>
              <div className="sm-desk-find">{box(false)}</div>
              <div className="sm-end">
                <Link
                  href={account.href}
                  replace={open !== null}
                  onClick={open ? follow(account.href) : undefined}
                  // Not fetched in the background: the sign-in page brings the whole portal
                  // (Supabase, the data store), which visitors never need. Hover, focus or a
                  // touch starts the download instead, just before the tap lands.
                  prefetch={false}
                  onPointerEnter={preloadPortal}
                  onFocus={preloadPortal}
                  onTouchStart={preloadPortal}
                  className={`inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-2.5 text-[15px] font-semibold text-ink min-[360px]:px-3.5 min-[900px]:px-3 min-[900px]:text-base ${focusRing}`}
                >
                  {account.label}
                </Link>
                {/* With the menu open, the booking window takes its place. */}
                <span className="contents" onClickCapture={() => open && go()}>
                  <BookButton
                    from="nav"
                    className={`inline-flex min-h-11 items-center whitespace-nowrap rounded-full border px-3 text-[15px] font-semibold transition-[background-color,border-color,color,transform] duration-200 ease-[var(--ease-out)] active:scale-[0.98] min-[360px]:px-4 min-[900px]:min-h-12 min-[900px]:px-5 min-[900px]:text-base ${
                      heroCta || studyPage ? "border-white/20 bg-transparent text-ink hover:border-white/40" : "border-gold bg-gold text-band-b hover:bg-gold-hover"
                    } ${focusRing}`}
                  >
                    Book free trial
                  </BookButton>
                </span>
              </div>
            </div>
            {grow(false)}
          </div>
        </div>
      </header>
      {/* A plain layer, not a button: Escape and the bar itself close the menu for keyboards. */}
      <div aria-hidden className="sm-dim" data-on={open ? "" : undefined} onClick={close} />
      <nav ref={dock} aria-label="Main" className="sm-dock" data-away={away && !open ? "" : undefined} data-open={open && shown?.phone ? open : undefined}>
        <div className="sm-tabs">{ON_PHONE.map(place)}</div>
        {grow(true)}
      </nav>
    </>
  );
}
