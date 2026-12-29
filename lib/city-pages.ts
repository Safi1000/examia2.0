/**
 * The one city page: Islamabad and Rawalpindi, where I also teach in person.
 * Karachi, Lahore, the nine city by subject pages and eight smaller cities were
 * folded into /online-classes/pakistan and this page (13 and 29 Dec 2026):
 * Google treats city pages that share their text as doorway pages. Add a city
 * here only if there is something true and local to say about classes there.
 */
export interface CityPage {
  slug: string;
  city: string;
}

export const CITY_PAGES: CityPage[] = [{ slug: "islamabad-rawalpindi", city: "Islamabad and Rawalpindi" }];

export const cityPage = (slug: string) => CITY_PAGES.find((c) => c.slug === slug) ?? null;

/** Cambridge's public school finder, the source of every count below. */
export const SCHOOL_FINDER = "https://www.cambridgeinternational.org/why-choose-us/find-a-cambridge-school/";
/** The day the counts were read. They change, so the page always shows this date. */
export const SCHOOLS_CHECKED = "9 December 2026";

/** What the school finder showed for a city: Cambridge schools, and how many it marks as accepting private candidates. */
export interface SchoolCount {
  place: string;
  centres: number;
  privateOk: number;
}

export const SCHOOL_COUNTS: SchoolCount[] = [
  { place: "Karachi", centres: 116, privateOk: 22 },
  { place: "Lahore", centres: 97, privateOk: 26 },
  { place: "Islamabad", centres: 59, privateOk: 10 },
  { place: "Rawalpindi", centres: 21, privateOk: 0 },
];
