"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useParams, useRouter } from "next/navigation";
import type { Question, Test } from "@/types";
import { useDatabase, useStore } from "@/lib/data/store";
import Link from "next/link";
import { isAwaitingMarking, liveStatus, submissionsForTest, testById } from "@/lib/data/selectors";
import { buttonClasses } from "@/components/ui/Button";
import { useToast } from "@/components/toast";
import { PageHeader } from "@/components/admin/PageHeader";
import { markHint } from "@/lib/class-brief";
import { QuestionModal, type QuestionDraft } from "@/components/admin/QuestionModal";
import { ImportBankModal } from "@/components/admin/ImportBankModal";
import { ImportDocModal } from "@/components/admin/ImportDocModal";
import { LateWindowCard } from "@/components/admin/LateWindowCard";
import { CollectUnsentCard } from "@/components/admin/CollectUnsentCard";
import { goesWide, wideLine } from "@/lib/test-audience";
import { AnswerKeyModal } from "@/components/admin/AnswerKeyModal";
import { TestPdfModal } from "@/components/admin/TestPdfModal";
import { ConfirmBulk } from "@/components/admin/BulkBar";
import { Card, CardHeader, CardBody, Button, Input, Select, Badge, Pill, Modal, Icon, EmptyState } from "@/components/ui";
import { formatWhen, fromLocalInput, toLocalInput } from "@/lib/time";
import { useNow } from "@/hooks/useNow";
import { classHistoryIds, paperBuilder, PastPaperPreview } from "@/components/admin/PastPaperSheet";
import { familyOfCode, idsInText, isPastPaper, newSeed, parseId, questionFromBuilt, sourceLabel, withoutSources, type BuiltQuestion } from "@/lib/paper-builder";
import { PaperText } from "@/components/PaperText";
import { useAuth } from "@/lib/auth-context";
import { isTa, staffLog } from "@/lib/staff";
import { staffAllowed } from "@/lib/staff-areas";
import { useSittingNow } from "@/lib/sitting-now";
import { displayName } from "@/lib/display-name";

/** The same words the marking screen uses. */
// The same three names everywhere a question type is shown: the add box, the import screen and the past paper builder.
const TYPE_LABEL: Record<Question["type"], string> = { mcq: "Multiple choice", text: "Typed answer", photo: "Photo answer" };

const NONE_UNSAVED: ReadonlySet<string> = new Set();

/** The Details form's values for a saved test (the same shape Save writes back). */
function formOf(test: Test) {
  return {
    title: test.title,
    subject: test.subject,
    subjectId: test.subjectId ?? "",
    classId: test.classId ?? "",
    durationMinutes: test.durationMinutes,
    uploadMinutes: test.uploadMinutes,
    cohortId: test.cohortId ?? "",
    opensAt: toLocalInput(test.opensAt),
    closesAt: toLocalInput(test.closesAt),
    testCode: test.testCode,
  };
}

function stripDraft(d: QuestionDraft): Omit<Question, "id" | "order"> {
  const { subject: _s, ...rest } = d;
  void _s;
  return rest as Omit<Question, "id" | "order">;
}

