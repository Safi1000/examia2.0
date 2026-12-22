"use client";

import { useState } from "react";
import type { Question } from "@/types";
import { Button, Modal } from "@/components/ui";
import { useToast } from "@/components/toast";
import { PartsEditor } from "@/components/admin/PartsEditor";
import { partKeys, type PartList } from "@/lib/mark-data";
import { marksOf } from "@/lib/paper-parts";
import { readPaperFile, saveParts, type PaperRead } from "@/lib/mark-store";

/** The question list of a paper already in use: read it from the PDF again, or correct it. */
export function PartsModal({ question, list, hint, onClose }: { question: Question; list: PartList | null; hint: { level?: string | null; subject?: string | null }; onClose: () => void }) {
  const [now, setNow] = useState<PaperRead | null>(list && { ...list, problems: [], topics: [] });
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();
  // The paper's worth is fixed once students have it: the list has to match it.
  const fits = !!now?.parts.length && now.parts.every((p) => p.marks > 0) && marksOf(now) === question.marks;
  async function read(f: File) {
    setReading(true);
    try {
      setNow(await readPaperFile(f, hint));
    } catch {
      toast("I couldn't read this file.", "error");
    } finally {
      setReading(false);
    }
  }
  async function save() {
    if (!now) return;
    setSaving(true);
    try {
      await saveParts(partKeys(question)[0], now);
      toast("Question list saved for everyone's paper.", "success");
      onClose();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't save. Try again.", "error");
      setSaving(false);
    }
  }
  return (
    <Modal open onClose={onClose} title="Questions in this paper" size="lg" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={!fits || reading} loading={saving} onClick={() => void save()}>Save list</Button></>}>
      <PartsEditor value={now} reading={reading} marks={question.marks} hint={hint} onFile={(f) => void read(f)} onChange={(n) => setNow({ problems: [], topics: now?.topics ?? [], ...n })} />
    </Modal>
  );
}
