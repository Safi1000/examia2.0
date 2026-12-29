/**
 * Search-engine seam: the canonical site URL, the public routes for the
 * sitemap, and schema.org structured data builders. Server-safe (no window).
 */
import { COMPANY_NAME } from "@/lib/config";
import { LANDING } from "@/lib/landing";
import { SUBJECT_PAGES, tuitionPath } from "@/lib/subjects";
import { classDayNames, levelBlocks } from "@/lib/timetable";

/** No trailing slash. The live site serves on www (hamzateaches.com redirects there). Override per deploy. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.hamzateaches.com").replace(
  /\/$/,
  "",
);

export const absolute = (path: string) => `${SITE_URL}${path === "/" ? "" : path}`;

/** Every indexable page. Keep in sync with isPublicPath in lib/public-paths.ts. */
/** Adds the brand to a page title only while the whole title fits Google's ~60 characters. */
export const fitTitle = (t: string) => (t.length + 16 <= 60 ? `${t} | Hamza Teaches` : t);

export const PUBLIC_ROUTES: Array<{ path: string; priority: number }> = [
  { path: "/", priority: 1 },
  { path: "/about", priority: 0.6 },
  { path: "/contact", priority: 0.4 },
  { path: "/corrections", priority: 0.3 },
  // /guides is hidden until the PDF pack launches (noindex on the page).
  { path: "/blog", priority: 0.7 },
  { path: "/tools/grade-predictor", priority: 0.6 },
  { path: "/tools", priority: 0.6 },
  { path: "/syllabus", priority: 0.7 },
  { path: "/tools/ratio-calculator", priority: 0.6 },
  { path: "/tools/revision-planner", priority: 0.6 },
  { path: "/tools/exam-countdown", priority: 0.6 },
  { path: "/tools/break-even-calculator", priority: 0.6 },
  { path: "/tools/elasticity-calculator", priority: 0.6 },
  { path: "/tools/depreciation-calculator", priority: 0.6 },
  { path: "/tools/investment-appraisal-calculator", priority: 0.6 },
  // Study pages: indexed and in the sitemap, but kept off the landing page.
  { path: "/grade-thresholds", priority: 0.7 },
  { path: "/past-papers", priority: 0.8 },
  { path: "/losing-marks", priority: 0.6 },
  { path: "/private-candidates/pakistan", priority: 0.6 },
  { path: "/private-candidates/uae", priority: 0.6 },
  { path: "/private-candidates/saudi-arabia", priority: 0.6 },
  { path: "/online-classes", priority: 0.6 },
  { path: "/online-classes/gulf", priority: 0.6 },
  { path: "/privacy", priority: 0.2 },
  { path: "/terms", priority: 0.2 },
];

const ORG_ID = `${SITE_URL}/#organization`;
export const PERSON_ID = `${SITE_URL}/#hamza`;

/** Every profile that is Hamza / Hamza Teaches. Search engines use these to join them into one entity. */
export const SAME_AS = [LANDING.instagram, LANDING.youtube, LANDING.facebook];

/** Where Hamza teaches in person; online classes reach everywhere else. */
const AREA_SERVED = [
  { "@type": "City", name: "Rawalpindi", containedInPlace: { "@type": "Country", name: "Pakistan" } },
  { "@type": "City", name: "Islamabad", containedInPlace: { "@type": "Country", name: "Pakistan" } },
];

/** Teaching hours, Pakistan time: the days and hours of the weekly timetable (lib/timetable.ts). */
const OPENING_HOURS = [
  {
    "@type": "OpeningHoursSpecification",
    dayOfWeek: classDayNames(),
    opens: levelBlocks().reduce((m, b) => (b.from < m ? b.from : m), "23:59"),
    closes: levelBlocks().reduce((m, b) => (b.to > m ? b.to : m), "00:00"),
  },
];

export function organizationLd() {
  return {
    "@context": "https://schema.org",
    "@type": "EducationalOrganization",
    "@id": ORG_ID,
    name: COMPANY_NAME,
    url: SITE_URL,
    description:
      "Accounting, Business and Economics classes for Cambridge and Pearson Edexcel O Level, IGCSE, AS and A Level: live online worldwide and in person in Rawalpindi and Islamabad, taught by Hamza Sadakat since 2022.",
    address: { "@type": "PostalAddress", addressLocality: "Rawalpindi", addressRegion: "Punjab", addressCountry: "PK" },
    areaServed: AREA_SERVED,
    openingHoursSpecification: OPENING_HOURS,
    sameAs: SAME_AS,
    email: LANDING.email,
    telephone: `+${LANDING.waNumber}`,
    founder: { "@id": PERSON_ID },
    logo: absolute("/apple-icon"),
    knowsAbout: [
      "Accounting",
      "Business Studies",
      "Economics",
      "Cambridge O Level",
      "Cambridge IGCSE",
      "Cambridge International AS & A Level",
      "Pearson Edexcel International GCSE",
      "Pearson Edexcel International A Level",
    ],
  };
}

