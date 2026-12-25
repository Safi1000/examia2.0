/**
 * Class times and city pages for students in the Gulf. The timetable is
 * kept in Pakistan time (lib/timetable.ts); these offsets turn it into local
 * time, so every Gulf page follows timetable changes. None of these
 * countries use daylight saving, and neither does Pakistan.
 */
import { DEFAULT_SCHEDULE, LEVEL_LABEL, classDaysWords, classHours, levelBlocks, span } from "@/lib/timetable";

export { levelBlocks };

export interface GulfZone {
  /** Countries that share this clock. */
  countries: string;
  /** Hours behind Pakistan (UTC+5). */
  behindPk: number;
}

export const GULF_ZONES: GulfZone[] = [
  { countries: "UAE and Oman", behindPk: 1 },
  { countries: "Saudi Arabia, Qatar, Kuwait and Bahrain", behindPk: 2 },
];

/** "15:30" moved back by n hours. */
export const shiftHours = (hhmm: string, n: number) => {
  const h = (Number(hhmm.slice(0, 2)) - n + 24) % 24;
  return `${String(h).padStart(2, "0")}${hhmm.slice(2)}`;
};

/** The day's classes in local time, grouped by level: one block per level, one line per subject. */
export function localDay(behindPk: number) {
  const at = (hhmm: string) => shiftHours(hhmm, behindPk);
  return levelBlocks().map((b) => ({
    level: LEVEL_LABEL[b.level],
    time: span(at(b.from), at(b.to)),
    classes: DEFAULT_SCHEDULE.slots
      .filter((s) => s.level === b.level)
      .sort((x, y) => x.start.localeCompare(y.start))
      .map((s) => ({ subject: s.subject, time: span(at(s.start), at(s.end)) })),
  }));
}

