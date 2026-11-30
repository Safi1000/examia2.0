"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

const noSubscribe = () => () => {};
// A browser that says it has no PDF viewer at all would show an empty box.
const hasPdfViewer = () => (navigator as Navigator & { pdfViewerEnabled?: boolean }).pdfViewerEnabled !== false;
const useViewer = () => useSyncExternalStore(noSubscribe, hasPdfViewer, () => true);

/**
 * The PDF preview, only where it shows. The page already leaves it out for
 * Android and in-app browsers (from the user agent); here a browser without a
 * PDF viewer drops it too.
 */
export function ReportPreview({ src, initialShow }: { src: string; initialShow: boolean }) {
  const viewer = useViewer();
  if (!initialShow || !viewer) return null;
  // Laptops and tablets: the PDF in a frame. Phones get ReportPicture instead.
  return <iframe src={src} title="Monthly report" className="mt-8 hidden h-[70vh] w-full rounded-card border border-hairline bg-surface md:block" />;
}

/** "Open the report" in a new tab, only where the browser can show a PDF itself. The page leaves it out on Android. */
export function OpenReportLink({ href }: { href: string }) {
  const viewer = useViewer();
  if (!viewer) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener"
      className="inline-flex h-12 w-full select-none items-center justify-center rounded-full border border-border-strong px-7 sm:w-72 text-base font-semibold text-ink transition-[background-color,border-color,transform] duration-150 ease-[var(--ease-out)] hover:border-ink-3 hover:bg-surface-2 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
    >
      Open the report
    </a>
  );
}

/**
 * Phones: the same one-page report, drawn full width as a picture, so a parent
 * sees it straight away instead of a tiny A4 page in a frame (or, on Android
 * and inside WhatsApp, no preview at all). Drawn in the browser by pdf.js
 * (from unpdf, already used by the site), only on phone-width screens, so
 * laptops never load it. Pinch to zoom; the Download button keeps the PDF.
 * If anything fails, nothing shows and the page is as it was.
 */
export function ReportPicture({ src, alt }: { src: string; alt: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<"loading" | "done" | "failed">("loading");

  useEffect(() => {
    if (!window.matchMedia("(max-width: 767px)").matches) return;
    let cancelled = false;
    (async () => {
      try {
        const [{ getDocumentProxy }, res] = await Promise.all([import("unpdf"), fetch(src)]);
        if (!res.ok) throw new Error(String(res.status));
        const pdf = await getDocumentProxy(new Uint8Array(await res.arrayBuffer()));
        const page = await pdf.getPage(1);
        const el = canvas.current;
        if (cancelled || !el) return;
        // Sharp on the phone's screen, with room to zoom in twice.
        const cssWidth = el.parentElement?.clientWidth || window.innerWidth;
        const scale = (cssWidth * Math.min(3, (window.devicePixelRatio || 1) * 2)) / page.getViewport({ scale: 1 }).width;
        const viewport = page.getViewport({ scale });
        el.width = Math.floor(viewport.width);
        el.height = Math.floor(viewport.height);
        const ctx = el.getContext("2d");
        if (!ctx) throw new Error("no canvas");
        await page.render({ canvasContext: ctx, viewport, canvas: el } as Parameters<typeof page.render>[0]).promise;
        if (!cancelled) setState("done");
      } catch {
        if (!cancelled) setState("failed");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [src]);

  if (state === "failed") return null;
  return (
    <div className="mt-8 md:hidden">
      <div
        className={`overflow-hidden rounded-card border border-hairline bg-surface ${state === "loading" ? "animate-pulse" : ""}`}
        style={{ aspectRatio: "595 / 842" }}
      >
        <canvas ref={canvas} role="img" aria-label={alt} className="block h-auto w-full" />
      </div>
    </div>
  );
}
