/**
 * Class times by country for /online-classes. The timetable is kept in
 * Pakistan time (lib/timetable.ts); these offsets turn it into local time, so
 * the table follows timetable changes. Pakistan (UTC+5) and every country here
 * keep one fixed offset all year, with no daylight saving.
 *
 * India, Bangladesh, Malaysia and Indonesia each had a page of their own until
 * 29 Dec 2026. Those pages forward to /online-classes (next.config.ts) and what
 * was true of one country only is in COUNTRY_NOTES. Every fact in it comes from
 * the official page linked beside it. Re-check them before each session.
 */
import { LEVEL_LABEL, levelBlocks, span } from "@/lib/timetable";

/** "15:30" moved forward by n minutes (back when n is negative), wrapping past midnight. */
export const shiftMinutes = (hhmm: string, n: number) => {
  const total = (Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5)) + n + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
};

/** Minutes ahead of Pakistan, west to east. */
const CLOCKS: Array<{ country: string; aheadMin: number }> = [
  { country: "Saudi Arabia", aheadMin: -120 },
  { country: "Qatar", aheadMin: -120 },
  { country: "Kuwait", aheadMin: -120 },
  { country: "Bahrain", aheadMin: -120 },
  { country: "UAE", aheadMin: -60 },
  { country: "Oman", aheadMin: -60 },
  { country: "Pakistan", aheadMin: 0 },
  { country: "India", aheadMin: 30 },
  { country: "Bangladesh", aheadMin: 60 },
  { country: "Indonesia (WIB)", aheadMin: 120 },
  { country: "Malaysia", aheadMin: 180 },
];

/** Each level's block on each country's own clock. */
export function countryTimes(): { head: string[]; rows: string[][] } {
  const blocks = levelBlocks();
  return {
    head: ["Country", ...blocks.map((b) => LEVEL_LABEL[b.level])],
    rows: CLOCKS.map((c) => [c.country, ...blocks.map((b) => span(shiftMinutes(b.from, c.aheadMin), shiftMinutes(b.to, c.aheadMin)))]),
  };
}

export interface CountryNote {
  country: string;
  notes: string[];
  links: Array<{ label: string; href: string }>;
}

export const COUNTRY_NOTES: CountryNote[] = [
  {
    country: "India",
    notes: [
      "To enter without a school, you register with a Cambridge school or exam centre that accepts private candidates. You deal with that centre, not with Cambridge.",
      "Cambridge also runs a March exam series in India. My classes are planned around May / June. If your school enters you in March, tell me when you book the trial.",
      "The Association of Indian Universities treats passes in five IGCSE or O Level subjects, English Language included, as equal to Standard 10.",
    ],
    links: [
      { label: "Cambridge in India", href: "https://www.cambridgeinternational.org/cambridge-international-in-india/" },
      { label: "questions and answers for India", href: "https://www.cambridgeinternational.org/Images/745293-india-frequently-asked-questions.pdf" },
      { label: "register as a private candidate", href: "https://www.cambridgeinternational.org/exam-administration/private-candidates/register-as-a-private-candidate/" },
      { label: "find a centre", href: "https://www.cambridgeinternational.org/why-choose-us/find-a-cambridge-school/index.aspx" },
    ],
  },
  {
    country: "Bangladesh",
    notes: ["To enter without a school, you can register with the British Council. Subjects and dates are set for each country, so check its Bangladesh page first."],
    links: [{ label: "British Council Bangladesh", href: "https://www.britishcouncil.org.bd/en/exam/igcse-school/register" }],
  },
  {
    country: "Malaysia",
    notes: [
      "To enter without a school, you can register with the British Council in Malaysia.",
      "Cambridge says universities in Malaysia usually ask for three A Levels, and some private ones accept two. State universities may ask for SPM and have few places for Cambridge students, so check their rules early.",
    ],
    links: [
      { label: "British Council Malaysia", href: "https://www.britishcouncil.my/exam/igcse-school/how-register/registration" },
      { label: "Cambridge recognition in Malaysia", href: "https://www.cambridgeinternational.org/programmes-and-qualifications/recognition-and-acceptance/country/malaysia/" },
    ],
  },
  {
    country: "Indonesia",
    notes: [
      "To enter IGCSE or A Level exams without a school, you can register with the British Council Indonesia Foundation.",
      "Cambridge says local universities usually need the education ministry to certify your certificates. Only students from a licensed international school can get this now. The alternative is the Paket C exam. Check before you enter.",
    ],
    links: [
      { label: "British Council Indonesia Foundation", href: "https://britishcouncilfoundation.id/en/exam/school/igcse/register/private-candidates" },
      { label: "Cambridge recognition in Indonesia", href: "https://www.cambridgeinternational.org/programmes-and-qualifications/recognition-and-acceptance/country/indonesia/" },
    ],
  },
];

/** The British Council's own page on how private candidates register, for every country in its network. */
export const BC_PRIVATE = "https://internationalschools.britishcouncil.org/students/private-candidates/registration";
