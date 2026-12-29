/**
 * Class times and country facts for /online-classes/gulf. The timetable is
 * kept in Pakistan time (lib/timetable.ts); these offsets turn it into local
 * time, so the page follows timetable changes. None of these countries use
 * daylight saving, and neither does Pakistan.
 *
 * Eight Gulf city pages were folded into this one on 29 Dec 2026 (they forward
 * in next.config.ts). What was true of one place only is in GULF_COUNTRIES.
 */
import { DEFAULT_SCHEDULE, LEVEL_LABEL, classDaysWords, classHours, levelBlocks, span } from "@/lib/timetable";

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
  khdaWeek: { label: "Dubai private school week (KHDA)", href: "https://web.khda.gov.ae/en/Guides/Parents/Faq/4-5-day-week-FAQs-for-Dubai-private-schools" },
  khdaFriday: { label: "Dubai school Fridays (Gulf News)", href: "https://gulfnews.com/uae/education/dubais-khda-announces-early-friday-closure-for-schools-from-january-2026-1.500384365" },
  uaeWeek: { label: "UAE government working week", href: "https://u.ae/en/information-and-services/jobs/Sector-of-employment/working-in-uae-government-sector/working-hours-in-the-public-sector" },
  shjSchoolWeek: { label: "Sharjah private school week (Sharjah24)", href: "https://www.sharjah24.ae/en/Articles/2021/12/12/SPEA-announces-new-changes-of-school-timings-in-private-schools" },
  bcUae: { label: "British Council UAE candidate information", href: "https://www.britishcouncil.ae/sites/default/files/candidate_information_flyer_-_oct_nov_2026.pdf" },
  bcUaeCentres: { label: "British Council UAE attached centres", href: "https://www.britishcouncil.ae/en/exam/igcse-school/choosing/find-british-council-attached-centre" },
  saWeek: { label: "Saudi working week (Saudi Press Agency)", href: "https://www.spa.gov.sa/en/bee255bdbb" },
  bcSa: { label: "British Council Saudi Arabia", href: "https://www.britishcouncil.sa/en/exam/igcse-school/register" },
  qaWeek: { label: "Qatar school hours (Qatar News Agency)", href: "https://qna.org.qa/en/news/news-details?id=qatar-to-apply-summer-school-hours-on-may-3&date=27/04/2026" },
  qaThursday: { label: "Qatar Ministry of Education study plans", href: "https://www.edu.gov.qa/en/News/Details/9271800" },
  bcQa: { label: "British Council Qatar, private candidates", href: "https://www.britishcouncil.qa/en/exam/igcse-school/register/private-candidates" },
  bcQaDates: { label: "dates and deadlines", href: "https://www.britishcouncil.qa/en/exam/igcse-school/register/registration-dates-deadlines" },
  bcQaFaq: { label: "questions and answers", href: "https://www.britishcouncil.qa/sites/default/files/faqs_schools_exams.pdf" },
  bcOm: { label: "British Council Oman, private candidates", href: "https://www.britishcouncil.om/en/exam/school-exams/register/private-candidates" },
  kwWeek: { label: "Kuwait working week (Kuwait News Agency)", href: "https://www.kuna.net.kw/ArticleDetails.aspx?id=3266363&language=en" },
  bcKw: { label: "British Council Kuwait, private candidates", href: "https://www.britishcouncil.com.kw/en/exam/school/how-register/private-candidates" },
  bcKwGuide: { label: "private candidates guide", href: "https://www.britishcouncil.com.kw/sites/default/files/private-candidates-guide_2_2.pdf" },
  bhWeek: { label: "Bahrain national portal", href: "https://www.bahrain.bh/wps/portal/en/BNP/BahrainAtAGlance/AboutBahrain" },
  bcBh: { label: "British Council Bahrain, private candidates", href: "https://www.britishcouncil.bh/en/exam/school/register/private-candidates" },
} as const;

export type GulfSourceKey = keyof typeof GULF_SOURCES;

/** One country: its school week beside my class week, and how to enter exams there without a school. */
export interface GulfCountry {
  id: string;
  country: string;
  /** Index into GULF_ZONES. */
  zone: number;
  week: string[];
  exams: string[];
  /** Private candidate guide for this country, if there is one. */
  guide?: { href: string; label: string };
  sources: GulfSourceKey[];
}

/** The class days, from the timetable. The lines about Friday being free rest on there being no
 * Friday class: scripts/check-public-times.mjs says so if that changes. */
