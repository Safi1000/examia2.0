"use client";

import { useRef, useState } from "react";
import { useDatabase, useStore } from "@/lib/data/store";
import { useAdminFilter } from "@/lib/admin-filter";
import { useNow } from "@/hooks/useNow";
import { useAuth } from "@/lib/auth-context";
import { staffLog } from "@/lib/staff";
import { uploadAsImages } from "@/lib/cloudinary";
import { classPicks, dueNextLesson, type ClassPick } from "@/lib/homework";
import { formatWhen, fromLocalInput } from "@/lib/time";
import { useToast } from "@/components/toast";
import { PaperImage } from "@/components/PageStack";
import { SchemeField } from "@/components/admin/SchemeField";
import { saveScheme, type Scheme } from "@/lib/homework-scheme";
import { Button, Input, Label, Modal, Textarea, chipClass } from "@/components/ui";

/**
 * The quick way to set homework (the assistant everywhere, Hamza on the tablet):
 * tap the classes, say what to do or attach a PDF, done. Each class gets its own
 * copy, due at its own next lesson unless one deadline is chosen for all.
 */
export function SetHomework({ open, onClose, onFull }: { open: boolean; onClose: () => void; onFull?: (typed: TypedHomework) => void }) {
  return open ? <Sheet onClose={onClose} onFull={onFull} /> : null;
}

/** What was typed here already, handed to the full form so nothing is typed twice. */
export type TypedHomework = { title: string; instructions: string; attachments: string[]; scheme: Scheme | null; /** A deadline picked by hand (Pakistan time), or "". */ dueAt: string; /** The one class picked, if exactly one was. */ only: ClassPick | null };