/**
 * Hamza as a person: the teacher behind the brand. One @id everywhere (PERSON_ID),
 * and the url is /about, the page that says who Hamza is.
 */
export function personLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    "@id": PERSON_ID,
    // Use this exact spelling on every profile (Instagram, YouTube, LinkedIn, Google).
    name: "Hamza Sadakat",
    givenName: "Hamza",
    familyName: "Sadakat",
    alternateName: ["Hamza Teaches", "Hamza Sadaqat"],
    url: absolute("/about"),
    image: absolute("/hamza.jpg"),
    jobTitle: "Accounting, Business and Economics teacher",
    worksFor: { "@id": ORG_ID },
    hasCredential: { "@type": "EducationalOccupationalCredential", name: "ACCA Affiliate", recognizedBy: { "@type": "Organization", name: "ACCA", url: "https://www.accaglobal.com" } },
    workLocation: AREA_SERVED,
    sameAs: SAME_AS,
    knowsAbout: ["Accounting", "Business Studies", "Economics", "Cambridge O Level", "Cambridge IGCSE", "Cambridge International AS & A Level", "Pearson Edexcel"],
  };
}

export function websiteLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${SITE_URL}/#website`,
    name: COMPANY_NAME,
    url: SITE_URL,
    publisher: { "@id": ORG_ID },
    inLanguage: "en",
  };
}

/**
 * One Article (blog posts and the written guides). Author points at the one Person
 * by @id, with /about as the url, and repeats the name, as Google asks for author markup. Dates
 * must be the page's real published and last changed dates (yyyy-mm-dd).
 */
export function articleLd(a: {
  path: string;
  headline: string;
  description: string;
  datePublished: string;
  dateModified?: string;
  image?: string;
  section?: string;
  about?: string[];
}) {
  const url = absolute(a.path);
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    "@id": `${url}#article`,
    headline: a.headline,
    description: a.description,
    datePublished: a.datePublished,
    dateModified: a.dateModified ?? a.datePublished,
    url,
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    image: a.image ?? absolute("/opengraph-image"),
    inLanguage: "en",
    isAccessibleForFree: true,
    ...(a.section ? { articleSection: a.section } : {}),
    ...(a.about?.length ? { about: a.about } : {}),
    author: {
      "@type": "Person",
      "@id": PERSON_ID,
      name: "Hamza Sadakat",
      url: absolute("/about"),
      jobTitle: "Accounting, Business and Economics teacher",
    },
    publisher: { "@type": "EducationalOrganization", "@id": ORG_ID, name: COMPANY_NAME, url: SITE_URL },
  };
}

export function faqLd(items: Array<{ q: string; a: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
}

export function breadcrumbLd(trail: Array<{ name: string; path: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map((t, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: t.name,
      item: absolute(t.path),
    })),
  };
}

/** One Course per subject and level: all of them on the homepage, one subject's on its tuition page. */
export function coursesLd(slug?: string) {
  return SUBJECT_PAGES.filter((s) => !slug || s.slug === slug).flatMap((s) =>
    s.levels.map((l) => ({
      "@context": "https://schema.org",
      "@type": "Course",
      name: `${s.subject} classes: ${l.level}`,
      description: `${l.title}. ${l.body} Cambridge and Pearson Edexcel.`,
      courseCode: l.codes,
      url: absolute(tuitionPath(s.slug)),
      provider: { "@id": ORG_ID, "@type": "EducationalOrganization", name: COMPANY_NAME },
      inLanguage: "en",
      hasCourseInstance: [{ "@type": "CourseInstance", courseMode: "online" }],
      offers: { "@type": "Offer", category: "Paid" },
    })),
  );
}

export function toolLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "Grade predictor",
    url: absolute("/tools/grade-predictor"),
    applicationCategory: "EducationalApplication",
    operatingSystem: "Any",
    isAccessibleForFree: true,
    provider: { "@id": ORG_ID },
  };
}
