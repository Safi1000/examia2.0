import type { SearchRow } from "@/lib/past-papers";
import type { SiteRow } from "@/lib/site-search";

/** Both search lists, fetched once, the first time any search box is used. */
export type SearchData = { site: SiteRow[]; papers: SearchRow[] };
let dataPromise: Promise<SearchData | null> | null = null;
const list = <T,>(url: string) => fetch(url).then((r) => (r.ok ? (r.json() as Promise<T[]>) : Promise.reject(new Error(String(r.status)))));

export const loadSearch = () =>
  (dataPromise ??= Promise.all([list<SiteRow>("/search.json"), list<SearchRow>("/past-papers/search.json")])
    .then(([site, papers]) => ({ site, papers }))
    .catch(() => {
      dataPromise = null;
      return null;
    }));

/** The day it is in Pakistan, so an answer about a date stops once the date has gone. */
export const todayInPakistan = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