const DAYS = classDaysWords();
const SA_A2 = classHours(2, "A2");

export const GULF_COUNTRIES: GulfCountry[] = [
  {
    id: "uae",
    country: "UAE",
    zone: 0,
    week: [
      "Dubai: private schools have Saturday and Sunday off. Since January 2026 they finish by 11:30 am on Fridays. I have no class on Friday, so that afternoon is good for a past paper question.",
      "Abu Dhabi: the government has Saturday and Sunday off. School hours differ, so check yours against the time for your level.",
      `Sharjah: private schools run four days, Monday to Thursday. My classes run ${DAYS} too, so your long weekend stays free.`,
    ],
    exams: [
      "The British Council has offices in Dubai, Abu Dhabi and Sharjah. The Dubai one is in Oud Metha. If you register in Sharjah, you sit your exams in Dubai, so plan the journey.",
      "You need a No Objection Certificate. If your school is recognised by the Ministry of Education, that school writes it. The British Council says the Ministry does not endorse the certificates it issues, so ask your next school or university what it accepts.",
      "Some Dubai schools also run British Council exams. It calls them attached centres and lists them on its site.",
    ],
    guide: { href: "/private-candidates/uae", label: "UAE private candidate guide" },
    sources: ["khdaWeek", "khdaFriday", "uaeWeek", "shjSchoolWeek", "bcUae", "bcUaeCentres"],
  },
  {
    id: "saudi-arabia",
    country: "Saudi Arabia",
    zone: 1,
    week: [
      "The official week is Sunday to Thursday. Sunday has school but no class, and your Friday and Saturday stay free.",
      `Only A2 starts as early as ${SA_A2.from}. If school ends after that, watch the recording the same day.`,
    ],
    exams: ["You enter through the British Council. It has offices in Riyadh, Jeddah and Al Khobar. The Riyadh one is in the Diplomatic Quarter."],
    guide: { href: "/private-candidates/saudi-arabia", label: "Saudi Arabia private candidate guide" },
    sources: ["saWeek", "bcSa"],
  },
  {
    id: "qatar",
    country: "Qatar",
    zone: 1,
    week: ["Schools run Sunday to Thursday, and Thursday is shorter. Sunday has school but no class. Friday has neither."],
    exams: [
      "You register online with the British Council, using a valid Qatar ID. Private candidates are generally expected to be 18 or over.",
      "If you are under 18, get a No Objection Letter from the Ministry of Education and Higher Education first. Without it, your form is not processed.",
      "Keep a copy of your Qatar ID, passport photos and the signed declaration ready. You cannot enter subjects with practical exams. Accounting, Business and Economics have written papers only, so all three are open to you.",
    ],
    sources: ["qaWeek", "qaThursday", "bcQa", "bcQaDates", "bcQaFaq"],
  },
  {
    id: "kuwait",
    country: "Kuwait",
    zone: 1,
    week: ["The official working week is Sunday to Thursday. If your school keeps it, Sunday has school but no class, and your weekend stays free."],
    exams: [
      "You register online with the British Council. Choose Kuwait as the country and British Council Kuwait City as the place.",
      "Use your passport or your Civil ID, and type your name just as it is written there. Your entry is not processed until it is paid.",
    ],
    sources: ["kwWeek", "bcKw", "bcKwGuide"],
  },
  {
    id: "bahrain",
    country: "Bahrain",
    zone: 1,
    week: ["Friday and Saturday are the weekly holidays. If your school keeps them, Sunday has school but no class, and your weekend stays free."],
    exams: [
      "You fill in the British Council form online. Then you take the signed form to its office with two recent passport photos and a copy of your passport or CPR. Your entry is not processed until it is paid.",
      "Collect your Statement of Entry there at least three weeks before your exams, or one week before if you entered late. Bring it with your ID on exam day.",
    ],
    sources: ["bhWeek", "bcBh"],
  },
  {
    id: "oman",
    country: "Oman",
    zone: 0,
    week: ["Oman is on the same clock as the UAE. Check the times against the week your own school keeps."],
    exams: [
      "You fill in the British Council form online. It sends every email about your entry to the address you give, so use one you check. Its office then handles the rest and the payment, in person or by phone.",
      "About three weeks before your exams, you collect your Statement of Entry and your exam venue details from the office.",
    ],
    sources: ["bcOm"],
  },
];