/** Official pages each Gulf fact comes from. Re-check them each session. */
export const GULF_SOURCES = {
  khdaWeek: { label: "KHDA, 4.5 day week FAQs for Dubai private schools", href: "https://web.khda.gov.ae/en/Guides/Parents/Faq/4-5-day-week-FAQs-for-Dubai-private-schools" },
  khdaFriday: { label: "Gulf News, KHDA early Friday finish from January 2026", href: "https://gulfnews.com/uae/education/dubais-khda-announces-early-friday-closure-for-schools-from-january-2026-1.500384365" },
  uaeWeek: { label: "UAE government portal, working hours in the public sector", href: "https://u.ae/en/information-and-services/jobs/Sector-of-employment/working-in-uae-government-sector/working-hours-in-the-public-sector" },
  bcUae: { label: "British Council UAE, Cambridge candidate information, October / November 2026", href: "https://www.britishcouncil.ae/sites/default/files/candidate_information_flyer_-_oct_nov_2026.pdf" },
  bcUaeCentres: { label: "British Council UAE, attached centres", href: "https://www.britishcouncil.ae/en/exam/igcse-school/choosing/find-british-council-attached-centre" },
  saWeek: { label: "Saudi Press Agency, Royal Order on the Friday and Saturday weekend", href: "https://www.spa.gov.sa/en/bee255bdbb" },
  saRiyadhYear: { label: "Saudi Press Agency, Riyadh students return to school", href: "https://spa.gov.sa/en/N2659363" },
  saRegions2025: { label: "Saudi Press Agency, new academic year begins", href: "https://www.spa.gov.sa/en/N2384169" },
  saPrivateSchools: { label: "Saudi Ministry of Education, private and international schools", href: "https://www.moe.gov.sa/en/education/generaleducation/Pages/Reg-priv-int-schools.aspx" },
  bcSa: { label: "British Council Saudi Arabia, how to register for school exams", href: "https://www.britishcouncil.sa/en/exam/igcse-school/register" },
  bcSaRiyadh: { label: "British Council Saudi Arabia, Riyadh office", href: "https://www.britishcouncil.sa/english/schools/riyadh/mens" },
  qaWeek: { label: "Qatar News Agency, Ministry of Education school hours notice", href: "https://qna.org.qa/en/news/news-details?id=qatar-to-apply-summer-school-hours-on-may-3&date=27/04/2026" },
  qaThursday: { label: "Qatar Ministry of Education, study plans from 2024 to 2025", href: "https://www.edu.gov.qa/en/News/Details/9271800" },
  bcQa: { label: "British Council Qatar, exam registration for private candidates", href: "https://www.britishcouncil.qa/en/exam/igcse-school/register/private-candidates" },
  bcQaDates: { label: "British Council Qatar, registration dates and deadlines", href: "https://www.britishcouncil.qa/en/exam/igcse-school/register/registration-dates-deadlines" },
  bcQaFaq: { label: "British Council Qatar, school exams FAQs", href: "https://www.britishcouncil.qa/sites/default/files/faqs_schools_exams.pdf" },
  shjSchoolWeek: { label: "Sharjah24, SPEA four working days for private schools", href: "https://www.sharjah24.ae/en/Articles/2021/12/12/SPEA-announces-new-changes-of-school-timings-in-private-schools" },
  shjWorkweek: { label: "Sharjah24, Sharjah's four day workweek since January 2022", href: "https://sharjah24.ae/en/Articles/2024/10/09/4-day-workweek-success-sparks-conversation-on-productivity-at-DCDF" },
  kwWeek: { label: "Kuwait News Agency, Cabinet declares 1 January 2026 holiday", href: "https://www.kuna.net.kw/ArticleDetails.aspx?id=3266363&language=en" },
  bcKw: { label: "British Council Kuwait, exam registration for private candidates", href: "https://www.britishcouncil.com.kw/en/exam/school/how-register/private-candidates" },
  bcKwGuide: { label: "British Council Kuwait, private candidates guide", href: "https://www.britishcouncil.com.kw/sites/default/files/private-candidates-guide_2_2.pdf" },
  bhWeek: { label: "Bahrain national portal, about Bahrain: business hours and official holidays", href: "https://www.bahrain.bh/wps/portal/en/BNP/BahrainAtAGlance/AboutBahrain" },
  bcBh: { label: "British Council Bahrain, exam registration for private candidates", href: "https://www.britishcouncil.bh/en/exam/school/register/private-candidates" },
  bcOm: { label: "British Council Oman, exam registration for private candidates", href: "https://www.britishcouncil.om/en/exam/school-exams/register/private-candidates" },
} as const;

export type GulfSourceKey = keyof typeof GULF_SOURCES;

/**
 * Gulf city pages. Each one only carries what is true of that city: the
 * day's classes on the local clock, how the local school week meets the
 * class week, and where private candidates enter. Shared
 * material (what the classes include, the full private candidate process)
 * lives once, on /online-classes/gulf and the country guides.
 */
export interface GulfCityPage {
  slug: string;
  city: string;
  /** Used as "UAE time", "Saudi time". */
  clock: string;
  /** Index into GULF_ZONES. */
  zone: number;
  heading: string;
  description: string;
  intro: string;
  local: Array<{ title: string; body: string[] }>;
  /** Private candidate guide for this country, if there is one. */
  guide?: { href: string; label: string };
  faq: Array<{ q: string; a: string }>;
  sources: GulfSourceKey[];
  trial: { title: string; body: string };
}

/** The class days and hours on each local clock, from the timetable. The lines about Friday being free rest on
 * there being no Friday class: scripts/check-public-times.mjs says so if that changes. */
const DAYS = classDaysWords();
const UAE = { day: classHours(1), a2: classHours(1, "A2"), o: classHours(1, "O"), as: classHours(1, "AS") };
const SA = { day: classHours(2), a2: classHours(2, "A2"), o: classHours(2, "O"), as: classHours(2, "AS") };
const UAE_GUIDE = { href: "/private-candidates/uae", label: "UAE private candidate guide" };
const SA_GUIDE = { href: "/private-candidates/saudi-arabia", label: "Saudi Arabia private candidate guide" };

