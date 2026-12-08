/**
 * One page per subject in each of the three big Pakistan city pages
 * (/online-classes/[city]/[subject]), because people search as
 * level + subject + city ("A Level Accounting teacher in Lahore").
 *
 * Every fact on these pages already lives elsewhere on the site: syllabus
 * codes and level wording in lib/subjects.ts, class times in lib/timetable.ts,
 * the city's own facts in lib/city-pages.ts. This file only adds the line
 * under the heading, so nothing here can drift from the checked pages.
 * Islamabad and Rawalpindi share one page per subject: two pages with the
 * same words would be near copies, which Google ignores.
 */
import { CITY_PAGES, type CityPage } from "@/lib/city-pages";
import { SUBJECT_PAGES, type SubjectInfo } from "@/lib/subjects";

/** The parent city pages that get subject pages. */
export const SUBJECT_CITY_SLUGS = ["karachi", "lahore", "islamabad-rawalpindi"] as const;
type CitySlug = (typeof SUBJECT_CITY_SLUGS)[number];
type SubjectSlug = "accounting" | "business" | "economics";

/**
 * What each city's pages show beyond the shared offer, so the same subject in
 * two cities is not the same page: where marks are lost (examiner reports),
 * the exam dates, or the 2027 syllabus changes. All three already exist on the
 * site; each page shows one in full and links the other two.
 */
export type CityExtra = "mistakes" | "dates" | "changes";
export const CITY_EXTRA: Record<string, CityExtra> = { karachi: "mistakes", lahore: "dates", "islamabad-rawalpindi": "changes" };

/** Cities where I also teach in person. */
export const IN_PERSON_CITY: Record<string, boolean> = { "islamabad-rawalpindi": true };

/** The line under the heading, written for that subject in that city. */
const INTRO: Record<CitySlug, Record<SubjectSlug, string>> = {
  karachi: {
    accounting:
      "Live online Accounting classes you join from home in Karachi, from double entry at O Level to investment appraisal at A2, with a test I mark myself every week.",
    business:
      "Live online Business classes you join from home in Karachi, from business types and the marketing mix at O Level to strategy and stakeholder conflict at A2.",
    economics:
      "Live online Economics classes you join from home in Karachi, from supply and demand at O Level to elasticity, market failure and macro policy at A Level.",
  },
  lahore: {
    accounting:
      "Accounting for Lahore students, live online in the evening. You log in from home, I mark your test every week, and every recording stays open for 48 hours.",
    business:
      "Business for Lahore students, live online. From the marketing mix at O Level to strategy and the long case study questions at A2, with a weekly test I make and mark myself.",
    economics:
      "Economics for Lahore students, live online. Supply and demand at O Level, market failure at AS, macro policy and evaluation at A2, with a marked test every week.",
  },
  "islamabad-rawalpindi": {
    accounting:
      "I teach Accounting in person in Rawalpindi and Islamabad, and live online for anyone who would rather not travel. O Level 7707, IGCSE 0452 and AS and A Level 9706.",
    business:
      "I teach Business in person in Rawalpindi and Islamabad, and live online too. O Level, IGCSE, AS and A2, with a weekly test I make and mark myself.",
    economics:
      "I teach Economics in person in Rawalpindi and Islamabad, and live online too. Diagrams, data response and the evaluation questions, from O Level to A2.",
  },
};

export interface CitySubjectPage {
  city: CityPage;
  subject: SubjectInfo;
  path: string;
  inPerson: boolean;
  /** <title> without the brand. "Teacher" is the word people type with a city. */
  seoTitle: string;
  /** Shown by Google only. */
  description: string;
  heading: string;
  intro: string;
}

export const citySubjectPath = (citySlug: string, subjectSlug: string) => `/online-classes/${citySlug}/${subjectSlug}`;

export const CITY_SUBJECT_PAGES: CitySubjectPage[] = SUBJECT_CITY_SLUGS.flatMap((citySlug) => {
  const city = CITY_PAGES.find((c) => c.slug === citySlug)!;
  const inPerson = !!IN_PERSON_CITY[citySlug];
  return SUBJECT_PAGES.map((subject): CitySubjectPage => {
    const s = subject.subject;
    return {
      city,
      subject,
      path: citySubjectPath(citySlug, subject.slug),
      inPerson,
      seoTitle: `O and A Level ${s} Teacher in ${city.city}`,
      description: inPerson
        ? `O Level, IGCSE and A Level ${s} teacher in Islamabad and Rawalpindi. I teach ${s} in person and live online. Free trial lesson.`
        : `O Level, IGCSE and A Level ${s} teacher for ${city.city} students. Live online classes, recorded, with a marked test every week. Free trial lesson.`,
      heading: inPerson
        ? `O Level and A Level ${s} classes in ${city.city}`
        : `O Level and A Level ${s} classes for ${city.city} students`,
      intro: INTRO[citySlug][subject.slug as SubjectSlug],
    };
  });
});

export const citySubjectPage = (citySlug: string, subjectSlug: string) =>
  CITY_SUBJECT_PAGES.find((p) => p.city.slug === citySlug && p.subject.slug === subjectSlug) ?? null;

/** Structured data: this subject's classes, for people in this city. */
export function citySubjectServiceLd(p: CitySubjectPage, siteUrl: string, personId: string) {
  const places = p.city.slug === "islamabad-rawalpindi" ? ["Islamabad", "Rawalpindi"] : [p.city.city];
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    name: `O Level, IGCSE and A Level ${p.subject.subject} classes for students in ${p.city.city}`,
    serviceType: `${p.subject.subject} classes for Cambridge O Level, IGCSE, AS and A Level`,
    url: `${siteUrl}${p.path}`,
    provider: { "@type": "Person", "@id": personId, name: "Hamza" },
    areaServed: places.map((name) => ({ "@type": "City", name, containedInPlace: { "@type": "Country", name: "Pakistan" } })),
  };
}
