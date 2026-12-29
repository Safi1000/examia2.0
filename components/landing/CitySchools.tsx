import type { ReactNode } from "react";
import { Section, Table } from "@/components/study/StudyBits";
import { SCHOOLS_CHECKED, SCHOOL_COUNTS, SCHOOL_FINDER } from "@/lib/city-pages";

/**
 * What Cambridge's own school finder shows for each city: how many Cambridge
 * schools it lists and how many it marks as accepting private candidates.
 * Always dated and sourced. The text under the table is the page's own.
 */
export function CitySchools({ title, places, children }: { title: string; places: string[]; children: ReactNode }) {
  const rows = SCHOOL_COUNTS.filter((s) => places.includes(s.place));
  return (
    <Section title={title}>
      <Table
        caption="Cambridge schools by city"
        head={["City", "Schools", "Private candidates"]}
        rows={rows.map((s) => [s.place, `${s.centres} Cambridge schools`, s.privateOk ? `${s.privateOk} accept private candidates` : "None accept private candidates"])}
      />
      <div className="mt-6 space-y-4 text-lg leading-relaxed text-body">{children}</div>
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
