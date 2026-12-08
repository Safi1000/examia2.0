import Link from "next/link";
import { Section } from "@/components/study/StudyBits";
import { SCHOOLS_CHECKED, SCHOOL_FINDER, type CityPage } from "@/lib/city-pages";

const link = "text-ink underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:decoration-current";

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * What Cambridge's own school finder shows for the city: how many Cambridge
 * schools it lists and how many it marks as accepting private candidates.
 * The one fact that truly differs from city to city; always dated and sourced.
 */
export function CitySchools({ c }: { c: CityPage }) {
  if (!c.schools.length) return null;
  return (
    <Section title={`Cambridge schools in ${c.city}`}>
      <div className="space-y-4 text-lg leading-relaxed text-body">
        {c.schools.map((s) => (
          <p key={s.place}>
            Cambridge&apos;s school finder lists {count(s.centres, "Cambridge school", "Cambridge schools")} in {s.place}, and marks{" "}
            {s.privateOk === 0 ? "none of them" : `${s.privateOk} of them`} as accepting private candidates.
          </p>
        ))}
        <p>
          Private candidates in Pakistan can also enter through the British Council. My{" "}
          <Link href="/private-candidates/pakistan" className={link}>
            private candidate guide
          </Link>{" "}
          explains how. Wherever you sit the exam, my classes are the same.
        </p>
      </div>
      <p className="mt-4 text-sm leading-relaxed text-faint">
        Source:{" "}
        <a href={SCHOOL_FINDER} rel="noopener" className="underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:text-muted-foreground">
          Cambridge International, Find a Cambridge school
        </a>
        , checked {SCHOOLS_CHECKED}. The list changes, so confirm with the school.
      </p>
    </Section>
  );
}
