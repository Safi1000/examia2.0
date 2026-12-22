"use client";

import { useEffect, useRef, useState } from "react";
import type { Question } from "@/types";
import { supabase } from "@/lib/supabase";
import { DEMO } from "@/lib/demo";
import { loadPdfJs } from "@/lib/notes-client";
import { chipClass } from "@/components/ui/Segmented";
import { PaperImage } from "@/components/PageStack";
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
        {past ? <MarkSchemePanel prompt={question.prompt} tall /> : scheme ? <Guide testId={testId} /> : null}
      </div>
    </section>
  );
}
const NONE: string[] = [];

/** One guide per test for the whole session: the next student's paper has it at once. */
const guides = new Map<string, Promise<Blob | null>>();
async function getGuide(testId: string): Promise<Blob | null> {
  if (DEMO) return null;
  const { data } = await supabase().auth.getSession();
  const res = await fetch(`/api/admin/marking-guide?test=${encodeURIComponent(testId)}`, { headers: { Authorization: `Bearer ${data.session?.access_token ?? ""}` }, cache: "no-store" });
  if (res.ok) return res.blob();
  if (((await res.json().catch(() => ({}))) as { missing?: boolean }).missing) return null;
  throw new Error("guide");
}

/** This test's own marking guide, drawn page by page beside the answer (a tablet can't show a PDF in the page by itself). */
function Guide({ testId }: { testId: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [say, setSay] = useState("Opening the mark scheme…");
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    let live = true;
    const el = box.current!;
    void (async () => {
      try {
        const job = guides.get(testId) ?? getGuide(testId);
        guides.set(testId, job);
        const file = await job;
        if (!live) return;
        if (!file) return setSay("No mark scheme saved for this test yet.");
        const lib = (await loadPdfJs()) as unknown as Lib;
        const doc = await lib.getDocument({ data: await file.arrayBuffer() }).promise;
        for (let n = 1; n <= doc.numPages && live; n++) {
          const page = await doc.getPage(n);
          const one = page.getViewport({ scale: 1 }), view = page.getViewport({ scale: 1400 / one.width });
          const c = document.createElement("canvas");
          c.width = view.width;
          c.height = view.height;
          c.className = "mb-3 block w-full rounded-lg bg-white";
          c.setAttribute("role", "img");
          c.setAttribute("aria-label", `Mark scheme, page ${n}`);
          await page.render({ canvasContext: c.getContext("2d")!, viewport: view }).promise;
          if (!live) return;
          el.append(c);
          setSay("");
        }
      } catch {
        guides.delete(testId);
        if (live) setSay("The mark scheme didn't open.");
      }
    })();
    return () => {
      live = false;
      el.replaceChildren();
    };
  }, [testId, turn]);
  return (
    <>
      {say && <p role="status" className="px-3 py-3 text-sm text-ink-2">{say} {say.includes("didn't") && <button type="button" className="min-h-11 font-semibold text-ink underline underline-offset-4" onClick={() => { setSay("Opening the mark scheme…"); setTurn(turn + 1); }}>Try again</button>}</p>}
      <div ref={box} />
    </>
  );
}
type View = { width: number; height: number };
type Lib = { getDocument(o: { data: ArrayBuffer }): { promise: Promise<{ numPages: number; getPage(n: number): Promise<{ getViewport(o: { scale: number }): View; render(o: { canvasContext: CanvasRenderingContext2D; viewport: View }): { promise: Promise<void> } }> }> } };
