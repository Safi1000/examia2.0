"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icons";

type Neighbour = { label: string; open: () => void };

const control = "inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full text-sm font-semibold transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-brand disabled:cursor-default disabled:opacity-35 aria-disabled:opacity-40";

/**
 * A class recording, played inside the portal: Google Drive's own player in a
 * frame, full screen over the page. While it is open and on screen the seconds
 * are counted and handed back (once a minute, and when it closes).
 */
export function RecordingPlayer({
  previous, next, guide, guideLabel = "My notes",
  fileId,
  url,
  title,
  sub,
  onTime,
  onClose,
}: {
  previous?: Neighbour; next?: Neighbour;
  guide?: React.ReactNode;
  guideLabel?: string;
  fileId: string;
  url: string;
  title: string;
  sub: string;
  onTime: (seconds: number) => void;
  onClose: () => void;
}) {
  const [panel, setPanel] = useState(false);
  const [zoom, setZoom] = useState(100);
  const viewport = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const toolbar = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const changeZoom = (value: number) => {
    setZoom(value);
    if (value === 100) viewport.current?.scrollTo(0,0);
  };
  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);
  useEffect(() => {
    if ("focusGroup" in HTMLElement.prototype) return;
    const bar = toolbar.current!;
    const buttons = () => Array.from(bar.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
    const remember = (current: HTMLElement) => {
      for (const item of buttons()) item.tabIndex = item === current ? 0 : -1;
    };
    remember(buttons()[0]);
    const focus = (event: FocusEvent) => remember(event.target as HTMLElement);
    const move = (event: KeyboardEvent) => {
      if (event.altKey || event.metaKey || event.ctrlKey) return;
      const items = buttons();
      const i = items.indexOf(event.target as HTMLButtonElement);
      const at = { ArrowRight: i+1, ArrowLeft: i-1, Home: 0, End: items.length-1 }[event.key];
      if (at === undefined) return;
      event.preventDefault();
      items[(at + items.length) % items.length].focus();
    };
    bar.addEventListener("focusin", focus);
    bar.addEventListener("keydown", move);
    return () => {
      bar.removeEventListener("focusin", focus);
      bar.removeEventListener("keydown", move);
    };
  }, []);
  const pending = useRef(0);
  // "Reload" gives Drive's player a fresh start when it stalls.
  const [round, setRound] = useState(0);
  const send = useRef(onTime);
  useEffect(() => {
    send.current = onTime;
  }, [onTime]);

  useEffect(() => {
    const flush = () => {
      if (pending.current < 1) return;
      send.current(pending.current);
      pending.current = 0;
    };
    let last = Date.now();
    const tick = window.setInterval(() => {
      const now = Date.now();
      // Only while the page is on screen. A long gap means the phone slept: not counted.
      if (document.visibilityState === "visible" && now - last < 5000) pending.current += (now - last) / 1000;
      last = now;
      if (pending.current >= 60) flush();
    }, 1000);
    const onHide = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flush);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.clearInterval(tick);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flush);
      document.body.style.overflow = overflow;
      flush();
    };
  }, [onClose]);

  return (
    <dialog ref={dialog} aria-label={title+" recording"} className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none bg-black p-0 text-ink open:flex open:flex-col"
      onCancel={e => {
        e.preventDefault();
        if (panel) { setPanel(false); toggle.current?.focus(); }
        else onClose();
      }}>
      <header className="flex items-center gap-2 border-b border-border bg-bg px-2 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] sm:gap-4 sm:px-5">
        <button type="button" autoFocus onClick={onClose} aria-label="Close recording" title="Back to recordings" className={control+" bg-surface"}>
          <Icon.ArrowLeft />
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-semibold tracking-tight">{title}</h2>
          <p className="truncate text-xs text-ink-2 sm:text-sm">{sub}</p>
        </div>
        <button type="button" className={control+" text-ink-2"} onClick={() => setRound(n => n+1)} aria-label="Reload recording" title="Reload recording"><Icon.Refresh /></button>
        <a href={url} target="_blank" rel="noreferrer" aria-label="Open in Google Drive" title="Open in Google Drive"
          className={control+" border border-border-strong bg-surface sm:px-4"}>
          <Icon.NewTab className="size-4" /><span className="max-sm:hidden">Open in Drive</span>
        </a>
      </header>
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row [@media(orientation:landscape)_and_(max-height:540px)]:flex-row">
        <div ref={viewport} tabIndex={0} aria-label="Recording viewport" className="min-h-0 min-w-0 flex-1 overflow-auto">
          <div className="relative" style={{ width: zoom+"%", height: zoom+"%" }}>
        <iframe
          key={round}
          src={`https://drive.google.com/file/d/${fileId}/preview`}
          title={`${title} recording`}
          allow="autoplay; fullscreen; picture-in-picture"
          allowFullScreen
          className="h-full w-full border-0"
        />
        {/* Covers Drive's "open in a new window" corner, so the class stays in the portal. */}
        <div className="absolute right-0 top-0 h-14 w-14" aria-hidden />
      </div>
      </div>
      {guide && <aside id="lesson-guide" hidden={!panel} aria-label={guideLabel}
        className="h-[50%] shrink-0 overflow-y-auto overscroll-contain border-border bg-surface p-4 lg:h-full lg:w-96 lg:border-l [@media(orientation:landscape)_and_(max-height:540px)]:h-full [@media(orientation:landscape)_and_(max-height:540px)]:w-[44%]">
        {guide}
      </aside>}
      </div>
      <footer className="flex items-center justify-between gap-1 border-t border-border bg-bg px-2 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-5">
        {(previous || next) && <nav aria-label="Recordings in this course" className="flex gap-1">
          {([["Previous",previous],["Next",next]] as const).map(([label, item]) =>
            <button key={label} type="button" disabled={!item} onClick={item?.open} title={item?.label ?? "No other open recording"}
              aria-label={label+" recording"+(item ? ": "+item.label : "")} className={control+" border border-border-strong sm:px-3"}>
              {label==="Previous" && <Icon.ChevronLeft />}<span className="max-sm:hidden">{label}</span>{label==="Next" && <Icon.ChevronRight />}
            </button>)}
        </nav>}
        <div role="toolbar" aria-label="Player tools" ref={toolbar} {...{focusgroup:"toolbar wrap"}}
          className="ml-auto flex items-center gap-1 sm:gap-4">
          <div role="group" aria-label="Board zoom" className="flex items-center rounded-full bg-surface">
            <button type="button" className={control+" text-xl"} aria-label="Zoom out" title="Zoom out" aria-disabled={zoom===100} onClick={()=>changeZoom(Math.max(100,zoom-25))}>−</button>
            <button type="button" className={control+" tabular-nums"} aria-label={"Reset zoom, currently "+zoom+"%"} title="Reset zoom" onClick={()=>changeZoom(100)}>{zoom}%</button>
            <button type="button" className={control} aria-label="Zoom in" title="Zoom in" aria-disabled={zoom===200} onClick={()=>changeZoom(Math.min(200,zoom+25))}><Icon.Plus className="size-4" /></button>
          </div>
          {guide && <>
            <span role="separator" aria-orientation="vertical" className="h-5 w-px bg-border-strong" />
            <button ref={toggle} type="button" aria-expanded={panel} aria-controls="lesson-guide" aria-label={panel ? "Hide "+guideLabel.toLowerCase() : guideLabel}
              title={panel ? "Hide "+guideLabel.toLowerCase() : guideLabel} onClick={() => setPanel(!panel)}
              className={control+" bg-brand text-on-brand hover:!bg-brand-strong sm:px-5"}>
              {panel ? <Icon.Close /> : <Icon.Layers />}<span className="max-sm:hidden">{panel ? "Hide" : guideLabel}</span>
            </button>
          </>}
        </div>
      </footer>
    </dialog>
  );
}
