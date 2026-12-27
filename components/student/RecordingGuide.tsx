"use client";

import { Icon } from "@/components/ui/Icons";
import { useId, useRef, useState } from "react";
import { driveAt, guideFor, secondsAt, type GuideSlot } from "@/lib/recording-guide";

type Note = { time: string; text: string };
type Recording = GuideSlot & { key: string; url: string };
type Props = { recording: Recording; studentId: string; onOpen: () => void; parts?: Array<{ s: number; label: string }> };
const stampOf = (s: number) => String(Math.floor(s/60)).padStart(2,"0")+":"+String(s%60).padStart(2,"0");

function readNotes(key: string): Note[] {
  try {
    const rows: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    if (Array.isArray(rows)) return rows.filter(n => typeof n?.time === "string" && secondsAt(n.time) >= 0 && typeof n.text === "string");
  } catch { /* A browser can block storage. */ }
  return [];
}

// Mount only in response to opening a player or a guide, keyed by account and class.
export function RecordingGuide({ recording, studentId, onOpen, parts = [] }: Props) {
  const id = useId();
  const guide = guideFor(recording) ?? (parts.length ? { length: stampOf(parts[parts.length-1].s+300), points: parts.map(p => [stampOf(p.s), p.label] as const) } : undefined);
  const storageKey = JSON.stringify(["ht-moments-v1", studentId, recording.key]);
  const [notes, setNotes] = useState(() => readNotes(storageKey));
  const [message, setMessage] = useState("");
  const [query, setQuery] = useState("");
  const [time, setTime] = useState("");
  const [text, setText] = useState("");
  const [selected, select] = useState("");
  const timeField = useRef<HTMLInputElement>(null);
  const index = guide ? Math.max(0,guide.points.findLastIndex(([at]) => secondsAt(at) <= secondsAt(selected))) : 0;
  const matches = (value: string) => value.toLowerCase().includes(query.trim().toLowerCase());
  const rows = [
    ...(guide?.points ?? []).map(([at, label]) => ({ time: at, text: label, saved: false })),
    ...notes.map(n => ({ ...n, saved: true })),
  ].filter(n => matches(n.time + " " + n.text)).sort((a,b) => secondsAt(a.time) - secondsAt(b.time));
  const save = (next: Note[], status: string) => {
    setNotes(next);
    try {
      if (next.length) localStorage.setItem(storageKey, JSON.stringify(next));
      else localStorage.removeItem(storageKey);
      setMessage(status);
    } catch { setMessage("Notes can’t save in this browser. Copy them before you close this."); }
  };
  const input = "min-h-11 min-w-0 w-full rounded-lg border border-border-strong bg-bg px-3 text-base text-ink";
  const open = (at: string) => { select(at); setTime(at); onOpen(); };
  const step = (to: number, label: string, icon: React.ReactNode) => {
    const point = guide?.points[to];
    const style = "inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border-strong";
    return point ? <a href={driveAt(recording.url,point[0]) ?? undefined} aria-label={label+": "+point[1]}
      title={point[0]+", "+point[1]} target="_blank" rel="noreferrer" onClick={()=>open(point[0])}
      className={style+" bg-surface-2 hover:border-brand hover:text-brand"}>{icon}</a>
      : <span aria-hidden="true" className={style+" opacity-30"}>{icon}</span>;
  };
  return <div className="min-w-0 space-y-3 text-sm text-ink">
    <div className="flex items-center justify-between gap-2">
      <h3 className="text-lg font-semibold tracking-tight">{guide ? "Parts of this class" : "My notes"}</h3>
      {guide && <button type="button" onClick={()=>timeField.current?.focus()} className="inline-flex min-h-11 items-center gap-1 rounded-full px-2 font-semibold text-brand hover:bg-surface-2">
        <Icon.Plus className="size-4"/> Add note
      </button>}
    </div>
    {guide && <div className="rounded-tile border border-border-strong bg-bg px-3 pt-3">
      <div className="flex items-center gap-2">
        {step(index-1,"Previous part",<Icon.ChevronLeft />)}
        <div className="min-w-0 flex-1 text-center" aria-live="polite">
          <span className="block text-xs font-semibold tabular-nums text-brand">Part {index+1} of {guide.points.length}</span>
          <span className="mt-1 block text-sm font-semibold">{guide.points[index][1]}</span>
        </div>
        {step(index+1,"Next part",<Icon.ChevronRight />)}
      </div>
      <nav aria-label="Parts of this class" className="flex gap-0.5">
      {guide.points.map(([at, label], i) => <a key={at} title={at + ", " + label} aria-label={at + ", " + label}
        href={driveAt(recording.url,at) ?? undefined} target="_blank" rel="noreferrer" onClick={()=>open(at)}
        style={{ flex: secondsAt(guide.points[i+1]?.[0] ?? guide.length) - secondsAt(at), minWidth: 12 }}
        className="group flex min-h-11 items-center">
        <span className={"h-2 w-full rounded-sm group-hover:bg-brand group-focus-visible:bg-brand " + (index === i ? "bg-brand" : "bg-ink-3")} />
      </a>)}
    </nav></div>}
    {guide && <p className="text-xs leading-5 text-ink-2">Pause here first. Each time opens the class in a new Drive tab at that point.</p>}
    {(guide || notes.length > 0) && <>
      <label className="relative block" htmlFor={id+"q"}>
        <span className="sr-only">Find a topic or note</span>
        <Icon.Search className="pointer-events-none absolute left-3 top-3 size-5 text-ink-3"/>
      <input type="search" placeholder="Find a topic or note" id={id+"q"} className={input+" pl-10"} value={query} onChange={e => setQuery(e.target.value)} />
      </label>
      {rows.length === 0 && <p role="status">No matches. Try a shorter phrase.</p>}
      <ul className="space-y-1">
        {rows.map(n => <li className={"flex items-center rounded-xl "+(selected===n.time ? "bg-brand-soft" : "hover:bg-surface-2")} key={String(n.saved)+n.time}>
          <a href={driveAt(recording.url,n.time) ?? undefined} target="_blank" rel="noreferrer" onClick={() => open(n.time)}
            className="flex min-h-11 min-w-0 flex-1 items-center gap-3 px-2 py-2" aria-current={selected === n.time ? "true" : undefined}>
            <span className="shrink-0 rounded-md bg-bg px-2 py-1 font-mono text-xs font-semibold text-brand">{n.time}</span>
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{n.saved && <small className="block text-ink-2">My note</small>}{n.text}</span>
            <Icon.NewTab className="size-3.5 shrink-0 text-ink-3"/>
          </a>
          {n.saved && <button type="button" aria-label={"Remove note at "+n.time} className="min-h-11 min-w-11 text-xl" onClick={() => save(notes.filter(x=>x.time!==n.time),"Note removed.")}>×</button>}
        </li>)}
      </ul>
    </>}
    <form className="space-y-2 border-t border-border pt-3" onSubmit={e => {
      e.preventDefault();
      const sec = secondsAt(time);
      if (sec < 0) { setMessage("Enter minutes and seconds, for example 04:29."); return; }
      const stamp = String(Math.floor(sec/60)).padStart(2,"0")+":"+String(sec%60).padStart(2,"0");
      if (notes.some(n => n.time === stamp)) { setMessage("A note already exists at this time."); return; }
      save([...notes, {time: stamp, text: text.trim() || "Saved moment"}], "Moment saved in this browser.");
      setTime(""); setText(""); setQuery("");
    }}>
      <label className="block font-medium" htmlFor={id+"t"}>Time on the video (mm:ss)</label>
      <input ref={timeField} id={id+"t"} value={time} onChange={e=>setTime(e.target.value)} placeholder="04:29" className={input} required maxLength={6} />
      <label className="block font-medium" htmlFor={id+"n"}>Note (optional)</label>
      <input id={id+"n"} className={input} value={text} onChange={e=>setText(e.target.value)} maxLength={180} />
      <button className="min-h-11 w-full rounded-full bg-brand px-4 font-semibold text-on-brand">Save moment</button>
      <p className="text-xs text-ink-2">Saved on this device only. The recording still closes on time.</p>
      <p role="status">{message}</p>
    </form>
  </div>;
}
