"use client";

import { cld } from "@/lib/cld";
import { useRef, useState } from "react";
import type { QuestionCommon, QuestionType, QuestionVariant } from "@/types";
import { Modal, Button, Input, Textarea, Label, Checkbox } from "@/components/ui";
import { cn } from "@/lib/cn";
import { uploadAsImages } from "@/lib/cloudinary";
import { useToast } from "@/components/toast";
import { idsInText, sourceLabel, withoutSources } from "@/lib/paper-builder";
import { PartsEditor } from "@/components/admin/PartsEditor";
import { fileKey, type Part } from "@/lib/mark-data";
import { readPaperFile, saveParts, useMarks } from "@/lib/mark-store";
import { marksOf, type PaperChoice } from "@/lib/paper-parts";

/**
 * Question payload minus the test-only `order` / `id`; `subject` for bank items.
 * Written as a distributed intersection so the discriminated union on `type`
 * survives (a plain Omit<Question,…> would collapse it).
 */
export type QuestionDraft = Omit<QuestionCommon, "id"> & { subject?: string } & QuestionVariant;

const TYPE_LABEL: Record<QuestionType, string> = { mcq: "Multiple choice", text: "Typed answer", photo: "Photo answer" };
const LETTERS = "ABCDEF";
/** The most options a question can hold (the import screen allows up to six too). */
const MAX_OPTIONS = 6;

/** A past paper question's source line ("Q3 · 0452/12 May/June 2024"), kept out of the edit box and put back on save. */
const sourcesOf = (prompt: string | undefined) => idsInText(prompt).map(sourceLabel).join(" · ");
/** Compares two prompts by what was written and which sources they name, not by where the source line sits. */
const samePrompt = (p: unknown) => {
  const t = String(p ?? "");
  return `${withoutSources(t)}|${idsInText(t).join(",")}`;
};

