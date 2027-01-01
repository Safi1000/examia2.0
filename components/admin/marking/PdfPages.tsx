"use client";

import { useEffect, useRef, useState } from "react";
import { loadPdfJs } from "@/lib/notes-client";

/**
 * A mark scheme PDF, drawn page by page beside the work (a tablet can't show a
 * PDF in the page by itself). `load` gives the file, or null when there is none.
 */
export function PdfPages({ id, load, forget, none }: { id: string; load: (id: string) => Promise<Blob | null>; /** Lets a failed file be asked for again. */ forget: () => void; none: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [say, setSay] = useState("Opening the mark scheme…");
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    let live = true;
    const el = box.current!;
    void (async () => {
      try {
        const file = await load(id);
        if (!live) return;
        if (!file) return setSay(none);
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
        forget();
        if (live) setSay("The mark scheme didn't open.");
      }
    })();
    return () => {
      live = false;
      el.replaceChildren();
    };
    // `load` and `forget` only follow the id.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, turn]);
  return (
    <>
      {say && <p role="status" className="px-3 py-3 text-sm text-ink-2">{say} {say.includes("didn't") && <button type="button" className="min-h-11 font-semibold text-ink underline underline-offset-4" onClick={() => { setSay("Opening the mark scheme…"); setTurn(turn + 1); }}>Try again</button>}</p>}
      <div ref={box} />
    </>
  );
}
type View = { width: number; height: number };
type Lib = { getDocument(o: { data: ArrayBuffer }): { promise: Promise<{ numPages: number; getPage(n: number): Promise<{ getViewport(o: { scale: number }): View; render(o: { canvasContext: CanvasRenderingContext2D; viewport: View }): { promise: Promise<void> } }> }> } };
