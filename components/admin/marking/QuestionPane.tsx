"use client";

import { useState } from "react";
import type { Question } from "@/types";
import { supabase } from "@/lib/supabase";
import { DEMO } from "@/lib/demo";
import { chipClass } from "@/components/ui/Segmented";
import { PaperImage } from "@/components/PageStack";
import { PdfPages } from "@/components/admin/marking/PdfPages";
import { PaperText } from "@/components/PaperText";
import { usePaperUrls } from "@/components/PaperCrop";
import { MarkSchemePanel } from "@/components/admin/MarkSchemePanel";
import { idsInText, isPastPaper, withoutSources } from "@/lib/paper-builder";

/** Left of the marking screen: the questions, or the mark scheme, one tap apart. */
export function QuestionPane({ question, number, testId }: { question: Question; number: number; testId: string }) {
  const [scheme, setScheme] = useState(false);
  const past = idsInText(question.prompt).length > 0;
  const { urls } = usePaperUrls(question.attachments ?? NONE);
  const words = isPastPaper(question) ? withoutSources(question.prompt) : question.prompt.trim();
  return (
    <section aria-label="Question paper" className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 gap-1.5 px-2 py-1.5">
        <button type="button" aria-pressed={!scheme} onClick={() => setScheme(false)} className={chipClass(!scheme)}>Questions</button>
        <button type="button" aria-pressed={scheme} onClick={() => setScheme(true)} className={chipClass(scheme)}>Mark scheme</button>
      </div>
      {/* Both stay where they were scrolled to. */}
      <div className={scheme ? "hidden" : "min-h-0 flex-1 overflow-auto overscroll-contain bg-surface-2/40 p-2"}>
        {words && (
          <div className="px-3 py-3">
            {!urls.length && <p className="mb-1 text-sm text-ink-3">Question {number}, {question.marks} marks</p>}
            <PaperText text={words} className="text-pretty text-base font-medium leading-relaxed text-ink" />
          </div>
        )}
        <div className="space-y-3">
          {urls.map((u, i) => <PaperImage key={u} url={u} width={1400} loading={i < 2 ? "eager" : "lazy"} alt={`Question paper, page ${i + 1}`} className="block w-full rounded-lg bg-white" />)}
        </div>
      </div>
      <div className={scheme ? "min-h-0 flex-1 overflow-auto overscroll-contain bg-surface-2/40 p-2" : "hidden"}>
        {past ? <MarkSchemePanel prompt={question.prompt} tall /> : scheme ? <PdfPages id={testId} load={guideOf} forget={() => guides.delete(testId)} none="No mark scheme saved for this test yet." /> : null}
      </div>
    </section>
  );
}
const NONE: string[] = [];

/** One guide per test for the whole session: the next student's paper has it at once. */
const guides = new Map<string, Promise<Blob | null>>();
function guideOf(testId: string) {
  const job = guides.get(testId) ?? getGuide(testId);
  guides.set(testId, job);
  return job;
}
async function getGuide(testId: string): Promise<Blob | null> {
  if (DEMO) return null;
  const { data } = await supabase().auth.getSession();
  const res = await fetch(`/api/admin/marking-guide?test=${encodeURIComponent(testId)}`, { headers: { Authorization: `Bearer ${data.session?.access_token ?? ""}` }, cache: "no-store" });
  if (res.ok) return res.blob();
  if (((await res.json().catch(() => ({}))) as { missing?: boolean }).missing) return null;
  throw new Error("guide");
}
