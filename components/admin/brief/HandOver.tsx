"use client";

import { useState } from "react";
import { chipClass } from "@/components/ui/Segmented";
import { panelTitle } from "@/components/admin/surface";
import { addTopics, topicMarks, type Hand, type PaperMarks, type PartList } from "@/lib/mark-data";
import { patchHand } from "@/lib/mark-store";
import { Bars } from "@/components/admin/brief/parts";

const TAGS = ["Did not revise", "Careless", "Weak diagrams", "No judgement", "Ran out of time"];
const field = "mt-2 h-11 w-full rounded-field border border-border-strong bg-paper px-3.5 text-base text-ink placeholder:text-ink-3 focus-visible:outline-2 focus-visible:outline-brand";

/**
 * Once every question has a mark: what this paper shows, one task for the
 * student (it goes into the comment they get with the result), one line for Hamza.
 */
export function HandOver({ studentId, submissionId, name, sheets, hand, own, onTask }: {
  studentId: string;
  submissionId: string;
  name: string;
  sheets: Array<{ list: PartList; data: PaperMarks }>;
  hand: Hand | null | undefined;
  /** Hamza is marking: no line to himself. */
  own: boolean;
  onTask: (task: string) => void;
}) {
  const topics = addTopics(sheets.map((s) => topicMarks(s.list, s.data.marks)));
  const weak = [...topics].filter((t) => t.got < t.of).sort((a, b) => b.of - b.got - (a.of - a.got))[0];
  const lost = weak ? sheets.flatMap((s) => s.list.parts.filter((p) => p.topic === weak.name && s.data.marks[p.id] !== undefined).map((p) => ({ label: p.label, n: p.marks - s.data.marks[p.id] }))).filter((x) => x.n > 0).sort((a, b) => b.n - a.n) : [];
  const fixes = weak ? [`Redo question ${lost.slice(0, 2).map((x) => x.label).join(" and ")}`, `Read the notes on ${weak.name}`, `Do 10 marks of questions on ${weak.name}`] : [];
  const task = hand?.fix?.sub === submissionId ? hand.fix.task : "";
  const note = hand?.note?.text ?? "";
  const [type, setType] = useState(false);
  const [text, setText] = useState(note);
  const setTask = (v: string) => {
    if (!weak) return;
    patchHand(studentId, { fix: v ? { topic: weak.name, stage: "task", task: v, sub: submissionId, at: "" } : { topic: weak.name, stage: "fix", task: "", sub: submissionId, at: "" } });
    onTask(v);
  };
  return (
    <div className="mt-6 grid gap-x-10 gap-y-6 md:grid-cols-2">
      <div><h2 className={`${panelTitle} mb-4`}>What this paper shows</h2><Bars t={topics} one /></div>
      <div className="space-y-5">
        {weak && (
          <div>
            <p className="mb-2 text-sm font-semibold text-ink-2">Task for {name}, in the comment with the result</p>
            <div className="flex flex-wrap gap-1.5">{[["No task", ""], ...fixes.map((f) => [f, f])].map(([l, v]) => <button key={l} type="button" aria-pressed={task === v} onClick={() => setTask(v)} className={`${chipClass(task === v)} max-w-full`}><span className="truncate">{l}</span></button>)}</div>
          </div>
        )}
        {!own && (
          <div>
            <p className="mb-2 text-sm font-semibold text-ink-2">Tell Hamza</p>
            <div className="flex flex-wrap gap-1.5">
              {TAGS.map((t) => <button key={t} type="button" aria-pressed={note === t} onClick={() => { setType(false); patchHand(studentId, { note: note === t ? "" : t }); }} className={chipClass(note === t)}>{t}</button>)}
              <button type="button" aria-pressed={type} onClick={() => { setText(note); setType(!type); }} className={chipClass(type)}>Write</button>
            </div>
            {type && <input autoFocus aria-label="Note for Hamza" maxLength={160} placeholder="One line" className={field} value={text} onChange={(e) => { setText(e.target.value); patchHand(studentId, { note: e.target.value }); }} />}
          </div>
        )}
      </div>
    </div>
  );
}
