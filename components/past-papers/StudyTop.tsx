import { PastPapersNav } from "./Bits";
import { PaperSearch } from "./PaperSearch";
import { SubjectChip } from "./SubjectChip";

/**
 * The first line of a past paper page. On the website: the subject, tappable, and nothing else,
 * because the site's own menu holds Papers, Topics and Search. The phone app hides that menu,
 * so there the old switch (and search box) stay.
 */
export function StudyTop({ code, place = "papers", search }: { code?: string; place?: "papers" | "topics" | "grades"; search?: boolean }) {
  return (
    <>
      {code && <SubjectChip code={code} place={place} className="mb-7" />}
      {place !== "grades" && (
        <div className="app-only mb-8 flex flex-wrap items-center justify-between gap-3">
          <PastPapersNav className="w-fit max-w-full" />
          {search && <PaperSearch compact className="w-full sm:w-[300px]" />}
        </div>
      )}
    </>
  );
}
