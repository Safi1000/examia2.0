"use client";

import { useRef, useState } from "react";
import { Button, Icon } from "@/components/ui";
import { marksOf, type PaperChoice } from "@/lib/paper-parts";
import type { Part, PartList } from "@/lib/mark-data";
import { findTopics } from "@/lib/mark-store";

/** Question, topic, marks, remove. */
const ROW = "grid grid-cols-[4rem_minmax(0,1fr)_4rem_2.25rem] items-center gap-2";
const box = "h-11 w-full min-w-0 rounded-field border border-field bg-surface px-2.5 text-base text-ink focus-visible:outline-2 focus-visible:outline-brand";
/** "2(b)(ii)" typed by hand -> its id and question number. */
function idOf(label: string): { id: string; q: number } | null {
  const m = label.toLowerCase().replace(/[^a-z0-9]/g, "").match(/^(\d{1,3})([a-h]?)([ivx]{0,4})$/);
  return m ? { id: `${m[1]}${m[2]}${m[3]}`, q: Number(m[1]) } : null;
}

/**
 * The questions inside a paper: read from the PDF, shown as one line, opened
 * only to correct something. Marking by question and the topic figures use it.
 */
export function PartsEditor({ value, reading, marks, hint, onChange, onFile }: {
  value: (Pick<PartList, "parts" | "choices"> & { problems: string[]; topics: string[] }) | null;
  reading: boolean;
  /** What the question is worth now. */
  marks: number;
  hint?: { level?: string | null; subject?: string | null };
  onChange: (next: { parts: Part[]; choices: PaperChoice[]; topics?: string[] }) => void;
  onFile: (f: File) => void;
}) {
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [worth, setWorth] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const [topics, setTopics] = useState<string[]>([]);
  const parts = value?.parts ?? [], choices = value?.choices ?? [];
  const sum = marksOf({ parts, choices });
  const unsure = parts.filter((p) => !p.sure).length;
  const names = [...new Set([...(value?.topics ?? []), ...topics, ...parts.map((p) => p.topic)])].filter(Boolean);
  const problems = [...(value?.problems ?? []), ...(parts.length && sum !== marks ? [`The list adds up to ${sum}, the question is worth ${marks}.`] : [])];
  const put = (id: string, n: Partial<Part>) => onChange({ parts: parts.map((p) => (p.id === id ? { ...p, ...n } : p)), choices });
  async function show() {
    setOpen(!open);
    // A saved list has no topic menu yet.
    if (!open && !value?.topics.length && !topics.length) setTopics((await findTopics({}, null, hint ?? {})).topics);
  }
  function add() {
    const at = idOf(label), n = Number(worth);
    if (!at || !n || parts.some((p) => p.id === at.id)) return;
    onChange({ parts: [...parts, { ...at, label: label.trim(), marks: Math.min(100, n), topic: "", sure: false }].sort((a, b) => a.q - b.q), choices });
    setLabel("");
    setWorth("");
  }
  if (reading) return <p role="status" className="text-sm text-ink-2">Reading the questions and marks from the paper…</p>;
  const listed = open || (!!value && !parts.length);
  return (
    <section aria-label="Questions in this paper">
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <p className="text-sm text-ink-2">
          {parts.length ? <><span className="font-semibold text-ink">{parts.length} {parts.length === 1 ? "question part" : "question parts"}, {sum} marks</span>{unsure > 0 && <span className="ml-2">{unsure} {unsure === 1 ? "topic" : "topics"} to check</span>}</> : "No question list yet"}
        </p>
        <span className="flex gap-4">
          <input ref={file} type="file" accept="application/pdf" className="sr-only" aria-label="Read the questions from a PDF" onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }} />
          <button type="button" onClick={() => file.current?.click()} className="min-h-11 text-sm font-semibold text-ink-2 hover:text-ink">{parts.length ? "Read again" : "Read from the PDF"}</button>
          <button type="button" aria-expanded={listed} onClick={() => void show()} className="min-h-11 text-sm font-semibold text-ink-2 hover:text-ink">{open ? "Hide the list" : parts.length ? "See the list" : "Type it"}</button>
        </span>
      </div>
      {problems.map((p) => <p key={p} className="mb-1 text-sm font-semibold text-warning">{p} {parts.length ? "Correct it in the list." : "Type the list once."}</p>)}
      {listed && (
        <div className="mt-2">
          {parts.length > 0 && <div className={`${ROW} pb-1 text-sm text-ink-3`}><span>Question</span><span>Topic</span><span>Marks</span><span /></div>}
          <ul className="space-y-1.5">
            {parts.map((p) => (
              <li key={p.id} className={ROW}>
                <span className="text-base font-semibold text-ink">{p.label}</span>
                <select aria-label={`Topic of question ${p.label}`} value={p.sure ? p.topic : p.topic ? "?" : ""} onChange={(e) => put(p.id, { topic: e.target.value === "?" ? p.topic : e.target.value, sure: !!e.target.value })} className={`${box} truncate`}>
                  <option value="">No topic</option>
                  {!p.sure && p.topic && <option value="?">Check: {p.topic}</option>}
                  {names.map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
                <input inputMode="numeric" autoComplete="off" aria-label={`Marks for question ${p.label}`} value={p.marks || ""} onChange={(e) => put(p.id, { marks: Math.min(100, Number(e.target.value.replace(/\D/g, ""))) })} className={`${box} text-center tabular-nums`} />
                <button type="button" aria-label={`Remove question ${p.label}`} onClick={() => onChange({ parts: parts.filter((x) => x.id !== p.id), choices })} className="grid h-11 w-9 place-items-center text-ink-3 hover:text-ink"><Icon.Close className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
          {/* A new part: "4(b)" and its marks. */}
          <div className="mt-3 flex items-center gap-2" onKeyDown={(e) => { if (e.key === "Enter" && !e.metaKey && !e.ctrlKey) { e.preventDefault(); add(); } }}>
            <input aria-label="Question to add" placeholder="2(b)" value={label} onChange={(e) => setLabel(e.target.value)} className={`${box} max-w-24`} />
            <input aria-label="Its marks" placeholder="Marks" inputMode="numeric" value={worth} onChange={(e) => setWorth(e.target.value.replace(/\D/g, ""))} className={`${box} max-w-20`} />
            <Button type="button" size="sm" variant="secondary" disabled={!idOf(label) || !worth} onClick={add}>Add</Button>
          </div>
        </div>
      )}
    </section>
  );
}