export const GULF_CITY_PAGES: GulfCityPage[] = [
  {
    slug: "dubai",
    city: "Dubai",
    clock: "UAE",
    zone: 0,
    heading: "O Level and A Level Accounting, Business and Economics classes for Dubai students",
    description:
      `Live online O Level, IGCSE, AS and A Level Accounting, Business and Economics classes for Dubai students, ${UAE.day.from} to ${UAE.day.to} UAE time, ${DAYS}.`,
    intro:
      `My classes run ${DAYS}, and every class day is a school day in Dubai. The first class is at ${UAE.day.from} UAE time and the last one ends at ${UAE.day.to}, so you study at home after school with no drive across the city.`,
    local: [
      {
        title: "Friday stays free",
        body: [
          "Since January 2026, KHDA requires Dubai private schools to finish by 11:30 am on Fridays, and Saturday and Sunday are the weekend. There is no class on Friday, so it is a good afternoon for a timed past paper question.",
          "The other days depend on your school's own hours. If yours runs late, the recording of every class stays open for 48 hours.",
        ],
      },
      {
        title: "Sitting exams from Dubai",
        body: [
          "If your school enters you, nothing changes. If you are entering on your own, the British Council's Dubai office in Oud Metha registers private candidates, and candidates registered at its Sharjah office also sit their exams in Dubai.",
          "The British Council also lists Dubai schools that run its exams as attached centres. The UAE guide covers the documents, the No Objection Certificate and the deadlines.",
        ],
      },
    ],
    guide: UAE_GUIDE,
    faq: [
      {
        q: "I live in Sharjah. Do these times apply to me?",
        a: "Yes, Sharjah is on UAE time. One thing to check: the Sharjah government's weekend is Friday to Sunday. If your school follows it, your day off on Friday has no class either.",
      },
    ],
    sources: ["khdaWeek", "khdaFriday", "uaeWeek", "bcUae", "bcUaeCentres"],
    trial: { title: "After school. At home.", body: "Join one real class at your level, free, in UAE time, and see how it works before you decide." },
  },
  {
    slug: "abu-dhabi",
    city: "Abu Dhabi",
    clock: "UAE",
    zone: 0,
    heading: "O Level and A Level Accounting, Business and Economics classes for Abu Dhabi students",
    description:
      "Live online O Level, IGCSE, AS and A Level Accounting, Business and Economics classes for Abu Dhabi students, in UAE time, with every class recorded.",
    intro:
      `Abu Dhabi is one hour behind Pakistan, so the classes run from ${UAE.day.from} to ${UAE.day.to} your time, ${DAYS}. Each level has its own block, and you only join yours.`,
    local: [
      {
        title: "Weekends stay free",
        body: [
          `The Abu Dhabi government, like the federal government, has Saturday and Sunday as the weekend. My classes run ${DAYS}, so Friday evening, Saturday and Sunday are yours for revision or rest.`,
          `School hours differ from school to school, so check where your block falls against your own timetable. AS starts latest, at ${UAE.as.from}.`,
        ],
      },
      {
        title: "Entering without a school",
        body: [
          "The British Council has an office in Abu Dhabi as well as in Dubai and Sharjah. If you are at a school recognised by the Ministry of Education, you need a No Objection Certificate from it before you can enter privately. The UAE guide walks through it.",
        ],
      },
    ],
    guide: UAE_GUIDE,
    faq: [
      {
        q: "Can I take subjects at two levels, for example AS Economics and O Level Business?",
        a: `The levels run one after another, not at the same time, so yes. O Level runs from ${UAE.o.from} and AS from ${UAE.as.from} UAE time. Ask on WhatsApp and I will check the combination with you.`,
      },
    ],
    sources: ["uaeWeek", "bcUae"],
    trial: { title: "Your block. Your evening.", body: "Join one real class at your level, free, in UAE time, and see how a lesson and a marked test work before you decide." },
  },
  {
    slug: "riyadh",
    city: "Riyadh",
    clock: "Saudi",
    zone: 1,
    heading: "O Level and A Level Accounting, Business and Economics classes for Riyadh students",
    description:
      `Live online O Level, IGCSE, AS and A Level Accounting, Business and Economics classes for Riyadh students, ${SA.day.from} to ${SA.day.to} Saudi time. Free trial lesson.`,
    intro:
      `Saudi Arabia is two hours behind Pakistan, so classes run from ${SA.day.from} to ${SA.day.to} Riyadh time, ${DAYS}. Every class day is one of your school days, and your weekend stays free.`,
    local: [
      {
        title: "How the two weeks line up",
        body: [
          `Saudi Arabia's official week is Sunday to Thursday, with Friday and Saturday off. My classes run ${DAYS}. So Sunday is a school day with no class, the other four have both, and your weekend has neither.`,
        ],
      },
      {
        title: `If school runs past ${SA.a2.from}`,
        body: [
          `Only the A2 block starts that early. O Level starts at ${SA.o.from} and AS at ${SA.as.from} Riyadh time. If you are A2 and your school day runs late, the recording stays open for 48 hours.`,
        ],
      },
      {
        title: "Entering without a school",
        body: [
          "The British Council's Riyadh office is in the Diplomatic Quarter. If you need special arrangements in the exam, apply through it at least six weeks before the exam date, with a medical certificate issued in the last two years.",
        ],
      },
    ],
    guide: SA_GUIDE,
    faq: [
      {
        q: "Is there a class on Sunday?",
        a: `No. Classes run ${DAYS} Pakistan time, which is the same days in Saudi Arabia. Sunday is a school day for you without a class.`,
      },
    ],
    sources: ["saWeek", "bcSa", "bcSaRiyadh"],
    trial: { title: "Four class days. A free weekend.", body: "Join one real class at your level, free, in Saudi time, and see how it fits your week before you decide." },
  },
  {
    slug: "jeddah",
    city: "Jeddah",
    clock: "Saudi",
    zone: 1,
    heading: "O Level and A Level Accounting, Business and Economics classes for Jeddah students",
    description:
      "Live online O Level, IGCSE, AS and A Level Accounting, Business and Economics classes for Jeddah students, in Saudi time, every class recorded. Free trial lesson.",
    intro:
      `Classes run from ${SA.day.from} to ${SA.day.to} Saudi time, ${DAYS}. There is no class on Friday or Saturday, so your weekend is free for past papers and rest.`,
    local: [
      {
        title: "Your school calendar may not match Riyadh's",
        body: [
          "In 2025, schools in Jeddah and Taif, and in the Makkah and Madinah regions, started the year a week after most of the country. Private and international schools can also move their start date by up to two weeks from the official calendar.",
          "None of that changes the class timetable, which runs on the same days every week. It does mean that if you compare notes with a friend in Riyadh, your terms may not line up.",
        ],
      },
      {
        title: "Make Friday your paper day",
        body: [
          "A weekend afternoon is the best time in the week for a timed past paper question, and there is no class on Friday. My suggestion: do one past paper question under timed conditions that afternoon, while the week is still fresh, and bring it to the next class if it went wrong.",
        ],
      },
      {
        title: "Entering without a school",
        body: [
          "The British Council has an office in Jeddah. If you spot a mistake in your exam entry, contact it straight away, because each session has a deadline for corrections.",
        ],
      },
    ],
    guide: SA_GUIDE,
    faq: [
      {
        q: "I am A2 and school ends after the class starts. What happens?",
        a: `The A2 block runs from ${SA.a2.from} to ${SA.a2.to} Saudi time. Watch the recording the same day: it stays open for 48 hours. O Level and AS start later, at ${SA.o.from} and ${SA.as.from}.`,
      },
    ],
    sources: ["saWeek", "saRegions2025", "saPrivateSchools", "bcSa"],
    trial: { title: "Try one class. Then decide.", body: "Join one real class at your level, free, in Saudi time, and see how a lesson and a marked test work." },
  },
  {
    slug: "doha",
    city: "Doha",
    clock: "Qatar",
    zone: 1,
    heading: "O Level and A Level Accounting, Business and Economics classes for Doha students",
    description:
      `Live online O Level, IGCSE, AS and A Level Accounting, Business and Economics classes for Doha students, ${SA.day.from} to ${SA.day.to} Qatar time. Free trial lesson.`,
    intro:
      `Qatar is two hours behind Pakistan, so classes run from ${SA.day.from} to ${SA.day.to} Doha time, ${DAYS}. Private candidates in Qatar register through the British Council, which has its own process here.`,
    local: [
      {
        title: "School and class, side by side",
        body: [
          "Schools in Qatar run Sunday to Thursday, with a shorter day on Thursday. Friday is not a school day and has no class either, and Sunday has school but no class.",
          `If school runs past the first class at ${SA.a2.from}, it only affects A2. The recording stays open for 48 hours.`,
        ],
      },
      {
        title: "Entering without a school in Qatar",
        body: [
          "The British Council registers private candidates through its online school exams system, using a valid Qatar ID. Its rules follow the Ministry of Education and Higher Education: candidates are generally expected to be 18 or over.",
          "Keep a copy of your Qatar ID, passport photos and the signed declaration ready. If you are under 18, you need a No Objection Letter from the Ministry of Education and Higher Education before you register, and an application without it is not processed.",
          "Private candidates can take any subject except those with practical exams. Accounting, Business and Economics are written papers only, so all three are open to you.",
        ],
      },
    ],
    faq: [
      {
        q: "When do Cambridge registrations open in Qatar?",
        a: "The British Council publishes dates for each session. For October / November 2026, regular registration ran from 13 July to 10 August 2026, with late registration at a penalty fee until 14 September 2026. Check its page for May / June 2027.",
      },
    ],
    sources: ["qaWeek", "qaThursday", "bcQa", "bcQaDates", "bcQaFaq"],
    trial: { title: "Your time zone. My class.", body: "Join one real class at your level, free, in Qatar time, and see how it fits around school before you decide." },
  },
  {
    slug: "sharjah",
    city: "Sharjah",
    clock: "UAE",
    zone: 0,
    heading: "O Level and A Level Accounting, Business and Economics classes for Sharjah students",
    description:
      `Live online O Level, IGCSE, AS and A Level Accounting, Business and Economics classes for Sharjah students, ${UAE.day.from} to ${UAE.day.to} UAE time. Free trial lesson.`,
    intro:
      `Sharjah's private schools run Monday to Thursday, and my classes run on the same four days. The first class is at ${UAE.day.from} UAE time and the last one ends at ${UAE.day.to}, so your long weekend stays free.`,
    local: [
      {
        title: "A four day school week",
        body: [
          "Since January 2022, the Sharjah Private Education Authority has set private schools in Sharjah to work four days, Monday to Thursday, with Friday, Saturday and Sunday as the weekend. My classes keep to the same four days, so your three days off have no class.",
          `Only the A2 block starts at ${UAE.a2.from}. O Level starts at ${UAE.o.from} and AS at ${UAE.as.from} UAE time. If you are A2 and school runs late, the recording stays open for 48 hours.`,
        ],
      },
      {
        title: "Sitting exams from Sharjah",
        body: [
          "If your school enters you, nothing changes. If you are entering on your own, the British Council has an office in Sharjah, but candidates registered there sit their exams in Dubai, so plan the journey for each paper.",
          "If you are at a school recognised by the Ministry of Education, you need a No Objection Certificate from it before you can enter privately. The UAE guide walks through it.",
        ],
      },
    ],
    guide: UAE_GUIDE,
    faq: [
      {
        q: "Is there a class on Friday, when school is off?",
        a: `No. Classes run ${DAYS}, the same days as Sharjah's private schools. Friday is free for past papers or rest.`,
      },
    ],
    sources: ["shjSchoolWeek", "shjWorkweek", "bcUae"],
    trial: { title: "Four school days. Four class days.", body: "Join one real class at your level, free, in UAE time, and see how it fits your week before you decide." },
  },
  {
    slug: "kuwait",
    city: "Kuwait",
    clock: "Kuwait",
    zone: 1,
    heading: "O Level and A Level Accounting, Business and Economics classes for Kuwait students",
    description:
      `Live online O Level, IGCSE, AS and A Level Accounting, Business and Economics classes for Kuwait students, ${SA.day.from} to ${SA.day.to} Kuwait time. Free trial lesson.`,
    intro:
      `Kuwait is two hours behind Pakistan, so classes run from ${SA.day.from} to ${SA.day.to} Kuwait time, ${DAYS}. Private candidates in Kuwait enter through the British Council in Kuwait City.`,
    local: [
      {
        title: "How the two weeks line up",
        body: [
          "Kuwait's official working week is Sunday to Thursday, with Friday and Saturday off. If your school keeps the same week, Sunday is a school day with no class, the other four have both, and your weekend has neither.",
          `Only the A2 block starts at ${SA.a2.from}. O Level starts at ${SA.o.from} and AS at ${SA.as.from} Kuwait time. If you are A2 and school runs late, the recording stays open for 48 hours.`,
        ],
      },
      {
        title: "Entering without a school in Kuwait",
        body: [
          "The British Council registers private candidates through its online School Registration System. You choose Kuwait as the country and British Council Kuwait City as the location.",
          "You register with either your passport or your Civil ID, and the name you enter should match it. Your entry is not processed until it is paid.",
        ],
      },
    ],
    faq: [
      {
        q: "Is there a class on Sunday?",
        a: `No. Classes run ${DAYS} Pakistan time, which is the same days in Kuwait. Sunday is a school day for you without a class.`,
      },
    ],
    sources: ["kwWeek", "bcKw", "bcKwGuide"],
    trial: { title: "Your time zone. Your level.", body: "Join one real class at your level, free, in Kuwait time, and see how it fits around school before you decide." },
  },
  {
    slug: "bahrain",
    city: "Bahrain",
    clock: "Bahrain",
    zone: 1,
    heading: "O Level and A Level Accounting, Business and Economics classes for Bahrain students",
    description:
      `Live online O Level, IGCSE, AS and A Level Accounting, Business and Economics classes for Bahrain students, ${SA.day.from} to ${SA.day.to} Bahrain time. Free trial lesson.`,
    intro:
      `Bahrain is two hours behind Pakistan, so classes run from ${SA.day.from} to ${SA.day.to} Bahrain time, ${DAYS}. Private candidates register online, then hand in their documents at the British Council in person.`,
    local: [
      {
        title: "How the two weeks line up",
        body: [
          "Bahrain's weekly holidays are Friday and Saturday, and government offices work Sunday to Thursday. If your school keeps the same week, Sunday is a school day with no class, the other four have both, and your weekend has neither.",
          `Only the A2 block starts at ${SA.a2.from}. O Level starts at ${SA.o.from} and AS at ${SA.as.from} Bahrain time. If you are A2 and school runs late, the recording stays open for 48 hours.`,
        ],
      },
      {
        title: "Entering without a school in Bahrain",
        body: [
          "For Cambridge, you fill in the registration form online through the British Council's School Registration System. Then you take the signed form to a British Council office with two recent passport photos and a copy of your valid passport or CPR.",
          "Your entry is not processed until it is paid. Collect your Statement of Entry from the British Council at least three weeks before your exams, or a week before if you entered late, and bring it with your ID on exam day.",
        ],
      },
    ],
    faq: [
      {
        q: "Do I have to visit the British Council in person?",
        a: "Yes. You hand in the signed form with your photos and ID at a British Council office, and you collect your Statement of Entry there before the exams.",
      },
    ],
    sources: ["bhWeek", "bcBh"],
    trial: { title: "Four class days. A free weekend.", body: "Join one real class at your level, free, in Bahrain time, and see how a lesson and a marked test work before you decide." },
  },
];

export const gulfCityPage = (slug: string) => GULF_CITY_PAGES.find((c) => c.slug === slug) ?? null;
