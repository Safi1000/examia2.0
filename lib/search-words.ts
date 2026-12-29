/**
 * What a student searches for stays on their device. Words in the page address
 * (?q=) reach Meta and Google with every page view, so they are kept beside the
 * address instead, in the browser's own note for this step of the visit
 * (history.state). A reload and the Back button both bring them back.
 */
export type SearchPage = "/search" | "/past-papers/search";

const NOTE = "htWords";
const HERE = "ht-search-words";
let waiting: { to: SearchPage; words: string } | null = null;

/** Writes past Next.js and the analytics scripts, which both listen to window.history.replaceState. */
const write = (state: unknown, url: string) => History.prototype.replaceState.call(window.history, state, "", url);

/** Call it as the visitor leaves for a search page: that page picks the words up. */
export function sendWords(to: SearchPage, words: string) {
  waiting = { to, words: words.trim() };
  // Already there (the menu's search box, used on the search page): nothing else will tell it.
  if (window.location.pathname === to) window.dispatchEvent(new Event(HERE));
}

/** The words to search for on arrival: just sent, or kept from before a reload or Back. */
export function takeWords(on: SearchPage): string {
  if (waiting?.to === on) {
    const { words } = waiting;
    waiting = null;
    keepWords(words);
    return words;
  }
  const kept: unknown = (window.history.state as Record<string, unknown> | null)?.[NOTE];
  return typeof kept === "string" ? kept : "";
}

/** Remembers the words for this step of the visit. */
export function keepWords(words: string) {
  try {
    write({ ...(window.history.state as object | null), [NOTE]: words.trim() }, window.location.href);
  } catch {
    // Safari stops very quick repeats: the next one keeps it.
  }
}

/** Runs when words are sent to the page that is already open. */
export function onWords(run: () => void) {
  window.addEventListener(HERE, run);
  return () => window.removeEventListener(HERE, run);
}

/**
 * For app/layout.tsx, before anything else on the page runs: an address that
 * arrives with ?q= (an old link, or the search box used before the page woke up)
 * is cleaned, and its words kept, before Meta or Google load.
 */
export const CLEAN_ADDRESS = `try{if(/^\\/(past-papers\\/)?search\\/?$/.test(location.pathname)){var u=new URL(location.href),w=u.searchParams.get("q");if(w!==null){u.searchParams.delete("q");history.replaceState(Object.assign({},history.state,{${NOTE}:w.trim()}),"",u.pathname+u.search+u.hash)}}}catch(e){}`;