export default function TestEditorPage() {
  const params = useParams();
  const id = String(params.id);
  const db = useDatabase();
  const store = useStore();
  const { toast } = useToast();

  const test = testById(db, id);
  const now = useNow();

  // Settings form (local until Save).
  const [form, setForm] = useState(() => (test ? formOf(test) : null));

  // Unsaved settings: the browser asks before the tab is closed or reloaded.
  const savedForm = test ? JSON.stringify(formOf(test)) : "";
  const dirty = !!form && JSON.stringify(form) !== savedForm;

  // The portal opens from the copy saved on this device, then fresh data arrives.
  // Untouched details follow the saved test (so old values are never saved back);
  // typed ones stay, with a note that the test changed elsewhere.
  const [seenSaved, setSeenSaved] = useState(savedForm);
  const [changedElsewhere, setChangedElsewhere] = useState(false);
  if (savedForm !== seenSaved) {
    setSeenSaved(savedForm);
    if (test && (!form || JSON.stringify(form) === seenSaved)) {
      setForm(formOf(test));
      setChangedElsewhere(false);
    } else if (form && JSON.stringify(form) !== savedForm) {
      setChangedElsewhere(true);
    } else {
      setChangedElsewhere(false);
    }
  }

  // Leaving with unsaved details: asked in the portal's own dialog, not the browser's.
  const router = useRouter();
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  const leaving = useRef(false);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    // In-app links (the sidebar, "Tests") do not fire beforeunload, so they
    // are caught here, before Next.js handles the click.
    const onLink = (e: MouseEvent) => {
      if (leaving.current || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!(a instanceof HTMLAnchorElement) || a.target === "_blank" || a.hasAttribute("download")) return;
      if (a.origin !== window.location.origin || a.pathname === window.location.pathname) return;
      e.preventDefault();
      e.stopPropagation();
      setLeaveTo(`${a.pathname}${a.search}${a.hash}`);
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", onLink, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", onLink, true);
    };
  }, [dirty]);

  const [qModalOpen, setQModalOpen] = useState(false);
  const [editingQ, setEditingQ] = useState<Question | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [docOpen, setDocOpen] = useState(false);
  const [keyOpen, setKeyOpen] = useState(false);
  const [pdfOpen, setPdfOpen] = useState(false);
  const [deleteQId, setDeleteQId] = useState<string | null>(null);
  // Publish to every class or no subject: asked once, with the pickers right there.
  const [whoOpen, setWhoOpen] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  // Past paper questions: look at one, or swap it for another on the same topic.
  const [viewing, setViewing] = useState<string | null>(null);
  const [swapping, setSwapping] = useState<string | null>(null);
  // Asked in the portal's own dialog (not the browser's): swapping on a sat test, and publishing after the close time.
  const [swapAsk, setSwapAsk] = useState<Question | null>(null);
  const [lateAsk, setLateAsk] = useState(false);
  // A missing mark saves as it is typed (after a short pause), so Publish is ready the moment the number is in.
  // The box stays while it has focus, so "12" is never cut short at "1".
  const [typingMarks, setTypingMarks] = useState<string | null>(null);
  const marksTimer = useRef<number | undefined>(undefined);
  /** When Publish last went through, so a double click publishes once. */
  const lastPublish = useRef(0);

  const questions = useMemo(() => (test ? [...test.questions].sort((a, b) => a.order - b.order) : []), [test]);

  // Staff: marking links only when marking is switched on for them; file import is Hamza's.
  const { session } = useAuth();
  const staff = isTa(session);
  const mayMark = !staff || staffAllowed(session?.staffAccess).includes("marking");

  // Students halfway through it right now (started, not handed in): changing questions moves things under them.
  const sittingTests = useMemo(() => (test && test.status !== "draft" ? [test] : []), [test]);
  const sitting = useSittingNow(db, sittingTests, sittingTests.length > 0, now);
  const sittingIds = sitting.byTest.get(id) ?? [];
  const sittingNote = (() => {
    if (!sittingIds.length) return null;
    const first = db.students.find((x) => x.id === sittingIds[0]);
    const name = first ? displayName(first.username) : "A student";
    return sittingIds.length === 1
      ? `${name} is sitting this right now.`
      : `${name} and ${sittingIds.length - 1} ${sittingIds.length === 2 ? "other" : "others"} are sitting this right now.`;
  })();
  // Questions whose save failed: marked Not saved with Try again, and Publish waits for them.
  const unsavedIds = useSyncExternalStore(store.subscribeQuestionSaves, store.getUnsavedQuestions, () => NONE_UNSAVED);
  const [retrying, setRetrying] = useState<string | null>(null);
  async function retryQuestion(qid: string) {
    setRetrying(qid);
    const ok = await store.retryQuestion(qid);
    setRetrying(null);
    toast(ok ? "Question saved." : "Still not saved. Check your internet and try again.", ok ? "success" : "error");
  }

  // The arrow just tapped, and how high on the screen it was. Once its question has moved, the page scrolls
  // by the same distance, so the same arrow is still under the finger for the next tap.
  const tapped = useRef<{ arrow: HTMLButtonElement; top: number } | null>(null);
  useLayoutEffect(() => {
    const t = tapped.current;
    if (!t?.arrow.isConnected) return;
    tapped.current = null;
    window.scrollBy({ top: t.arrow.getBoundingClientRect().top - t.top, behavior: "instant" });
    // Moving a row in the page takes the keyboard's place away from its button: put it back.
    if (!t.arrow.disabled) t.arrow.focus({ preventScroll: true });
  }, [questions]);

  if (!test || !form) {
    return (
      <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8">
        <PageHeader title="Test not found" back={{ href: "/admin/tests", label: "Tests" }} />
        <EmptyState icon={<Icon.Doc />} title="This test no longer exists" />
      </div>
    );
  }

  // Details can be saved any time; publishing needs at least one question.
  const canSave = form.title.trim().length > 0;
  // Written past paper questions whose marks the paper didn't make certain: typed once here.
  const noMarks = questions.filter((q) => q.marks <= 0).length;
  const unsaved = questions.filter((q) => unsavedIds.has(q.id)).length;
  // "Untitled test" is never announced to students, and "(copy)" would be seen by them: a real title first.
  const placeholderTitle = /^untitled test$/i.test(form.title.trim()) || /\(copy\)\s*$/i.test(form.title.trim());
  const canPublish = canSave && !placeholderTitle && questions.length > 0 && noMarks === 0 && unsaved === 0;
  // Scripts already handed in: editing a question now changes their marks.
  const sat = submissionsForTest(db, id).filter((x) => x.status !== "in_progress").length;
  // Papers on this test waiting for marks (the Submissions page's rule), oldest first.
  const toMarkHere = submissionsForTest(db, id)
    .filter((x) => isAwaitingMarking(db, x))
    .sort((a, b) => (a.submittedAt ?? "").localeCompare(b.submittedAt ?? ""));
  const totalMarks = questions.reduce((n, q) => n + Math.max(0, q.marks), 0);
  // How the class answered each multiple choice question (handed in papers only): a wrong key shows up here first.
  const choiceCounts = new Map<string, number[]>();
  for (const sub of submissionsForTest(db, id)) {
    if (sub.status === "in_progress") continue;
    for (const a of sub.answers) {
      if (a.type !== "mcq" || a.selectedIndex == null || a.selectedIndex < 0) continue;
      const counts = choiceCounts.get(a.questionId) ?? [];
      counts[a.selectedIndex] = (counts[a.selectedIndex] ?? 0) + 1;
      choiceCounts.set(a.questionId, counts);
    }
  }

  async function swap(q: Question, confirmed = false) {
    if (!test) return;
    const from = idsInText(q.prompt)[0];
    const family = from ? familyOfCode(parseId(from)?.code ?? "") : null;
    if (!from || !family) return;
    // Students who already answered it would be marked against the new question's answer.
    if (sat > 0 && !confirmed) return setSwapAsk(q);
    setSwapping(q.id);
    try {
      const exclude = [...classHistoryIds(db, test.cohortId, test.classId), ...questions.flatMap((x) => idsInText(x.prompt))];
      const { question } = await paperBuilder<{ question: BuiltQuestion | null }>({
        action: "swap",
        syllabus: family.syllabus,
        codes: family.codes,
        id: from,
        exclude,
        seed: newSeed(),
      });
      if (!question) {
        toast("Every other question on this topic has been set for this class already.");
        return;
      }
      // Students can see a published test: a written question whose marks the paper doesn't show would reach them as 0 marks.
      if (test.status !== "draft" && question.kind === "written" && !(question.marks && question.marks > 0)) {
        toast("The paper doesn't show that question's marks clearly, so it wasn't swapped in. Press Swap again for another.", "info");
        return;
      }
      const before = { ...q };
      const { id: _qid, order: _o, ...was } = before;
      void _qid; void _o;
      store.updateQuestion(id, q.id, questionFromBuilt(question));
      if (viewing === q.id) setViewing(null);
      toast(`Swapped for ${question.label}.`, "success", { label: "Undo", onClick: () => store.updateQuestion(id, q.id, was as Omit<Question, "id" | "order">) });
    } catch (e) {
      toast(e instanceof Error ? e.message : "That didn't work. Try again.", "error");
    } finally {
      setSwapping(null);
    }
  }

  function setQuestionMarks(q: Question, marks: number) {
    const { id: _qid, order: _o, ...rest } = q;
    void _qid; void _o;
    store.updateQuestion(id, q.id, { ...rest, marks: Math.max(0, Math.min(100, Math.floor(marks) || 0)) } as Omit<Question, "id" | "order">);
  }

  /** Saves the details; false (with the reason shown) if they can't be saved. */
  function saveSettings(quiet = false, override?: { opensAt: string; closesAt: string }, publishing = false): boolean {
    if (!form || !canSave) return false;
    // An emptied box is "not set", never a silent 1 minute.
    if (!(form.durationMinutes >= 1)) {
      toast("Type the writing time.", "error");
      return false;
    }
    const opens = override?.opensAt ?? form.opensAt;
    const closes = override?.closesAt ?? form.closesAt;
    if (!opens || !closes) {
      toast("Set both an opening and a closing time.", "error");
      return false;
    }
    if (fromLocalInput(closes) <= fromLocalInput(opens)) {
      toast("The closing time must be after the opening time.", "error");
      return false;
    }
    // Whole minutes only (the database stores whole numbers), and the form is
    // set to exactly what was saved, so it does not stay "unsaved" after a
    // trailing space or an emptied minutes box.
    const saved = {
      title: form.title.trim(),
      subject: form.subject || "General",
      subjectId: form.subjectId,
      classId: form.classId,
      durationMinutes: Math.max(1, Math.round(form.durationMinutes) || 1),
      uploadMinutes: Math.max(0, Math.round(form.uploadMinutes) || 0),
      cohortId: form.cohortId,
      opensAt: opens,
      closesAt: closes,
      testCode: form.testCode.trim(),
    };
    // Only what actually changed is sent: an unchanged title or time must not
    // reach students as a "Test updated" notice.
    const was = test ? formOf(test) : null;
    const full = {
      ...saved,
      subjectId: saved.subjectId || null,
      classId: saved.classId || null,
      cohortId: saved.cohortId || null,
      opensAt: fromLocalInput(opens),
      closesAt: fromLocalInput(closes),
    };
    const patch = Object.fromEntries(
      (Object.keys(saved) as (keyof typeof saved)[]).filter((k) => !was || saved[k] !== was[k]).map((k) => [k, full[k]]),
    ) as Partial<typeof full>;
    if (publishing || Object.keys(patch).length) {
      store.updateTest(id, {
        ...patch,
        // Publishing goes in the same write as the details. Two writes finishing
        // close together is what announced a new test twice.
        ...(publishing ? { status: "active" as const } : {}),
      });
    }
    if (staff && (patch.closesAt || patch.opensAt) && !publishing && test?.status !== "draft") staffLog(session, `changed the times of the test "${saved.title}"`);
    setForm(saved);
    if (!quiet) toast("Test saved.", "success");
    return true;
  }

  /** Publish, never into a window that has already closed. */
  function publish(now: number, checkedWho = false, lateOk = false) {
    if (!form) return;
    // A double click (or Enter pressed twice) publishes once.
    if (now - lastPublish.current < 3000) return;
    // Every class or no subject: a test left on the defaults would reach every
    // student in every level and subject. Ask first.
    if (!checkedWho && goesWide({ cohortId: form.cohortId || null, classId: form.classId || null, subjectId: form.subjectId || null })) {
      setWhoOpen(true);
      return;
    }
    let override: { opensAt: string; closesAt: string } | undefined;
    if (form.closesAt && new Date(fromLocalInput(form.closesAt)).getTime() <= now) {
      if (!lateOk) return setLateAsk(true);
      override = { opensAt: toLocalInput(new Date(now).toISOString()), closesAt: toLocalInput(new Date(now + 7 * 86_400_000).toISOString()) };
      set("opensAt", override.opensAt);
      set("closesAt", override.closesAt);
    }
    if (!saveSettings(true, override, true)) return;
    lastPublish.current = now;
    staffLog(session, `published the test "${form.title.trim()}"`);
    const opensMs = new Date(fromLocalInput(override?.opensAt ?? form.opensAt)).getTime();
    toast(
      opensMs > now
        ? `Published. Students see it from ${formatWhen(new Date(opensMs).toISOString())}.`
        : "Published. Students can see it now.",
      "success",
    );
  }

  function move(index: number, dir: -1 | 1, arrow: HTMLButtonElement) {
    const next = [...questions];
    const target = index + dir;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    tapped.current = { arrow, top: arrow.getBoundingClientRect().top };
    store.reorderQuestions(id, next.map((q) => q.id));
  }

  function onDrop(targetIndex: number) {
    if (dragIndex === null || dragIndex === targetIndex) return;
    const next = [...questions];
    const [moved] = next.splice(dragIndex, 1);
    next.splice(targetIndex, 0, moved);
    store.reorderQuestions(id, next.map((q) => q.id));
    setDragIndex(null);
  }

  const set = <K extends keyof NonNullable<typeof form>>(k: K, v: NonNullable<typeof form>[K]) =>
    setForm((f) => (f ? { ...f, [k]: v } : f));

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8">
      <PageHeader
        title="Edit test"
        subtitle={test.title}
        back={{ href: "/admin/tests", label: "Tests" }}
        actions={
          <>
            {/* Quiet way to this test's papers: the first one to mark, or the Submissions list. */}
            {!mayMark ? null : toMarkHere.length > 0 ? (
              <Link href={`/admin/grading/${toMarkHere[0].id}`} className={buttonClasses({ variant: "ghost" })}>
                Mark papers ({toMarkHere.length})
              </Link>
            ) : sat > 0 ? (
              <Link href="/admin/submissions" className={buttonClasses({ variant: "ghost" })}>
                Papers ({sat})
              </Link>
            ) : null}
            <Pill>{test.testCode}</Pill>
            {questions.length > 0 && (
              <Button variant="secondary" onClick={() => setPdfOpen(true)}>
                <Icon.Download className="h-4 w-4" /> Download PDF
              </Button>
            )}
            {test.status !== "draft" && (
              // Give a late student one more day, or reopen a closed test for a day.
              <Button
                variant="secondary"
                onClick={() => {
                  const was = new Date(test.closesAt).getTime();
                  const closed = test.status === "closed" || was <= Date.now();
                  const closesAt = new Date(Math.max(Date.now(), was) + 86_400_000).toISOString();
                  store.updateTest(id, { closesAt, status: "active" });
                  set("closesAt", toLocalInput(closesAt));
                  const when = formatWhen(closesAt);
                  toast(closed ? `Reopened until ${when}.` : `Now closes ${when}.`, "success", {
                    label: "Undo",
                    onClick: () => {
                      store.updateTest(id, { closesAt: test.closesAt, status: test.status });
                      set("closesAt", toLocalInput(test.closesAt));
                    },
                  });
                }}
              >
                {liveStatus(test, now) === "closed" ? "Reopen for 1 day" : "Extend 1 day"}
              </Button>
            )}
            <Button variant={test.status === "draft" ? "secondary" : "primary"} onClick={() => saveSettings()} disabled={!canSave}>Save</Button>
            {test.status === "draft" && (
              <Button
                disabled={!canPublish}
                onClick={() => publish(Date.now())}
              >
                Publish
              </Button>
            )}
          </>
        }
      />
      {test.status === "draft" && (
        <p className="mb-4 rounded-tile bg-surface-2 px-4 py-3 text-sm text-ink-2">
          <span className="font-semibold text-ink">Draft.</span> Students can&apos;t see this test yet. Check the questions, then press Publish.
        </p>
      )}
      {test.status !== "draft" && (!canSave || unsaved > 0 || noMarks > 0) && (
        // Already live: no "then publish", just what students are missing.
        <p className="mb-4 rounded-tile border border-warning/30 bg-warning-soft px-4 py-3 text-sm text-warning">
          {!canSave
            ? "Give the test a title to save it."
            : unsaved > 0
              ? `${unsaved === 1 ? "1 question is" : `${unsaved} questions are`} not saved yet. Press Try again on ${unsaved === 1 ? "it" : "each"} below. Students can see this test.`
              : `Type the marks for ${noMarks === 1 ? "1 written question" : `${noMarks} written questions`} below. Students can see this test.`}
        </p>
      )}
      {!canPublish && test.status === "draft" && (
        <p className="mb-4 rounded-tile border border-warning/30 bg-warning-soft px-4 py-3 text-sm text-warning">
          {!canSave
            ? "Give the test a title to save it."
            : placeholderTitle
              ? "Give the test a real title before publishing. Students see it."
              : questions.length === 0
              ? "Add at least one question before publishing."
              : unsaved > 0
                ? `${unsaved === 1 ? "1 question is" : `${unsaved} questions are`} not saved yet. Press Try again on ${unsaved === 1 ? "it" : "each"} below, then publish.`
                : `Type the marks for ${noMarks === 1 ? "1 written question" : `${noMarks} written questions`} below, then publish. The paper didn't show them clearly.`}
        </p>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
        {/* Settings */}
        <div className="space-y-5 lg:col-span-2">
        <Card>
          <CardHeader><h2 className="text-base font-semibold text-ink">Details</h2></CardHeader>
          <CardBody className="space-y-4">
            {changedElsewhere && dirty && (
              <p role="status" className="rounded-tile bg-surface-2 px-3 py-2 text-sm text-ink-2">
                This test changed elsewhere. Save to keep what you typed, or{" "}
                <button type="button" onClick={() => test && setForm(formOf(test))} className="min-h-11 font-semibold text-ink underline underline-offset-4">
                  use the saved details
                </button>
                .
              </p>
            )}
            <Input label="Title" value={form.title} onChange={(e) => set("title", e.target.value)} required />
            <div className="grid grid-cols-2 gap-3">
              <Input label="Writing time (min)" type="number" min={1} value={form.durationMinutes} onChange={(e) => set("durationMinutes", Number(e.target.value))} />
              {/* When the writing time ends the paper is hidden and only the
                  upload box is left, for this many more minutes. 0 = off. */}
              <Input
                label="Upload time (min)"
                type="number"
                min={0}
                value={form.uploadMinutes}
                onChange={(e) => set("uploadMinutes", Number(e.target.value))}
                hint={
                  !test.questions.some((q) => q.type === "photo")
                    ? "Only used when the test has a photo question."
                    : form.uploadMinutes > 10
                      ? "That's long: students may keep writing. 3 to 5 minutes is usually enough."
                      : form.uploadMinutes === 0
                        ? "No upload window: photos must be in before the writing time ends. 3 to 5 minutes is usual."
                        : "Paper hides, then this many minutes to photograph and upload. 3 to 5 is usual."
                }
              />
            </div>
            <Input label="Test code" value={form.testCode} onChange={(e) => set("testCode", e.target.value)} />
            <Select
              label="Cohort"
              // One cohort switched on: the test is for that cohort either way, so the picker is not shown.
              wrapperClassName={db.cohorts.filter((c) => c.active).length === 1 && (!form.cohortId || db.cohorts.find((c) => c.active)?.id === form.cohortId) ? "hidden" : undefined}
              value={form.cohortId}
              onChange={(e) => {
                set("cohortId", e.target.value);
                set("classId", "");
                set("subjectId", "");
                set("subject", "General");
              }}
            >
              <option value="">Open to all cohorts</option>
              {db.cohorts.filter((c) => c.active || c.id === form.cohortId).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
            {(() => {
              const cohort = db.cohorts.find((c) => c.id === form.cohortId);
              // A cohort that names no classes or subjects offers all of them (as the
              // past paper builder reads it). The test's own picks always stay listed.
              // With no cohort picked (one batch, picker hidden) every class is offered, so a test can still go to one level.
              const classes = cohort ? db.classes.filter((cl) => !cohort.classIds.length || cohort.classIds.includes(cl.id) || cl.id === form.classId) : db.classes;
              const subjects = cohort?.subjectIds.length ? db.subjects.filter((s) => cohort.subjectIds.includes(s.id) || s.id === form.subjectId) : db.subjects;
              return (
                <>
                  {classes.length > 0 && (
                    <Select
                      label="Level"
                      value={form.classId}
                      onChange={(e) => set("classId", e.target.value)}
                    >
                      <option value="">All levels</option>
                      {classes.map((cl) => <option key={cl.id} value={cl.id}>{cl.name}</option>)}
                    </Select>
                  )}
                  <Select
                    label="Subject"
                    value={form.subjectId}
                    onChange={(e) => {
                      const subj = db.subjects.find((s) => s.id === e.target.value);
                      set("subjectId", e.target.value);
                      set("subject", subj?.name ?? "General");
                    }}
                  >
                    <option value="">No subject</option>
                    {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </Select>
                </>
              );
            })()}
            {/* Stacked while the column is narrow (tablet), so the time is not cut off. */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              <div>
                <label htmlFor="test-opens" className="mb-1.5 block text-sm font-semibold text-ink-2">Opens</label>
                <input id="test-opens" type="datetime-local" value={form.opensAt} onChange={(e) => set("opensAt", e.target.value)} className="h-12 w-full min-w-0 rounded-field border border-field bg-surface px-3.5 text-base tabular-nums text-ink transition-colors hover:border-ink-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand" />
              </div>
              <div>
                <label htmlFor="test-closes" className="mb-1.5 block text-sm font-semibold text-ink-2">Closes</label>
                <input id="test-closes" type="datetime-local" value={form.closesAt} onChange={(e) => set("closesAt", e.target.value)} className="h-12 w-full min-w-0 rounded-field border border-field bg-surface px-3.5 text-base tabular-nums text-ink transition-colors hover:border-ink-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand" />
              </div>
            </div>
            <p className="text-sm text-ink-3">
              {test.status === "draft"
                ? "Pakistan time. Goes live when you press Publish; closes on its own at the close time."
                : "Pakistan time. Students see it from the open time; it closes on its own at the close time."}
            </p>
          </CardBody>
        </Card>
        {test.status !== "draft" && <LateWindowCard test={test} />}
        {test.status !== "draft" && <CollectUnsentCard test={test} />}
        </div>

        {/* Questions */}
        <Card className="min-w-0 lg:col-span-3">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-ink">
                Questions <span className="tabular-nums text-ink-3">({questions.length})</span>
                {totalMarks > 0 && <span className="ml-2 text-sm font-normal tabular-nums text-ink-3">{totalMarks} mark{totalMarks === 1 ? "" : "s"}</span>}
              </h2>
              <div className="flex flex-wrap gap-2">
                {questions.some((q) => q.type === "mcq") && (
                  <Button variant="secondary" size="sm" onClick={() => setKeyOpen(true)}>
                    <Icon.Check className="h-4 w-4" /> Answer key
                  </Button>
                )}
                <Button variant="secondary" size="sm" onClick={() => setImportOpen(true)}>
                  <Icon.Bank className="h-4 w-4" /> From bank
                </Button>
                {/* Reading a file is Hamza's (the server refuses it for staff), so staff don't see a button that can't work. */}
                {!staff && (
                  <Button variant="secondary" size="sm" onClick={() => setDocOpen(true)}>
                    <Icon.Doc className="h-4 w-4" /> Paste or upload
                  </Button>
                )}
                <Button size="sm" variant={questions.length ? "secondary" : "primary"} onClick={() => { setEditingQ(null); setQModalOpen(true); }}>
                  <Icon.Plus className="h-4 w-4" /> Add
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardBody>
            {sittingNote && questions.length > 0 && (
              <p className="mb-4 rounded-tile border border-warning/30 bg-warning-soft px-4 py-3 text-sm font-semibold text-warning">
                {sittingNote} Moving, changing or deleting a question now changes the paper in front of them.
              </p>
            )}
            {sat > 0 && questions.length > 0 && (
              <p className="mb-4 text-sm text-ink-2">
                {sat === 1 ? "1 student has" : `${sat} students have`} already handed this in. Changing or deleting a question changes their marks.
              </p>
            )}
            {questions.length === 0 ? (
              <EmptyState icon={<Icon.Doc />} title="No questions yet" message="Add a question or import from the bank." />
            ) : (
              <ul className="-mx-5 -my-4 divide-y divide-hairline [overflow-anchor:none]">
                {questions.map((q, i) => (
                  <li
                    key={q.id}
                    draggable
                    onDragStart={() => setDragIndex(i)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => onDrop(i)}
                    className="px-5 py-3 transition-colors duration-150 hover:bg-white/[0.018]"
                  >
                    {/* One line of labels and tools, then the question at full width (roomy on a phone). */}
                    <div className="flex items-start gap-2">
                      <span className="mt-2.5 hidden cursor-grab text-ink-3 sm:block" aria-hidden><Icon.Grip className="h-4 w-4" /></span>
                      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 pt-2">
                        <span className="text-sm font-semibold tabular-nums text-ink-3">Q{i + 1}</span>
                        <Badge tone="neutral">{TYPE_LABEL[q.type]}</Badge>
                        {q.topic.trim() && <Badge tone="neutral" className="max-w-full truncate">{q.topic}</Badge>}
                        <Pill>{q.marks} {q.marks === 1 ? "mark" : "marks"}</Pill>
                        {unsavedIds.has(q.id) && (
                          <>
                            <Badge tone="error">Not saved</Badge>
                            <Button size="sm" variant="secondary" loading={retrying === q.id} onClick={() => void retryQuestion(q.id)}>Try again</Button>
                          </>
                        )}
                      </div>
                      <div className="-mr-1 flex shrink-0 items-center">
                        <button onClick={(e) => move(i, -1, e.currentTarget)} disabled={i === 0} className="flex h-11 w-10 items-center justify-center rounded-full text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink disabled:opacity-30" aria-label={`Move question ${i + 1} up`}>
                          <Icon.ChevronLeft className="h-4 w-4 rotate-90" />
                        </button>
                        <button onClick={(e) => move(i, 1, e.currentTarget)} disabled={i === questions.length - 1} className="flex h-11 w-10 items-center justify-center rounded-full text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink disabled:opacity-30" aria-label={`Move question ${i + 1} down`}>
                          <Icon.ChevronRight className="h-4 w-4 rotate-90" />
                        </button>
                        <button onClick={() => { setEditingQ(q); setQModalOpen(true); }} className="flex h-11 w-10 items-center justify-center rounded-full text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink" aria-label={`Edit question ${i + 1}`}>
                          <Icon.Edit className="h-4 w-4" />
                        </button>
                        <button onClick={() => setDeleteQId(q.id)} className="flex h-11 w-10 items-center justify-center rounded-full text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink" aria-label={`Delete question ${i + 1}`}>
                          <Icon.Trash className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                    <div className="min-w-0 sm:pl-6">
                      {isPastPaper(q) ? (
                        // Past paper: the wording students see (if typed), and the source in small text for Hamza only.
                        <>
                          {withoutSources(q.prompt) && <PaperText text={withoutSources(q.prompt)} className="mt-1.5 line-clamp-3 text-base text-ink" />}
                          <p className="mt-1 text-sm text-ink-3">
                            {q.type === "mcq" ? (q.options.every((o) => /^[A-D]$/.test(o.trim())) ? "Picture with A to D" : "Typed") : "Pages, photo answer"} · {idsInText(q.prompt).map(sourceLabel).join(", ")}
                          </p>
                        </>
                      ) : q.prompt.trim() ? (
                        <p className="mt-1.5 text-base text-ink">{q.prompt}</p>
                      ) : (
                        <p className="mt-1.5 text-base italic text-ink-3">Answer the attached paper</p>
                      )}
                      {q.type === "mcq" && (() => {
                        const counts = choiceCounts.get(q.id) ?? [];
                        const answered = counts.reduce((n, c) => n + (c ?? 0), 0);
                        if (answered < 5) return null;
                        const top = counts.reduce((best, c, k) => ((c ?? 0) > (counts[best] ?? 0) ? k : best), 0);
                        // Most of the class chose the same other option: the key may be wrong.
                        const check = top !== q.correctIndex && (counts[top] ?? 0) > answered / 2;
                        return (
                          <p className="mt-1 text-sm tabular-nums text-ink-3">
                            {q.options.map((_, k) => `${"ABCDEF"[k]} ${counts[k] ?? 0}`).join(" · ")}
                            {check && <span className="ml-2 font-semibold text-warning">Check this answer: most chose {"ABCDEF"[top]}</span>}
                          </p>
                        );
                      })()}
                      {(q.marks <= 0 || typingMarks === q.id) && (
                        <label className="mt-2 flex items-center gap-2 text-sm text-ink-2">
                          Marks
                          <input
                            type="number"
                            min={1}
                            inputMode="numeric"
                            placeholder="?"
                            onFocus={() => setTypingMarks(q.id)}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              window.clearTimeout(marksTimer.current);
                              if (v > 0) marksTimer.current = window.setTimeout(() => setQuestionMarks(q, v), 500);
                            }}
                            onBlur={(e) => {
                              window.clearTimeout(marksTimer.current);
                              if (Number(e.target.value) > 0) setQuestionMarks(q, Number(e.target.value));
                              setTypingMarks(null);
                            }}
                            onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
                            className="h-11 w-20 rounded-field border border-warning/50 bg-surface px-3 text-center text-base font-semibold tabular-nums text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                            aria-label={`Marks for question ${i + 1}`}
                          />
                          <span className="text-sm text-ink-3">from the paper</span>
                        </label>
                      )}
                      {idsInText(q.prompt).length > 0 && (
                        <div className="-ml-2 mt-1 flex flex-wrap items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setViewing(viewing === q.id ? null : q.id)}
                            aria-expanded={viewing === q.id}
                            className="inline-flex min-h-11 items-center rounded-full px-2 text-sm font-semibold text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
                          >
                            {viewing === q.id ? "Hide question" : "View question"}
                          </button>
                          <button
                            type="button"
                            onClick={() => void swap(q)}
                            disabled={swapping !== null}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-sm font-semibold text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink disabled:opacity-50"
                            title="Replace it with another past paper question on the same topic"
                          >
                            <Icon.Refresh className={`h-4 w-4 ${swapping === q.id ? "animate-spin motion-reduce:animate-none" : ""}`} /> {swapping === q.id ? "Swapping…" : "Swap"}
                          </button>
                        </div>
                      )}
                    </div>
                    {/* The question itself, full width under the row (readable on a phone). */}
                    {/* The question exactly as students will see it. */}
                    {viewing === q.id && (
                      <div className="mt-1 rounded-tile bg-paper/40 p-3 sm:ml-6 sm:p-4">
                        <PastPaperPreview question={q} />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>

      <QuestionModal
        // Remount per open/target so the form seeds from `initial` at mount.
        key={`${qModalOpen}-${editingQ?.id ?? "new"}`}
        open={qModalOpen}
        onClose={() => setQModalOpen(false)}
        hint={markHint(db, test)}
        initial={editingQ ? ({ ...editingQ } as QuestionDraft) : null}
        onSave={(draft) => {
          if (editingQ) store.updateQuestion(id, editingQ.id, stripDraft(draft));
          else store.addQuestion(id, stripDraft(draft));
          if (editingQ?.type === "mcq" && draft.type === "mcq" && draft.correctIndex !== editingQ.correctIndex)
            staffLog(session, `changed the right answer to question ${questions.findIndex((q) => q.id === editingQ.id) + 1} of "${test.title}"`);
          setQModalOpen(false);
          toast(editingQ ? "Question updated." : "Question added.", "success");
        }}
        onAddNext={(draft) => {
          store.addQuestion(id, stripDraft(draft));
          toast("Added. Next question.", "success");
        }}
        position={editingQ ? { index: questions.findIndex((q) => q.id === editingQ.id) + 1, total: questions.length } : undefined}
        onGo={(dir, draft) => {
          if (!editingQ) return;
          const at = questions.findIndex((q) => q.id === editingQ.id);
          const next = questions[at + dir];
          if (!next) return;
          if (draft) {
            store.updateQuestion(id, editingQ.id, stripDraft(draft));
            toast("Saved.", "success");
          }
          setEditingQ(next);
        }}
      />

      <AnswerKeyModal
        open={keyOpen}
        onClose={() => setKeyOpen(false)}
        title={test.title}
        code={test.testCode}
        questions={questions}
        onMarkingSheet={() => {
          setKeyOpen(false);
          setPdfOpen(true);
        }}
      />
      {pdfOpen && <TestPdfModal open onClose={() => setPdfOpen(false)} test={test} className={db.classes.find((c) => c.id === test.classId)?.name ?? null} />}

      <ImportBankModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImport={(ids) => { store.importBankItems(id, ids); toast(`${ids.length} question${ids.length === 1 ? "" : "s"} imported.`, "success"); }}
      />

      {/* Bulk-create from PDF/DOC/DOCX/images. Saves through the same
          store.addQuestion path as manual entry, which stays available. */}
      <ImportDocModal
        open={docOpen}
        onClose={() => setDocOpen(false)}
        onImport={(qs) => {
          qs.forEach((q) => store.addQuestion(id, q));
          toast(`${qs.length} question${qs.length === 1 ? "" : "s"} added.`, "success");
        }}
      />

      <Modal
        open={!!swapAsk}
        onClose={() => setSwapAsk(null)}
        title="Swap anyway?"
        description={`${sat === 1 ? "1 student has" : `${sat} students have`} already handed this test in. Swapping this question changes their marks for it.`}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setSwapAsk(null)}>Keep this question</Button>
            <Button
              onClick={() => {
                const q = swapAsk;
                setSwapAsk(null);
                if (q) void swap(q, true);
              }}
            >
              Swap anyway
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-2">Check their marks for this question after the swap.</p>
      </Modal>

      <Modal
        open={lateAsk}
        onClose={() => setLateAsk(false)}
        title="The closing time has passed"
        description="Students couldn't sit it as it is. It can open from now for 7 days instead."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setLateAsk(false)}>Cancel</Button>
            <Button
              onClick={() => {
                setLateAsk(false);
                publish(Date.now(), true, true);
              }}
            >
              Publish for 7 days
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-2">To choose other times, change the opening and closing times first, then press Publish.</p>
      </Modal>

      <Modal
        open={whoOpen}
        onClose={() => setWhoOpen(false)}
        title="Who is this test for?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setWhoOpen(false)}>Cancel</Button>
            <Button
              onClick={() => {
                setWhoOpen(false);
                publish(Date.now(), true);
              }}
            >
              Publish
            </Button>
          </>
        }
      >
        {(() => {
          const scope = { cohortId: form.cohortId || null, classId: form.classId || null, subjectId: form.subjectId || null };
          const line = wideLine(db, scope);
          const cohort = db.cohorts.find((c) => c.id === form.cohortId);
          const classes = cohort ? db.classes.filter((cl) => !cohort.classIds.length || cohort.classIds.includes(cl.id) || cl.id === form.classId) : db.classes;
          const subjects = cohort?.subjectIds.length ? db.subjects.filter((x) => cohort.subjectIds.includes(x.id) || x.id === form.subjectId) : db.subjects;
          return (
            <div className="space-y-4">
              <p className="text-sm text-ink-2">{line ? `${line} Is that right?` : "This goes to the class and subject picked below."}</p>
              {classes.length > 0 && (
                <Select label="Level" value={form.classId} onChange={(e) => set("classId", e.target.value)}>
                  <option value="">All levels</option>
                  {classes.map((cl) => <option key={cl.id} value={cl.id}>{cl.name}</option>)}
                </Select>
              )}
              <Select
                label="Subject"
                value={form.subjectId}
                onChange={(e) => {
                  const subj = db.subjects.find((x) => x.id === e.target.value);
                  set("subjectId", e.target.value);
                  set("subject", subj?.name ?? "General");
                }}
              >
                <option value="">No subject</option>
                {subjects.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </Select>
            </div>
          );
        })()}
      </Modal>

      <Modal
        open={!!leaveTo}
        onClose={() => setLeaveTo(null)}
        title="Leave without saving?"
        description="You changed this test's details and haven't saved them."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setLeaveTo(null)}>Stay</Button>
            <Button
              variant="danger"
              onClick={() => {
                const to = leaveTo;
                setLeaveTo(null);
                leaving.current = true;
                if (to) router.push(to);
              }}
            >
              Leave without saving
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-2">Press Stay, then Save, to keep them.</p>
      </Modal>

      {/* After hand ins, deleting a question wipes students' answers to it: the tick box makes that a choice, not a slip. */}
      <ConfirmBulk
        open={!!deleteQId}
        onClose={() => setDeleteQId(null)}
        title="Delete this question?"
        description={
          sat > 0
            ? `${sat === 1 ? "1 student has" : `${sat} students have`} handed this test in. Their answers and marks for this question are lost for good, and their totals change.`
            : "It comes off this test only."
        }
        confirmLabel="Delete question"
        danger
        ack={sat > 0 ? `I understand ${sat === 1 ? "this student's answer" : "these students' answers"} to this question will be lost.` : undefined}
        onConfirm={() => {
          if (deleteQId) store.deleteQuestion(id, deleteQId);
          setDeleteQId(null);
        }}
      >
        {sat > 0 && <p>Editing the question instead keeps their answers.</p>}
      </ConfirmBulk>
    </div>
  );
}
