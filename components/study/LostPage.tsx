"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { KNOWN_CODES, type KnownCode } from "@/lib/known-codes";
import { sendWords } from "@/lib/search-words";

const focus = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";
const quiet = `inline-flex min-h-11 items-center font-semibold text-body underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:text-ink ${focus}`;

/** What a broken address was about: its syllabus, and its last part as plain words. */
export function readAddress(path: string): { known: KnownCode | null; words: string } {
  let clean = path;
  try {
    clean = decodeURIComponent(path);
  } catch {
    // A half written % sign: use the address as it is.
  }
  const codes: string[] = clean.match(/\d{4}/g) ?? [];
  const known = KNOWN_CODES.find((c) => codes.includes(c.code) || (!!c.next && codes.includes(c.next))) ?? null;
  const last = clean.split("/").filter(Boolean).pop() ?? "";
  const words = last
    .replace(/\.[a-z0-9]{2,5}$/i, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .slice(0, 60);
  return { known, words };
}

/**
 * The way on from an address that does not exist. A known syllabus code in the
 * address offers that syllabus's pages; anything else goes in the search box.
 * The box is a form to /search, so it also works before the page wakes up.
 */
export function LostPage() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [known, setKnown] = useState<KnownCode | null>(null);

  // The page itself is made once for every broken address, so the address is read here.
  useEffect(() => {
    const t = setTimeout(() => {
      const found = readAddress(window.location.pathname);
      setKnown(found.known);
      setQ((typed) => typed || (found.known ? found.known.code : found.words));
    }, 0);
    return () => clearTimeout(t);
  }, []);

  return (
    <div>
      {known && (
        <div className="mb-8">
          <p className="text-lg font-semibold text-foreground">Were you looking for one of these?</p>
          <ul className="mt-2">
            {[
              { href: `/past-papers/${known.papers}`, label: `${known.name} past papers` },
              { href: `/past-papers/${known.papers}/topics`, label: "Questions by topic" },
              { href: `/grade-thresholds/${known.marks}`, label: "Marks needed for each grade" },
            ].map((l) => (
              <li key={l.href}>
                <Link prefetch={false} href={l.href} className={`text-lg ${quiet}`}>
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      <form
        action="/search"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          sendWords("/search", q);
          router.push("/search");
        }}
        className="flex flex-col gap-3 sm:flex-row"
      >
        <label className="relative block flex-1">
          <span className="sr-only">Search the site</span>
          <svg aria-hidden viewBox="0 0 20 20" className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-faint" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <circle cx="9" cy="9" r="6" />
            <path d="m14 14 4 4" />
          </svg>
          <input
            type="search"
            name="q"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="A topic or a paper code"
            className={`min-h-14 w-full rounded-full border border-hairline-strong bg-card pl-12 pr-5 text-lg text-ink placeholder:text-faint ${focus}`}
          />
        </label>
        <button type="submit" className={`min-h-14 rounded-full border border-hairline-strong px-7 text-lg font-semibold text-foreground transition-colors duration-150 hover:border-white/25 ${focus}`}>
          Search
        </button>
      </form>

      {!known && (
        <div className="mt-10">
          <p className="text-base font-semibold text-foreground">Or open the past papers for your subject</p>
          <ul className="mt-2 sm:columns-2">
            {KNOWN_CODES.map((c) => (
              <li key={c.code}>
                <Link prefetch={false} href={`/past-papers/${c.papers}`} className={`tabular-nums ${quiet}`}>
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