function Sheet({ onClose, onFull }: { onClose: () => void; onFull?: (typed: TypedHomework) => void }) {
  const db = useDatabase();
  const store = useStore();
  const { session } = useAuth();
  const { toast } = useToast();
  const nowMs = useNow();
  const [keys, setKeys] = useState<string[]>([]);
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [pages, setPages] = useState<string[]>([]);
  const [scheme, setScheme] = useState<Scheme | null>(null);
  const [due, setDue] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState("");
  const file = useRef<HTMLInputElement>(null);

  const classes = classPicks(db, useAdminFilter().cohortId);
  const picked = classes.filter((c) => keys.includes(c.key));
  const dueOf = (p: ClassPick) => (due ? fromLocalInput(due) : dueNextLesson(db, p, nowMs));
  const past = !!due && +new Date(fromLocalInput(due)) <= nowMs;
  const missing = !picked.length ? "Choose a class." : !text.trim() && !pages.length ? "Write what to do, or attach the work." : due === "" ? "Choose a deadline." : past ? "That deadline has passed." : "";

  function close() {
    if (saving) return;
    if ((title.trim() || text.trim() || pages.length || scheme) && !window.confirm("Close without setting this homework? What you typed will be lost.")) return;
    onClose();
  }

  async function add(files: File[]) {
    const ok = files.filter((f) => f.type.startsWith("image/") || f.type === "application/pdf");
    if (!ok.length) return;
    setUploading(true);
    try {
      const urls = (await Promise.all(ok.map((f) => uploadAsImages(f)))).flat();
      setPages((p) => [...p, ...urls]);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Upload failed. Try again.", "error");
    } finally {
      setUploading(false);
    }
  }

  async function save() {
    if (pages.length && !scheme && !window.confirm("There is no mark scheme with this homework. Set it without one?")) return;
    setSaving(true);
    setFailed("");
    const day = new Date(nowMs).toLocaleDateString("en-GB", { timeZone: "Asia/Karachi", day: "numeric", month: "short" });
    const left: string[] = [];
    const noScheme: string[] = [];
    let set = 0;
    // One at a time, so a dropped connection leaves only the classes that still need it.
    for (const p of picked) {
      const subject = (db.subjects.find((s) => s.id === p.subjectId)?.name ?? "").replace(/ Studies$/, "");
      const name = title.trim() || `${subject} homework, ${day}`;
      try {
        const id = await store.saveAssignment(null, { title: name, instructions: text.trim() || undefined, attachments: pages, dueAt: dueOf(p), cohortId: p.cohortId, classId: p.classId, subjectId: p.subjectId });
        staffLog(session, `set homework "${name}" for ${p.label}`);
        set++;
        if (scheme) await saveScheme(id, scheme).catch(() => noScheme.push(p.label));
      } catch {
        left.push(p.key);
      }
    }
    setSaving(false);
    if (left.length) {
      setKeys(left);
      setFailed(`${set ? "The other classes have it. " : ""}Not set for ${classes.filter((c) => left.includes(c.key)).map((c) => c.label).join(" and ")}. Check your internet and try again.`);
      return;
    }
    if (noScheme.length) toast(`Homework set, but the mark scheme didn't upload for ${noScheme.join(" and ")}. Add it with Edit.`, "error");
    else toast(`Homework set for ${picked.map((p) => p.label).join(" and ")}.`, "success");
    onClose();
  }

  return (
    <Modal
      open
      onClose={close}
      title="Set homework"
      size="lg"
      footer={
        <>
          {missing && <span className="mr-auto text-sm text-ink-3">{missing}</span>}
          <Button onClick={() => void save()} disabled={!!missing || uploading} loading={saving}>{failed ? "Try again" : picked.length > 1 ? `Set for ${picked.length} classes` : "Set homework"}</Button>
        </>
      }
    >
      <div className="space-y-6">
        {failed && <p role="alert" className="font-medium text-error">{failed}</p>}
        <div role="group" aria-label="Classes">
          <Label>Classes</Label>
          <div className="flex flex-wrap gap-2">
            {classes.map((c) => {
              const on = keys.includes(c.key);
              return <button key={c.key} type="button" aria-pressed={on} onClick={() => setKeys(on ? keys.filter((k) => k !== c.key) : [...keys, c.key])} className={`${chipClass(on)} min-h-11`}>{c.label}</button>;
            })}
          </div>
          {onFull && (
            <button
              type="button"
              disabled={uploading || saving}
              onClick={() => onFull({ title, instructions: text, attachments: pages, scheme, dueAt: due ?? "", only: picked.length === 1 ? picked[0] : null })}
              className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-ink-2 underline decoration-ink-3/60 underline-offset-4 transition-colors hover:text-ink disabled:opacity-50"
            >
              Choose a whole level, subject or cohort
            </button>
          )}
        </div>
        <Textarea label="What to do" value={text} onChange={(e) => setText(e.target.value)} placeholder="Do questions 1 to 4. Show your working." />
        <div>
          <input ref={file} type="file" accept="image/*,application/pdf" multiple className="sr-only" tabIndex={-1} aria-label="Attach a PDF or photos" onChange={(e) => { const f = Array.from(e.target.files ?? []); e.target.value = ""; void add(f); }} />
          {pages.length > 0 && (
            <ul className="mb-3 grid grid-cols-4 gap-2 sm:grid-cols-6">
              {pages.map((url, i) => (
                <li key={url}>
                  <PaperImage url={url} width={300} alt={`Page ${i + 1}`} className="h-24 w-full rounded-field bg-white object-cover object-top" />
                  <button type="button" onClick={() => setPages(pages.filter((u) => u !== url))} aria-label={`Remove page ${i + 1}`} className="min-h-11 w-full text-sm font-semibold text-ink-3 hover:text-ink">Remove</button>
                </li>
              ))}
            </ul>
          )}
          <Button variant="secondary" loading={uploading} onClick={() => file.current?.click()}>{pages.length ? "Add more pages" : "Attach a PDF or photos"}</Button>
        </div>
        <SchemeField scheme={scheme} onPick={setScheme} disabled={saving} />
        <Input label="Title (optional)" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Left empty, it names itself" />
        <div role="group" aria-label="Deadline">
          <Label>Due</Label>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" aria-pressed={due === null} onClick={() => setDue(null)} className={`${chipClass(due === null)} min-h-11`}>Next class</button>
            <button type="button" aria-pressed={due !== null} onClick={() => setDue(due ?? "")} className={`${chipClass(due !== null)} min-h-11`}>Choose a day</button>
            {due !== null && <input type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Deadline (Pakistan time)" className="h-11 rounded-field border border-field bg-surface px-3 text-base tabular-nums text-ink focus-visible:outline-2 focus-visible:outline-brand" />}
          </div>
          {picked.length > 0 && due !== "" && (
            <ul className="mt-3 space-y-1 text-sm tabular-nums text-ink-2">
              {picked.map((p) => <li key={p.key}><span className="font-semibold text-ink">{p.label}</span>, due {formatWhen(dueOf(p))}</li>)}
            </ul>
          )}
        </div>
      </div>
    </Modal>
  );
}