export function QuestionModal({
  open,
  onClose,
  onSave,
  initial,
  withSubject,
  onAddNext,
  position,
  onGo,
  hint,
}: {
  open: boolean;
  onClose: () => void;
  onSave: (draft: QuestionDraft) => void;
  initial?: QuestionDraft | null;
  withSubject?: boolean;
  /** Adding: save this one and stay open for the next (type, topic and marks kept). */
  onAddNext?: (draft: QuestionDraft) => void;
  /** The test's level and subject, to name the topics of an attached paper. */
  hint?: { level?: string | null; subject?: string | null };
  /** Editing: where this question sits in the test (1-based), for Previous / Next. */
  position?: { index: number; total: number };
  /** Editing: go to the previous (-1) or next (1) question. `draft` is set when this one changed and must be saved first. */
  onGo?: (dir: -1 | 1, draft: QuestionDraft | null) => void;
}) {
  // State is seeded from `initial` at mount rather than synced in an effect.
  // Callers pass a `key` that changes per open/target, so opening the modal (or
  // switching which question is being edited) remounts it with fresh values.
  const [type, setType] = useState<QuestionType>(initial?.type ?? "mcq");
  // A past paper question's source line is shown as a label, never in the box, so tidying the box can't break the mark scheme link, Swap or the "never set twice" check.
  const [source] = useState(() => sourcesOf(initial?.prompt));
  const [prompt, setPrompt] = useState(() => (source ? withoutSources(initial?.prompt ?? "") : (initial?.prompt ?? "")));
  const [topic, setTopic] = useState(initial?.topic ?? "");
  const [subject, setSubject] = useState(initial?.subject ?? "");
  // A new multiple choice question is usually worth 1 mark; written work 2.
  const [marks, setMarks] = useState(initial?.marks ?? 1);
  // Every option the question has (imported ones can have five or six), padded to four boxes.
  // Cutting to four used to drop the fifth option, and with it the right answer.
  const [options, setOptions] = useState<string[]>(
    initial?.type === "mcq" ? [...initial.options, ...Array<string>(Math.max(0, 4 - initial.options.length)).fill("")] : ["", "", "", ""],
  );
  // A new question has no right answer until one is chosen: -1, never a silent "A".
  const [correctIndex, setCorrectIndex] = useState(
    initial?.type === "mcq" ? initial.correctIndex : -1,
  );
  const [maxLength, setMaxLength] = useState(
    initial?.type === "text" ? initial.maxLength ?? 400 : 400,
  );
  const [showCounter, setShowCounter] = useState(
    initial?.type === "text" ? initial.showCounter ?? true : true,
  );
  // A PDF attached here is stored as one image URL per page, so students and
  // graders read it inline instead of downloading a file.
  const [attachments, setAttachments] = useState<string[]>(initial?.attachments ?? []);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const [errors, setErrors] = useState<Record<string, string>>({});

  // The questions inside an attached PDF, with their marks and topics: read by
  // itself, so the paper can be marked question by question (lib/mark-data.ts).
  const [paper, setPaper] = useState<{ parts: Part[]; choices: PaperChoice[]; problems: string[]; topics: string[]; changed: boolean } | null>(null);
  const [reading, setReading] = useState(false);
  const savedKeys = (initial?.attachments ?? []).map(fileKey).filter((k): k is string => !!k).filter((k, i, all) => all.indexOf(k) === i);
  const { parts: savedLists } = useMarks(savedKeys, []);
  const savedList = savedKeys.map((k) => savedLists[k]).find((l) => l?.parts.length) ?? null;
  const shownPaper = paper ?? (savedList ? { ...savedList, problems: [], topics: [], changed: false } : null);

  async function readPaper(f: File) {
    setReading(true);
    try {
      const found = await readPaperFile(f, hint ?? {});
      setPaper({ ...found, changed: true });
      const sum = marksOf(found);
      if (sum > 0 && sum <= 100) setMarks(sum);
    } catch {
      setPaper({ parts: [], choices: [], problems: ["I couldn't read this file."], topics: [], changed: false });
    } finally {
      setReading(false);
    }
  }
  /** Saved under the file itself, so the list follows the paper wherever it is used. */
  function savePaper() {
    const key = attachments.map(fileKey).find(Boolean);
    if (!paper?.changed || !paper.parts.length || !key || type !== "photo") return;
    saveParts(key, paper).catch((err) => toast(err instanceof Error ? err.message : "The question list didn't save.", "error"));
  }

  async function addFiles(files: File[]) {
    const accepted = files.filter((f) => f.type.startsWith("image/") || f.type === "application/pdf");
    if (!accepted.length) return;
    setUploading(true);
    // A second file added to a paper already read (an insert, say) leaves its list alone.
    const pdf = accepted.find((f) => f.type === "application/pdf");
    if (pdf && !shownPaper?.parts.length) void readPaper(pdf);
    try {
      const pages = (await Promise.all(accepted.map((f) => uploadAsImages(f)))).flat();
      setAttachments((prev) => [...prev, ...pages]);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Upload failed. Try again.", "error");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function validate(): boolean {
    const e: Record<string, string> = {};
    // A photo question is usually just "answer the attached paper", so the prompt isn't worth
    // typing out. The topic tag is always optional (it only groups results by topic).
    if (type !== "photo" && !prompt.trim() && !source) e.prompt = "A question prompt is required.";
    if (withSubject && !subject.trim()) e.subject = "Choose a subject.";
    // Whole marks only: the portal stores marks as whole numbers, so 2.5 would not save.
    if (!Number.isInteger(marks) || marks < 1 || marks > 100) e.marks = "Marks must be a whole number from 1 to 100.";
    if (type === "mcq") {
      // Empty boxes at the end are fine (a question with two or three options);
      // an empty box between filled ones is a slip.
      const filled = options.map((o) => o.trim()).filter(Boolean).length;
      const lastFilled = options.reduce((n, o, i) => (o.trim() ? i : n), -1);
      if (filled < 2) e.options = "Fill in at least two options.";
      else if (filled !== lastFilled + 1) e.options = "One option is empty. Fill it in, or move the ones below it up.";
      else if (correctIndex < 0 || correctIndex > lastFilled) e.options = "Tap the circle next to the right answer.";
    }
    if (reading) e.upload = "Still reading the paper. Save in a moment.";
    if (uploading) e.upload = "The paper is still uploading. Save once it has finished.";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  function build(): QuestionDraft {
    // No topic given: filed under "General", so results still group neatly.
    const stem = prompt.trim();
    const common = { prompt: source ? (stem ? `${stem}\n\n${source}` : source) : stem, topic: topic.trim() || "General", marks, attachments, ...(withSubject ? { subject: subject.trim() } : {}) };
    let draft: QuestionDraft;
    if (type === "mcq") {
      draft = { ...common, type: "mcq", options: options.map((o) => o.trim()).filter(Boolean), correctIndex } as QuestionDraft;
    } else if (type === "text") {
      draft = { ...common, type: "text", maxLength: Math.max(50, Math.round(maxLength) || 400), showCounter } as QuestionDraft;
    } else {
      draft = { ...common, type: "photo" } as QuestionDraft;
    }
    return draft;
  }
  function handleSave() {
    if (!validate()) return;
    savePaper();
    onSave(build());
  }
  // Save and clear for the next question: same type, topic and marks, cursor back in the question.
  const formRef = useRef<HTMLDivElement>(null);
  function handleNext() {
    if (!onAddNext || !validate()) return;
    savePaper();
    onAddNext(build());
    setPaper(null);
    setPrompt("");
    setOptions(["", "", "", ""]);
    setCorrectIndex(-1);
    setAttachments([]);
    setErrors({});
    requestAnimationFrame(() => formRef.current?.querySelector("textarea")?.focus());
  }
  const adding = !initial && !!onAddNext;

  // Editing: Previous / Next without closing. A changed question is saved first; an unchanged one is left alone.
  const snap = (d: Partial<QuestionDraft> | null | undefined) => {
    const v = (d ?? {}) as Record<string, unknown>;
    // Compared with the same defaults and clean-up the form applies, so an untouched question never reads as changed.
    const text = v.type === "text";
    const options = Array.isArray(v.options) ? (v.options as string[]).map((o) => String(o).trim()).filter(Boolean) : null;
    return JSON.stringify([v.type, samePrompt(v.prompt), String(v.topic ?? "").trim() || "General", v.marks, options, v.correctIndex ?? null, text ? (v.maxLength ?? 400) : null, text ? (v.showCounter ?? true) : null, v.attachments ?? [], withSubject ? String(v.subject ?? "").trim() : null]);
  };
  const canGo = !!initial && !!onGo && !!position;
  function go(dir: -1 | 1) {
    if (!canGo || !position) return;
    const target = position.index + dir;
    if (target < 1 || target > position.total) return;
    const draft = build();
    if (snap(draft) === snap(initial) && !paper?.changed) return onGo!(dir, null);
    if (!validate()) return;
    savePaper();
    onGo!(dir, draft);
  }

  // Closing by a stray tap outside the box (or Esc) must not throw away a change: the right answer,
  // marks, topic and type count too, not only the words.
  const dirty = initial
    ? snap(build()) !== snap(initial) || !!paper?.changed
    : !!prompt.trim() || attachments.length > 0 || options.some((o) => o.trim());
  const [closeAsk, setCloseAsk] = useState(false);
  function requestClose() {
    if (dirty) return setCloseAsk(true);
    onClose();
  }

  // A whole multiple-choice question pasted at once ("Question… A) … B) … C) … D) …"):
  // the options go into their own boxes.
  function onPastePrompt(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    if (type !== "mcq") return;
    const text = e.clipboardData.getData("text");
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const opt = /^\(?([A-Da-d])[).:\]]\s*(.+)$/;
    const first = lines.findIndex((l) => opt.test(l));
    const found = lines.filter((l) => opt.test(l)).map((l) => l.replace(opt, "$2").trim());
    if (first < 1 || found.length < 2) return;
    e.preventDefault();
    setPrompt(lines.slice(0, first).join("\n"));
    setOptions([...found, "", "", ""].slice(0, Math.max(4, found.length)));
    // New options: the old choice of right answer no longer means anything.
    setCorrectIndex(-1);
    toast("Options filled in. Tap the circle next to the right answer.", "success");
  }

  return (
    <Modal
      open={open}
      onClose={requestClose}
      title={initial ? (position ? `Edit question ${position.index} of ${position.total}` : "Edit question") : "Add question"}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={requestClose}>Cancel</Button>
          {canGo && position && (
            <>
              <Button variant="secondary" onClick={() => go(-1)} disabled={uploading || position.index <= 1} title="Alt+Left" aria-label="Previous question">
                &larr; Previous
              </Button>
              <Button variant="secondary" onClick={() => go(1)} disabled={uploading || position.index >= position.total} title="Alt+Right" aria-label="Next question">
                Next &rarr;
              </Button>
            </>
          )}
          {adding && (
            <Button variant="secondary" onClick={handleNext} disabled={uploading} title="Ctrl+Enter">
              Add and next
            </Button>
          )}
          <Button onClick={handleSave} disabled={uploading}>{initial ? "Save changes" : adding ? "Add and close" : "Add question"}</Button>
        </>
      }
    >
      <div
        ref={formRef}
        className="space-y-4"
        onKeyDown={(e) => {
          // Ctrl+Enter (Cmd+Enter on a Mac): add and go to the next question (or save, when editing).
          // Alt+Left / Alt+Right (Option on a Mac): previous / next question while editing.
          if (canGo && e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
            e.preventDefault();
            go(e.key === "ArrowLeft" ? -1 : 1);
            return;
          }
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            if (adding) handleNext();
            else handleSave();
          }
        }}
      >
        <div>
          <Label>Question type</Label>
          <div className="grid grid-cols-3 gap-2">
            {(["mcq", "text", "photo"] as QuestionType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setType(t);
                  // A new question's marks follow its type until they are typed by hand.
                  if (!initial && marks === (type === "mcq" ? 1 : 2)) setMarks(t === "mcq" ? 1 : 2);
                }}
                aria-pressed={type === t}
                className={
                  "min-h-11 rounded-field border px-2 py-2.5 text-sm font-semibold transition-colors duration-150 ease-[var(--ease-out)] " +
                  (type === t ? "border-white/[0.16] bg-white/[0.09] text-ink" : "border-border bg-surface text-ink-3 hover:border-border-strong hover:text-ink")
                }
              >
                {TYPE_LABEL[t]}
              </button>
            ))}
          </div>
        </div>

        {withSubject && (
          <Input label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} error={errors.subject} placeholder="e.g. Accounting" required />
        )}

        <Textarea
          label={type === "photo" ? "Question prompt (optional)" : "Question prompt"}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          error={errors.prompt}
          onPaste={onPastePrompt}
          placeholder={
            type === "photo"
              ? "Leave blank if the attached paper says it all"
              : type === "mcq"
                ? "What are you asking? Tip: paste the question with its A) B) C) D) options and they fill in by themselves"
                : "What are you asking?"
          }
          required={type !== "photo" && !source}
        />
        {source && <p className="-mt-2 text-xs text-ink-3">Source: {source}. Kept with the question for the mark scheme and Swap.</p>}

        <div>
          <Label>Question paper (optional)</Label>
          <input
            ref={fileRef}
            type="file"
            accept="image/*,application/pdf"
            multiple
            className="sr-only"
            onChange={(e) => void addFiles(Array.from(e.target.files ?? []))}
            aria-label="Attach a PDF or image to this question"
          />
          {attachments.length > 0 && (
            <ul className="mb-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
              {attachments.map((url, i) => (
                <li key={url} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={cld(url, 400)} loading="lazy" decoding="async" alt={`Attached page ${i + 1}`} className="h-24 w-full rounded-field border border-hairline bg-surface-2 object-cover" />
                  <button
                    type="button"
                    onClick={() => setAttachments(attachments.filter((_, idx) => idx !== i))}
                    aria-label={`Remove page ${i + 1}`}
                    className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-paper/85 text-ink-2 before:absolute before:-inset-2.5 before:content-[''] hover:bg-error hover:text-paper"
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Button variant="secondary" size="sm" type="button" loading={uploading} onClick={() => fileRef.current?.click()}>
            {attachments.length ? "Add more pages" : "Attach PDF or image"}
          </Button>
          {errors.upload && <p className="mt-1.5 text-sm font-medium text-error">{errors.upload}</p>}
        </div>

        {type === "photo" && attachments.length + Number(uploading) > 0 && (
          <PartsEditor
            reading={reading}
            value={shownPaper}
            marks={marks}
            hint={hint}
            onChange={(next) => {
              setPaper({ problems: [], topics: [], ...shownPaper, ...next, changed: true });
              const sum = marksOf(next);
              if (sum > 0 && sum <= 100) setMarks(sum);
            }}
            onFile={(f) => void readPaper(f)}
          />
        )}

        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Topic tag (optional)"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            error={errors.topic}
            placeholder="e.g. Partnerships"
          />
          <Input label="Marks" type="number" inputMode="numeric" min={1} max={100} step={1} value={marks} onChange={(e) => setMarks(Number(e.target.value))} error={errors.marks} required />
        </div>

        {type === "mcq" && (
          <div>
            <Label>Options: select the correct one</Label>
            <div className="space-y-2" role="radiogroup" aria-label="Correct answer">
              {options.map((opt, i) => (
                <div
                  key={i}
                  className={cn(
                    "flex min-h-[52px] items-center gap-3 rounded-field border px-4 py-2 transition-colors duration-150",
                    correctIndex === i ? "border-white/[0.16] bg-white/[0.09]" : "border-field bg-surface",
                  )}
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={correctIndex === i}
                    aria-label={`Mark option ${LETTERS[i] ?? i + 1} as correct`}
                    onClick={() => setCorrectIndex(i)}
                    className={cn(
                      // The circle stays small; its tap area reaches the edges of the row.
                      "relative flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 transition-colors before:absolute before:-inset-3.5 before:content-['']",
                      correctIndex === i ? "border-brand" : "border-border-strong hover:border-brand/50",
                    )}
                  >
                    {correctIndex === i && <span className="h-2.5 w-2.5 rounded-full bg-brand" />}
                  </button>
                  <input
                    value={opt}
                    onChange={(e) => setOptions((prev) => prev.map((o, j) => (j === i ? e.target.value : o)))}
                    onKeyDown={(e) => {
                      // Enter goes to the next option.
                      if (e.key === "Enter" && !e.ctrlKey && !e.metaKey && !e.nativeEvent.isComposing) {
                        e.preventDefault();
                        (e.currentTarget.closest(".space-y-2")?.querySelectorAll("input")[i + 1] as HTMLInputElement | undefined)?.focus();
                      }
                    }}
                    placeholder={`Option ${LETTERS[i] ?? i + 1}`}
                    className="w-full rounded-sm bg-transparent text-base text-ink outline-none placeholder:text-ink-3 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand"
                    aria-label={`Option ${LETTERS[i] ?? i + 1}`}
                  />
                </div>
              ))}
            </div>
            {options.length < MAX_OPTIONS && (
              <button
                type="button"
                onClick={() => setOptions((prev) => [...prev, ""])}
                className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-ink-2 underline-offset-4 hover:text-ink hover:underline"
              >
                Add option {LETTERS[options.length]}
              </button>
            )}
            <p className="mt-1.5 text-sm text-ink-3">Tap the circle to mark the correct answer.</p>
            {errors.options && <p className="mt-1.5 text-sm font-medium text-error">{errors.options}</p>}
          </div>
        )}

        {type === "text" && (
          <div className="grid grid-cols-2 items-end gap-3">
            <Input label="Max length (characters)" type="number" inputMode="numeric" min={50} step={50} value={maxLength} onChange={(e) => setMaxLength(Number(e.target.value))} />
            <div className="pb-3">
              <Checkbox checked={showCounter} onChange={setShowCounter} label="Show character counter" />
            </div>
          </div>
        )}

        {type === "photo" && (
          <p className="rounded-tile bg-surface-2 px-4 py-3 text-sm text-ink-2">
            Students will upload or photograph their handwritten working. Marked manually during grading.
          </p>
        )}
      </div>
      <Modal
        open={closeAsk}
        onClose={() => setCloseAsk(false)}
        title={initial ? "Close without saving?" : "Close without adding?"}
        description={initial ? "Your changes to this question will be lost." : "What you typed will be lost."}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCloseAsk(false)}>Keep editing</Button>
            <Button
              variant="danger"
              onClick={() => {
                setCloseAsk(false);
                onClose();
              }}
            >
              Close without saving
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-2">Keep editing to go back to it.</p>
      </Modal>
    </Modal>
  );
}
