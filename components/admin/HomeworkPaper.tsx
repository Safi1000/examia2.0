"use client";

import { useState } from "react";
import type { Assignment } from "@/types";
import { chipClass } from "@/components/ui";
import { PaperImage } from "@/components/PageStack";
import { usePaperUrls } from "@/components/PaperCrop";
import { MarkSchemePanel } from "@/components/admin/MarkSchemePanel";
import { PdfPages } from "@/components/admin/marking/PdfPages";
import { forgetScheme, schemeFile, useSchemes } from "@/lib/homework-scheme";
import { idsInText, sourceLabel, withoutSourcesLine } from "@/lib/paper-builder";

/** Beside the hand-ins: the question sheet the students were given, or its mark scheme, one tap apart. */
export function HomeworkPaper({ homework }: { homework: Assignment }) {
  const [scheme, setScheme] = useState(false);
  const { urls } = usePaperUrls(homework.attachments);
  const own = useSchemes();
  const papers = idsInText(homework.instructions);
  const words = withoutSourcesLine(homework.instructions ?? "");
  // Its own PDF is asked for unless the server said there is none.
  const ownOne = !own || own.has(homework.id) || !papers.length;
  return (
    <section aria-label="Question sheet and mark scheme" className="flex min-h-0 flex-col @min-[60rem]:sticky @min-[60rem]:top-0 @min-[60rem]:h-[calc(88dvh-7.5rem)]">
      <div className="flex shrink-0 gap-1.5 pb-2">
        <button type="button" aria-pressed={!scheme} onClick={() => setScheme(false)} className={`${chipClass(!scheme)} min-h-11`}>Question sheet</button>
        <button type="button" aria-pressed={scheme} onClick={() => setScheme(true)} className={`${chipClass(scheme)} min-h-11`}>Mark scheme</button>
      </div>
      {/* Both stay where they were scrolled to. */}
      <div tabIndex={0} role="group" aria-label="Question sheet" className={scheme ? "hidden" : box}>
        {words && <p className="whitespace-pre-line text-pretty px-2 pb-3 pt-1 text-base leading-relaxed text-ink">{words}</p>}
        <div className="space-y-3">
          {urls.map((u, i) => <PaperImage key={u} url={u} width={1400} loading={i < 2 ? "eager" : "lazy"} alt={`Question sheet, page ${i + 1}`} className="block w-full rounded-lg bg-white" />)}
        </div>
        {!words && !urls.length && <p className="px-2 py-2 text-sm text-ink-2">No question sheet was attached to this homework.</p>}
      </div>
      <div tabIndex={0} role="group" aria-label="Mark scheme" className={scheme ? box : "hidden"}>
        {scheme && ownOne && <PdfPages id={homework.id} load={schemeFile} forget={() => forgetScheme(homework.id)} none={papers.length ? "" : "No mark scheme on this homework yet. Add it with Edit."} />}
        {scheme && papers.map((id) => (
          <div key={id} className="mb-5">
            <p className="px-2 pb-1 text-base font-semibold text-ink">{sourceLabel(id).replace(" · ", ", ")}</p>
            <MarkSchemePanel prompt={sourceLabel(id)} tall />
          </div>
        ))}
      </div>
    </section>
  );
}
const box = "max-h-[55dvh] min-h-0 flex-1 overflow-auto overscroll-contain rounded-tile bg-surface-2 p-2 outline-none focus-visible:outline-2 focus-visible:outline-brand @min-[60rem]:max-h-none";
