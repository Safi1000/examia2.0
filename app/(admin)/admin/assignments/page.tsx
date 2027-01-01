"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Assignment } from "@/types";
import { useDatabase, useStore } from "@/lib/data/store";
import { useAdminFilter } from "@/lib/admin-filter";
import { archivedCohortIds, studentById } from "@/lib/data/selectors";
import { isTestAccount } from "@/lib/display-name";
import { studentHomeworkDue } from "@/lib/portal-messages";
import { introNeeded, logMessage } from "@/lib/sent-log";
import { uploadAsImages } from "@/lib/cloudinary";
import { useToast } from "@/components/toast";
import { RowMenu } from "@/components/admin/RowMenu";
import { PageHeader } from "@/components/admin/PageHeader";
import { PageStack, PageViewerModal, PaperImage } from "@/components/PageStack";
import { usePaperUrls } from "@/components/PaperCrop";
import { HomeworkPaper } from "@/components/admin/HomeworkPaper";
import { SchemeField } from "@/components/admin/SchemeField";
import { hasPapers, saveScheme, useSchemes, type Scheme } from "@/lib/homework-scheme";
import { PastPaperSheet, classHistoryIds, paperBuilder, type PastPaperBuild } from "@/components/admin/PastPaperSheet";
import { familyOfCode, newSeed, parseId, withSourcesLine, type BuiltQuestion } from "@/lib/paper-builder";
import { Card, Button, Input, Textarea, Select, Label, Badge, Modal, EmptyState, Icon } from "@/components/ui";
import { formatTimestamp, formatWhen, toLocalInput, fromLocalInput } from "@/lib/time";
import { BulkBar, ConfirmBulk, NameList, OneByOne, RowCheck, SelectAll, plural, waLink, type BulkAction, type Step } from "@/components/admin/BulkBar";
import { useSelection } from "@/lib/use-selection";
import { displayName } from "@/lib/display-name";
import { messageWhen } from "@/lib/reminders";
import { useNow } from "@/hooks/useNow";
import { SOON_MS, isPending, owedFor } from "@/lib/homework";
import { takesLevelSubject } from "@/lib/levels";
import { SetHomework, type TypedHomework } from "@/components/admin/SetHomework";
import { useTablet } from "@/hooks/useTablet";
import { useAuth } from "@/lib/auth-context";
import { staffLog, useIsStaff } from "@/lib/staff";
import { useActivity } from "@/lib/activity-admin";
import { fmtTime } from "@/lib/activity";
import { nextClassStart, pkDate } from "@/lib/timetable";

type Form = {
  title: string;
  instructions: string;
  attachments: string[];
  dueAt: string;
  cohortId: string;
  classId: string;
  subjectId: string;
};

const blank = (cohortId: string): Form => ({
  title: "",
  instructions: "",
  attachments: [],
  // A week out at 11:59 PM (the same evening time past paper homework uses), not the minute the form opened.
  // Picking a level and subject moves it to their next class.
  dueAt: `${toLocalInput(new Date(Date.now() + 7 * 86_400_000).toISOString()).slice(0, 10)}T23:59`,
  cohortId,
  classId: "",
  subjectId: "",
});

/** The deadline as the reminder message words it ("tomorrow at 9:00 PM Pakistan time"), never the device's own clock. */
const dueWords = (iso: string, nowMs: number) => messageWhen(iso, nowMs);

/** The time right now, read when an action runs (not while drawing the page). */
const clock = () => Date.now();

const NO_PAGES: string[] = [];
export default function AdminAssignmentsPage() {
  const db = useDatabase();
  const store = useStore();
  // Staff set, edit and reply to homework; deleting it (and bulk changes) stays Hamza's.
  const staff = useIsStaff();
  const { session } = useAuth();
  const { toast } = useToast();
  const { cohortId } = useAdminFilter();
  const nowMs = useNow();

  const [editing, setEditing] = useState<Assignment | "new" | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  // The form as it was opened, so closing can ask before throwing away typed work.
  const [formStart, setFormStart] = useState("");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState<string | null>(null);
  // Today's "Homework to reply to" opens straight onto that homework's hand-ins.
  const [openId, setOpenId] = useState<string | null>(null);
  const [papersOpen, setPapersOpen] = useState(false);
  // The short form for several classes at once: staff everywhere, Hamza on the tablet.
  const tablet = useTablet() !== null;
  // Staff also see only the homework that still needs something.
  const [setting, setSetting] = useState(false);
  const [finished, setFinished] = useState(false);
  // "Set homework" on a class opens the past paper builder with that level and subject chosen.
  const [papersFor, setPapersFor] = useState<{ classId?: string; subjectId?: string }>({});
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const id = q.get("open");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (id) setOpenId(id);
    if (q.get("set") === "papers" && !staff) {
      setPapersFor({ classId: q.get("class") ?? undefined, subjectId: q.get("subject") ?? undefined });
      setPapersOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // With one cohort switched on there is nothing to choose: it is used, and its picker is hidden.
  const activeCohorts = db.cohorts.filter((c) => c.active);
  const soleCohort = activeCohorts.length === 1 ? activeCohorts[0].id : "";
  // The deadline follows the class and subject (their next class) until Hamza sets one himself.
  const [dueTyped, setDueTyped] = useState(false);
  const dueFor = (classId: string, subjectId: string, fallback: string) => {
    const next = classId && subjectId ? nextClassStart(db, classId, subjectId, nowMs + SOON_MS) : null;
    return next ? toLocalInput(new Date(next).toISOString()) : fallback;
  };
  const [deleteId, setDeleteId] = useState<string | null>(null);
  // The mark scheme picked on the open form, and which homework already has one.
  const [scheme, setScheme] = useState<Scheme | null>(null);
  const schemes = useSchemes();
  // A question sheet opened full screen from the list.
  const [sheetId, setSheetId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  // Hand-ins with feedback typed but not sent, so closing the window can ask first.
  const unsent = useRef(new Set<string>());

  // From past papers: the questions' pictures go on a normal homework, with a
  // line naming their sources. Kept here while the form is open, for Swap and Remove.
  const [ppQs, setPpQs] = useState<BuiltQuestion[] | null>(null);
  const [swapping, setSwapping] = useState<string | null>(null);
  const urlsOf = (qs: BuiltQuestion[]) => [...new Set(qs.flatMap((q) => q.attachments))];

  function fromPapers(b: PastPaperBuild) {
    const topic = b.topicNames.length > 1 ? `${b.topicNames[0]} and ${b.topicNames.length - 1} more` : (b.topicNames[0] ?? "Past papers");
    setPapersOpen(false);
    setScheme(null);
    setEditing("new");
    // The builder already chose the deadline (the class's next lesson, or the one picked there).
    setDueTyped(true);
    setPpQs(b.questions);
    // Built from past papers is already work worth keeping: any close asks.
    setFormStart("");
    setForm({
      title: `${b.subjectName.replace(/ Studies$/, "")}: ${topic}`,
      instructions: withSourcesLine("", b.questions.map((q) => q.id)),
      attachments: urlsOf(b.questions),
      dueAt: toLocalInput(b.closesAt),
      cohortId: b.cohortId,
      classId: b.classId ?? "",
      subjectId: b.subjectId ?? "",
    });
  }

  /** Puts a new list of past paper questions on the open form (pictures and the sources line). */
  function setPapers(next: BuiltQuestion[]) {
    if (!form || !ppQs) return;
    const old = new Set(urlsOf(ppQs));
    setForm({
      ...form,
      attachments: [...form.attachments.filter((u) => !old.has(u)), ...urlsOf(next)],
      instructions: withSourcesLine(form.instructions, next.map((q) => q.id)),
    });
    setPpQs(next);
  }

  async function swapPaper(q: BuiltQuestion) {
    if (!form || !ppQs) return;
    const family = familyOfCode(parseId(q.id)?.code ?? "");
    if (!family) return;
    setSwapping(q.id);
    try {
      const { question } = await paperBuilder<{ question: BuiltQuestion | null }>({
        action: "swap",
        syllabus: family.syllabus,
        codes: family.codes,
        id: q.id,
        exclude: [...classHistoryIds(db, form.cohortId || null, form.classId || null), ...ppQs.map((x) => x.id)],
        seed: newSeed(),
      });
      if (!question) toast("Every other question on this topic has been set for this class already.");
      else setPapers(ppQs.map((x) => (x.id === q.id ? { ...question, topic: q.topic } : x)));
    } catch (e) {
      toast(e instanceof Error ? e.message : "That didn't work. Try again.", "error");
    } finally {
      setSwapping(null);
    }
  }

  // Hand-ins on a homework that have no reply from Hamza yet.
  const owed = (id: string) => db.assignmentSubmissions.filter((s) => s.assignmentId === id && !s.feedback).length;
  const assignments = useMemo(
    () =>
      db.assignments
        .filter((a) => (cohortId ? a.cohortId === cohortId || a.cohortId === null : true))
        // Homework with hand-ins still waiting for a reply comes first, then by due date.
        .sort((a, b) => Number(owed(b.id) > 0) - Number(owed(a.id) > 0) || +new Date(b.dueAt) - +new Date(a.dueAt)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db.assignments, db.assignmentSubmissions, cohortId],
  );

  // Bulk work on ticked homework (only ever what the cohort filter shows).
  const ids = useMemo(() => assignments.map((a) => a.id), [assignments]);
  const sel = useSelection(ids);
  const chosen = useMemo(() => assignments.filter((a) => sel.isSelected(a.id)), [assignments, sel]);
  const [ask, setAsk] = useState<null | "extend" | "due" | "delete">(null);
  const [bulkDue, setBulkDue] = useState("");
  const [steps, setSteps] = useState<Step[] | null>(null);
  const openHw = chosen.filter((a) => +new Date(a.dueAt) > nowMs);
  const handInsLost = chosen.reduce((n, a) => n + db.assignmentSubmissions.filter((s) => s.assignmentId === a.id).length, 0);
  const bulkDueIso = bulkDue ? fromLocalInput(bulkDue) : null;
  const bulkDueProblem = bulkDueIso && +new Date(bulkDueIso) <= nowMs ? "That time has passed." : null;

  const payloadOf = (a: Assignment) => ({ title: a.title, instructions: a.instructions, attachments: a.attachments, dueAt: a.dueAt, cohortId: a.cohortId, classId: a.classId, subjectId: a.subjectId });
  const undoDue = (before: Assignment[]) => ({
    label: "Undo",
    onClick: () => {
      before.forEach((a) => store.updateAssignment(a.id, payloadOf(a)));
      toast(`Deadline put back on ${plural(before.length, "piece of homework", "pieces of homework")}.`, "success");
    },
  });

  function runExtend() {
    const at = clock();
    const before = chosen.map((a) => ({ ...a }));
    chosen.forEach((a) => store.updateAssignment(a.id, { ...payloadOf(a), dueAt: new Date(Math.max(at, +new Date(a.dueAt)) + 86_400_000).toISOString() }));
    setAsk(null);
    sel.clear();
    toast(`${plural(before.length, "piece of homework", "pieces of homework")} given one more day.`, "success", undoDue(before));
  }

  function runDue() {
    if (!bulkDueIso || bulkDueProblem) return;
    const before = chosen.map((a) => ({ ...a }));
    chosen.forEach((a) => store.updateAssignment(a.id, { ...payloadOf(a), dueAt: bulkDueIso }));
    setAsk(null);
    sel.clear();
    setBulkDue("");
    toast(`${plural(before.length, "piece of homework", "pieces of homework")} now due ${formatWhen(bulkDueIso)}.`, "success", undoDue(before));
  }

  function runDelete() {
    const n = chosen.length;
    chosen.forEach((a) => store.deleteAssignment(a.id));
    setAsk(null);
    sel.clear();
    toast(`${plural(n, "piece of homework", "pieces of homework")} deleted.`, "success");
  }

  // Before the deadline only, as on each homework: no nudging towards late work.
  function startReminders() {
    if (!openHw.length) return toast("These have all closed. Reminders are only for homework still open.", "info");
    const list: Step[] = openHw.flatMap((a) =>
      owedFor(db, a).map((s) => {
        const message = studentHomeworkDue({ id: s.id, username: s.username, intro: introNeeded(db, s.id, "student"), title: a.title, due: dueWords(a.dueAt, clock()) });
        const href = waLink(s.phone, message);
        return { log: { studentId: s.id, audience: "student" as const, what: "homework_due" }, id: `${a.id}|${s.id}`, name: displayName(s.username), detail: `${a.title}${s.phone ? ` · ${s.phone}` : ""}`, message, href, missing: href ? undefined : "no student number saved" };
      }),
    );
    if (!list.length) return toast("Everyone has handed these in.", "success");
    setSteps(list);
  }

  const bulkActions: BulkAction[] = [
    ...(openHw.length ? [{ id: "remind", label: "Remind who hasn't handed in", primary: true, run: startReminders }] : []),
    { id: "extend", label: "One more day", primary: !openHw.length, run: () => setAsk("extend") },
    { id: "due", label: "Change deadline", run: () => setAsk("due") },
    { id: "delete", label: "Delete", danger: true, run: () => setAsk("delete") },
  ];

  function openNew() {
    setScheme(null);
    setPpQs(null);
    setEditing("new");
    setDueTyped(false);
    const f = blank(cohortId ?? (soleCohort || activeCohorts[0]?.id) ?? "");
    setFormStart(JSON.stringify(f));
    setForm(f);
    setSaveFailed(null);
  }
  function openEdit(a: Assignment) {
    setScheme(null);
    setPpQs(null);
    setEditing(a);
    const f = {
      title: a.title,
      instructions: a.instructions ?? "",
      attachments: [...a.attachments],
      dueAt: toLocalInput(a.dueAt),
      cohortId: a.cohortId ?? "",
      classId: a.classId ?? "",
      subjectId: a.subjectId ?? "",
    };
    setFormStart(JSON.stringify(f));
    setForm(f);
    setSaveFailed(null);
  }

  /** From the short form to the full one, with everything typed there carried over. */
  function openFull(t: TypedHomework) {
    setSetting(false);
    openNew();
    setScheme(t.scheme);
    setDueTyped(!!t.dueAt);
    const one = t.only;
    setForm((f) =>
      f && {
        ...f,
        title: t.title,
        instructions: t.instructions,
        attachments: t.attachments,
        ...(one ? { cohortId: one.cohortId, classId: one.classId, subjectId: one.subjectId } : {}),
        dueAt: t.dueAt || (one ? dueFor(one.classId, one.subjectId, f.dueAt) : f.dueAt),
      },
    );
  }

  /** A new homework filled in from this one (same pages and words); pick the class, and the deadline follows its next lesson. */
  function openCopy(a: Assignment) {
    setScheme(schemes?.has(a.id) ? a.id : null);
    setPpQs(null);
    setEditing("new");
    setDueTyped(false);
    const f: Form = {
      title: a.title,
      instructions: a.instructions ?? "",
      attachments: [...a.attachments],
      dueAt: dueFor(a.classId ?? "", a.subjectId ?? "", blank("").dueAt),
      cohortId: a.cohortId ?? "",
      classId: a.classId ?? "",
      subjectId: a.subjectId ?? "",
    };
    setFormStart(JSON.stringify(blank(a.cohortId ?? "")));
    setForm(f);
    setSaveFailed(null);
  }

  function closeForm() {
    if (saving) return;
    if (form && (JSON.stringify(form) !== formStart || scheme instanceof File) && !window.confirm("Close without saving this homework? What you typed will be lost.")) return;
    setForm(null);
    setEditing(null);
    setPpQs(null);
    setSaveFailed(null);
  }

  function markUnsent(id: string, on: boolean) {
    if (on) unsent.current.add(id);
    else unsent.current.delete(id);
  }

  function closeHandIns() {
    if (unsent.current.size > 0 && !window.confirm("Some feedback is typed but not sent. Close without sending it?")) return;
    unsent.current.clear();
    setOpenId(null);
  }

  async function addFiles(files: File[]) {
    const accepted = files.filter((f) => f.type.startsWith("image/") || f.type === "application/pdf");
    if (!accepted.length || !form) return;
    setUploading(true);
    try {
      const pages = (await Promise.all(accepted.map((f) => uploadAsImages(f)))).flat();
      setForm((f) => (f ? { ...f, attachments: [...f.attachments, ...pages] } : f));
    } catch (err) {
      toast(err instanceof Error ? err.message : "Upload failed. Try again.", "error");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function save() {
    if (!form || saving) return;
    if (!form.dueAt) return toast("Set a due date.", "error");
    if (!form.cohortId) return toast("Choose a cohort.", "error");
    // Pages still uploading would be left off the homework.
    if (uploading) return toast("The worksheet is still uploading. Save once it has finished.", "error");
    if (editing === "new" && !form.classId && !form.subjectId && !window.confirm(`This goes to ${reach.count} ${reach.count === 1 ? "student" : "students"} in every level and subject. Post it to all of them?`)) return;
    if (editing === "new" && +new Date(fromLocalInput(form.dueAt)) <= Date.now()) return toast("That deadline has already passed. Choose a later one.", "error");
    if (editing === "new" && form.attachments.length > 0 && !scheme && !hasPapers(form) && !window.confirm("There is no mark scheme with this homework. Save it without one?")) return;
    const payload = {
      // No title typed: it names itself, "Accounting homework, 13 Nov".
      title:
        form.title.trim() ||
        `${(db.subjects.find((x) => x.id === form.subjectId)?.name ?? "").replace(/ Studies$/, "")} homework, ${new Date(nowMs).toLocaleDateString("en-GB", { timeZone: "Asia/Karachi", day: "numeric", month: "short" })}`.trim().replace(/^homework/, "Homework"),
      instructions: form.instructions.trim() || undefined,
      attachments: form.attachments,
      dueAt: fromLocalInput(form.dueAt),
      cohortId: form.cohortId || null,
      classId: form.classId || null,
      subjectId: form.subjectId || null,
    };
    if (!editing) return;
    // Waits for the database: the form closes and says saved only once it is.
    // If it fails, the form stays open with everything typed, marked Not saved.
    setSaving(true);
    setSaveFailed(null);
    let noScheme = false;
    try {
      const id = await store.saveAssignment(editing === "new" ? null : editing.id, payload);
      // The homework is safe by now: a mark scheme that fails is said, never the whole form again.
      if (scheme) await saveScheme(id, scheme).catch(() => (noScheme = true));
    } catch (err) {
      setSaveFailed(err instanceof Error ? err.message : "Not saved. Check your internet and try again.");
      return;
    } finally {
      setSaving(false);
    }
    setEditing(null);
    setForm(null);
    setPpQs(null);
    staffLog(session, `${editing === "new" ? "set" : "edited"} homework "${form.title.trim()}"`);
    if (noScheme) toast("Homework saved, but the mark scheme didn't upload. Add it again with Edit.", "error");
    else toast("Homework saved.", "success");
  }

  const ppUrls = new Set(ppQs ? urlsOf(ppQs) : []);
  // Who a new or edited homework reaches (its batch, and level/subject when picked), without the test account.
  const reach = {
    count: form
      ? db.students.filter(
          (s) =>
            !isTestAccount(s) &&
            !archivedCohortIds(db).has(s.cohortId) &&
            s.cohortId === form.cohortId &&
            takesLevelSubject(s, form.classId || null, form.subjectId || null),
        ).length
      : 0,
  };
  const open = openId ? db.assignments.find((a) => a.id === openId) ?? null : null;
  const sheetOf = sheetId ? db.assignments.find((a) => a.id === sheetId) : null;
  const sheetUrls = usePaperUrls(sheetOf?.attachments ?? NO_PAGES).urls;
  const sheet = sheetOf && sheetUrls.length ? { title: sheetOf.title, urls: sheetUrls } : null;
  const target = deleteId ? db.assignments.find((a) => a.id === deleteId) ?? null : null;
  const off = archivedCohortIds(db);
  const pending = assignments.filter((a) => isPending(db, a, nowMs));
  const shown = staff && !finished ? pending : assignments;

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8">
      <PageHeader
        title="Homework"
        subtitle={staff ? undefined : `${assignments.length} posted`}
        actions={staff ? <Button onClick={() => setSetting(true)}>Set homework</Button> :
          <>
            <Button variant="secondary" onClick={() => setPapersOpen(true)}><Icon.Layers className="h-4 w-4" /> From past papers</Button>
            {tablet ? <Button onClick={() => setSetting(true)}>Set homework</Button> : <Button onClick={openNew}><Icon.Plus className="h-4 w-4" /> New homework</Button>}
          </>
        }
      />

      {staff && shown.length === 0 ? (
        <Card className="p-6 text-base text-ink-2">Nothing waiting. All homework is replied to.</Card>
      ) : assignments.length === 0 ? (
        <EmptyState
          icon={<Icon.Doc />}
          title="No homework yet"
          message="Post work with a deadline; students hand in photos or a PDF."
          action={tablet ? <Button onClick={() => setSetting(true)}>Set homework</Button> : <Button onClick={openNew}><Icon.Plus className="h-4 w-4" /> New homework</Button>}
        />
      ) : (
        <div role="group" aria-label="Homework" onKeyDown={sel.listKeyDown}>
        <span data-owner className="contents"><SelectAll sel={sel} noun="homework" /></span>
        <Card className="divide-y divide-hairline overflow-hidden p-0">
          {shown.map((a) => {
            const handIns = db.assignmentSubmissions.filter((s) => s.assignmentId === a.id);
            // "3 of 5": the same people as the hand-ins window (who handed in, plus who it was set for and hasn't), without the test account.
            const handedReal = handIns.filter((h) => !isTestAccount(studentById(db, h.studentId)));
            const setForCount = new Set([...handedReal.map((h) => h.studentId), ...owedFor(db, a, off).map((s) => s.id)]).size;
            const overdue = +new Date(a.dueAt) < nowMs;
            const cohort = db.cohorts.find((c) => c.id === a.cohortId);
            const cls = db.classes.find((c) => c.id === a.classId);
            const subj = db.subjects.find((x) => x.id === a.subjectId);
            return (
              <div key={a.id} className="flex items-start gap-3 px-4 py-4 transition-colors duration-150 hover:bg-white/[0.018] sm:px-5">
                <span data-owner className="pt-1">
                  <RowCheck id={a.id} checked={sel.isSelected(a.id)} onToggle={sel.toggle} label={`Select ${a.title}`} />
                </span>
                <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={overdue ? "warning" : "success"}>{overdue ? "Closed" : "Open"}</Badge>
                      <span className="text-sm tabular-nums text-ink-3">Due {formatTimestamp(a.dueAt)}</span>
                    </div>
                    <h3 className="mt-1.5 text-base font-semibold tracking-[-0.01em] text-ink">{a.title}</h3>
                    <p className="mt-0.5 text-sm tabular-nums text-ink-3">
                      {[cohort?.name, cls?.name, subj?.name].filter(Boolean).join(" › ") || "All students"}
                      {" · "}
                      {handedReal.length} of {setForCount} handed in
                      {schemes && !schemes.has(a.id) && !hasPapers(a) && a.attachments.length > 0 && <span> · No mark scheme yet</span>}
                      {handedReal.some((h) => !h.feedback) && <span className="font-semibold text-ink"> · {handedReal.filter((h) => !h.feedback).length} to reply</span>}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {a.attachments.length > 0 && (
                      <Button variant="secondary" size="sm" onClick={() => setSheetId(a.id)}>
                        Question sheet
                      </Button>
                    )}
                    <Button variant="secondary" size="sm" onClick={() => setOpenId(a.id)}>
                      Hand-ins ({handedReal.length})
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => openEdit(a)}>
                      <Icon.Edit className="h-4 w-4" /> Edit
                    </Button>
                    <RowMenu
                      label={`More for ${a.title}`}
                      items={[{ label: "Copy to another class", onSelect: () => openCopy(a) }, ...(staff ? [] : [{ label: "Delete", danger: true, onSelect: () => setDeleteId(a.id) }])]}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </Card>
        </div>
      )}

      {staff && assignments.length > pending.length && (
        <button type="button" aria-expanded={finished} onClick={() => setFinished(!finished)} className="mt-3 inline-flex min-h-11 items-center px-1 text-sm font-semibold text-ink-3 hover:text-ink">{finished ? "Hide finished" : "Show finished"}</button>
      )}
      <SetHomework open={setting} onClose={() => setSetting(false)} onFull={staff ? undefined : openFull} />

      <span data-owner className="contents"><BulkBar count={sel.count} onClear={sel.clear} actions={bulkActions} /></span>

      <ConfirmBulk
        open={ask === "extend"}
        onClose={() => setAsk(null)}
        title={`Give ${plural(chosen.length, "piece of homework", "pieces of homework")} one more day?`}
        description="Each is due a day after its deadline, or a day from now if it has already closed (it opens again)."
        confirmLabel="Give one more day"
        onConfirm={runExtend}
      >
        <NameList names={chosen.map((a) => a.title)} />
      </ConfirmBulk>

      <ConfirmBulk
        open={ask === "due"}
        onClose={() => setAsk(null)}
        title={`New deadline for ${plural(chosen.length, "piece of homework", "pieces of homework")}`}
        description="Pakistan time."
        confirmLabel="Change deadline"
        disabled={!bulkDueIso || !!bulkDueProblem}
        onConfirm={runDue}
      >
        <input
          type="datetime-local"
          value={bulkDue}
          onChange={(e) => setBulkDue(e.target.value)}
          className="h-12 w-full rounded-field border border-field bg-surface px-3.5 text-base tabular-nums text-ink transition-colors hover:border-ink-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          aria-label="New deadline (Pakistan time)"
          aria-invalid={!!bulkDueProblem}
        />
        {bulkDueProblem && <p role="alert" className="font-medium text-error">{bulkDueProblem}</p>}
        <NameList names={chosen.map((a) => a.title)} />
      </ConfirmBulk>

      <ConfirmBulk
        open={ask === "delete"}
        onClose={() => setAsk(null)}
        title={`Delete ${plural(chosen.length, "piece of homework", "pieces of homework")}?`}
        description={handInsLost ? `Their ${plural(handInsLost, "hand-in")} and your feedback go too. This cannot be undone.` : "This cannot be undone."}
        confirmLabel={`Delete ${plural(chosen.length, "piece of homework", "pieces of homework")}`}
        danger
        ack={handInsLost ? `I understand ${plural(handInsLost, "student hand-in")} will be deleted for good.` : undefined}
        onConfirm={runDelete}
      >
        <NameList names={chosen.map((a) => a.title)} />
      </ConfirmBulk>

      <OneByOne onClose={() => setSteps(null)} title="Remind who hasn't handed in" steps={steps} />

      {/* Create / edit */}
      <Modal
        open={!!form}
        onClose={closeForm}
        title={editing === "new" ? "New homework" : "Edit homework"}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={closeForm} disabled={saving}>Cancel</Button>
            <Button onClick={save} disabled={uploading} loading={saving}>{saveFailed ? "Try again" : "Save"}</Button>
          </>
        }
      >
        {form && (
          <div className="space-y-4">
            {saveFailed && <p role="alert" className="font-medium text-error">{saveFailed}</p>}
            <Input label="Title (optional)" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Left empty, it names itself: Accounting homework, 13 Nov" />
            <Textarea label="Instructions (optional)" value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} placeholder="What the students have to do…" />

            <div>
              <Label htmlFor="hw-due">Deadline (Pakistan time)</Label>
              <input
                id="hw-due"
                type="datetime-local"
                value={form.dueAt}
                onChange={(e) => {
                  setDueTyped(true);
                  setForm({ ...form, dueAt: e.target.value });
                }}
                className="h-12 w-full rounded-field border border-field bg-surface px-3.5 text-base tabular-nums text-ink transition-colors hover:border-ink-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              />
            </div>

            <div className={`grid grid-cols-1 gap-3 ${soleCohort && form.cohortId === soleCohort ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}>
              {!(soleCohort && form.cohortId === soleCohort) && (
                <Select label="Cohort" value={form.cohortId} onChange={(e) => setForm({ ...form, cohortId: e.target.value })}>
                  {/* An assignment needs a cohort: without one, no student can see it. */}
                  <option value="">Choose a cohort</option>
                  {db.cohorts.filter((c) => c.active || c.id === form.cohortId).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
              )}
              <Select label="Level" value={form.classId} onChange={(e) => setForm({ ...form, classId: e.target.value, ...(editing === "new" && !dueTyped ? { dueAt: dueFor(e.target.value, form.subjectId, form.dueAt) } : {}) })}>
                <option value="">All levels</option>
                {db.classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
              <Select label="Subject" value={form.subjectId} onChange={(e) => setForm({ ...form, subjectId: e.target.value, ...(editing === "new" && !dueTyped ? { dueAt: dueFor(form.classId, e.target.value, form.dueAt) } : {}) })}>
                <option value="">All subjects</option>
                {db.subjects.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </Select>
            </div>

            {form.cohortId && (
              <p className="text-sm text-ink-3" aria-live="polite">
                This goes to {reach.count} {reach.count === 1 ? "student" : "students"}
                {[form.classId && db.classes.find((c) => c.id === form.classId)?.name, form.subjectId && db.subjects.find((x) => x.id === form.subjectId)?.name].filter(Boolean).length
                  ? ` in ${[form.classId && db.classes.find((c) => c.id === form.classId)?.name, form.subjectId && db.subjects.find((x) => x.id === form.subjectId)?.name].filter(Boolean).join(" ")}`
                  : " in every level and subject"}
                .
              </p>
            )}

            {ppQs && (
              <div>
                <Label>Past paper questions ({ppQs.length})</Label>
                {ppQs.length === 0 ? (
                  <p className="text-sm text-ink-3">All removed. Attach a worksheet below, or close and build again.</p>
                ) : (
                  <ul className="divide-y divide-hairline overflow-hidden rounded-tile border border-hairline">
                    {ppQs.map((q) => (
                      <li key={q.id} className="flex items-center gap-3 py-2 pl-3 pr-1">
                        <div className="w-16 shrink-0 overflow-hidden rounded-field border border-hairline bg-white sm:w-20">
                          <div className="max-h-14 overflow-hidden">
                            <PaperImage url={q.attachments[0]} width={300} alt={`${q.label}, first page`} />
                          </div>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-base font-semibold text-ink">{q.label}</p>
                          <p className="truncate text-sm text-ink-3">{q.kind === "mcq" ? "Multiple choice" : "Written"} · {q.topic}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void swapPaper(q)}
                          disabled={swapping !== null}
                          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink disabled:opacity-50"
                          aria-label={`Swap ${q.label}`}
                          title="Replace it with another past paper question on the same topic"
                        >
                          <Icon.Refresh className="h-4 w-4" /> <span className="hidden sm:inline">{swapping === q.id ? "Swapping…" : "Swap"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPapers(ppQs.filter((x) => x.id !== q.id))}
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink"
                          aria-label={`Remove ${q.label}`}
                        >
                          <Icon.Close className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div>
              <Label>{ppQs ? "Your own worksheet (optional)" : "Worksheet (optional)"}</Label>
              <input
                ref={fileRef}
                type="file"
                accept="image/*,application/pdf"
                multiple
                className="sr-only"
                onChange={(e) => void addFiles(Array.from(e.target.files ?? []))}
                aria-label="Attach a PDF or images"
              />
              {form.attachments.some((u) => !ppUrls.has(u)) && (
                <ul className="mb-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {form.attachments.map((url, i) => ppUrls.has(url) ? null : (
                    <li key={url} className="relative">
                      <div className="h-24 w-full overflow-hidden rounded-field border border-hairline bg-surface-2">
                        <PaperImage url={url} width={400} alt={`Page ${i + 1}`} className="h-24 w-full object-cover" />
                      </div>
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, attachments: form.attachments.filter((_, idx) => idx !== i) })}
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
                {form.attachments.some((u) => !ppUrls.has(u)) ? "Add more pages" : "Attach PDF or image"}
              </Button>
            </div>

            <SchemeField scheme={scheme} onPick={setScheme} saved={!!editing && editing !== "new" && !!schemes?.has(editing.id)} papers={hasPapers(form)} disabled={saving} />
          </div>
        )}
      </Modal>

      <PastPaperSheet open={papersOpen} onClose={() => setPapersOpen(false)} mode="homework" defaultCohortId={cohortId ?? null} onBuilt={fromPapers} defaultClassId={papersFor.classId} defaultSubjectId={papersFor.subjectId} />

      {/* Hand-ins + feedback */}
      <Modal
        open={!!open}
        onClose={closeHandIns}
        title={open ? open.title : ""}
        description={open ? `Due ${formatTimestamp(open.dueAt)} · feedback only, no marks` : ""}
        size="split"
      >
        {open && (
          // The sheet and its mark scheme on the left, the students' work on the right; one above the other on a phone.
          <div className="@container">
            <div className="space-y-6 @min-[60rem]:grid @min-[60rem]:grid-cols-2 @min-[60rem]:gap-x-6 @min-[60rem]:space-y-0">
              <HomeworkPaper key={open.id} homework={open} />
              <div className="min-w-0"><HandIns assignmentId={open.id} onUnsent={markUnsent} /></div>
            </div>
          </div>
        )}
      </Modal>
      {sheet && <PageViewerModal urls={sheet.urls} startAt={0} label={`${sheet.title}, question sheet`} onClose={() => setSheetId(null)} />}

      <ConfirmBulk
        open={!!deleteId}
        onClose={() => setDeleteId(null)}
        title="Delete this homework?"
        description={
          target
            ? (() => {
                const n = db.assignmentSubmissions.filter((s) => s.assignmentId === target.id).length;
                return n ? `"${target.title}" goes, with ${plural(n, "hand-in")} and your feedback on them. This cannot be undone.` : `"${target.title}" will be removed. This cannot be undone.`;
              })()
            : ""
        }
        confirmLabel="Delete"
        danger
        ack={(() => {
          const n = target ? db.assignmentSubmissions.filter((s) => s.assignmentId === target.id).length : 0;
          return n ? `I understand ${plural(n, "student hand-in")} will be deleted for good.` : undefined;
        })()}
        onConfirm={() => { if (deleteId) store.deleteAssignment(deleteId); setDeleteId(null); toast("Homework deleted.", "success"); }}
      />
    </div>
  );
}

function HandIns({ assignmentId, onUnsent }: { assignmentId: string; onUnsent: (id: string, on: boolean) => void }) {
  const db = useDatabase();
  const store = useStore();
  const { session } = useAuth();
  const { toast } = useToast();
  const nowMs = useNow();
  // Still waiting for a reply first, oldest hand-in first.
  const rows = db.assignmentSubmissions
    .filter((s) => s.assignmentId === assignmentId)
    .sort((a, b) => Number(!!a.feedback) - Number(!!b.feedback) || a.submittedAt.localeCompare(b.submittedAt));
  const a = db.assignments.find((x) => x.id === assignmentId);
  // Who it was set for (its cohort, and level/subject when set) and hasn't handed in.
  const off = archivedCohortIds(db);
  const owed = a ? owedFor(db, a, off) : [];
  const open = a ? +new Date(a.dueAt) > nowMs : false;
  // The same tidy name as the Roster ("Amelia K").
  const nameOf = (u: string) => displayName(u);
  const due = a ? dueWords(a.dueAt, nowMs) : "";

  // Groundwork time on this homework, from blocks started on it. One request for everyone (the
  // activity route sends this month's and last month's per-homework time whatever the start day).
  const [from] = useState(() => pkDate(Date.now()));
  const { data: activity } = useActivity(from, db);
  // Groundwork time is Hamza's alone: the server refuses it to staff, and nothing is drawn for them.
  const staffView = useIsStaff();
  const focusSecs = (studentId: string) => (staffView ? 0 : (activity?.[studentId]?.focusHomework?.[assignmentId] ?? 0));
  const focusNote = (studentId: string) => {
    const secs = focusSecs(studentId);
    return secs >= 60 ? <span className="text-sm tabular-nums text-ink-3">{fmtTime(secs)} in Focus</span> : null;
  };
  // Everyone it was set for (handed in or not), without Hamza's test account.
  const setFor = [...new Set([...rows.map((r) => r.studentId), ...owed.map((s) => s.id)])].filter((id) => !isTestAccount(studentById(db, id)));
  const used = setFor.filter((id) => focusSecs(id) >= 60);
  const usedSecs = used.reduce((n, id) => n + focusSecs(id), 0);
  // Kept at its height while loading, so the list doesn't jump when the numbers arrive.
  const summary = !staffView && setFor.length > 0 && (
    <p className="min-h-5 text-sm tabular-nums text-ink-2" aria-live="polite">
      {activity
        ? `${used.length} of ${setFor.length} used Focus for this${used.length ? `, ${fmtTime(usedSecs)} in total` : ""}.`
        : "\u00a0"}
    </p>
  );

  const missing = owed.length > 0 && (
    <details className="rounded-tile bg-surface-2 px-4 py-3 @min-[60rem]:max-w-2xl">
      <summary className="flex min-h-11 cursor-pointer select-none items-center text-base font-semibold text-ink">Not handed in yet ({owed.length})</summary>
      <ul className="mt-1 divide-y divide-hairline">
        {owed.map((s) => (
          <li key={s.id} className="flex min-h-11 items-center justify-between gap-3 py-2 text-base">
            <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
              <span className="text-ink-2">{nameOf(s.username)}</span>
              {focusNote(s.id)}
            </span>
            {/* Before the deadline only: no nudging towards late work. Hamza's only: never drawn for staff. */}
            {open && s.phone && !staffView && (
              <a
                data-owner
                href={`https://wa.me/${s.phone.replace(/\D/g, "")}?text=${encodeURIComponent(studentHomeworkDue({ id: s.id, username: s.username, intro: introNeeded(db, s.id, "student"), title: a!.title, due }))}`}
                target="_blank"
                rel="noreferrer"
                onClick={() => logMessage(store, s.id, "student", "homework_due")}
                className="inline-flex min-h-11 shrink-0 items-center text-sm font-semibold text-ink-2 underline-offset-4 transition-colors hover:text-ink hover:underline"
              >
                Remind on WhatsApp
              </a>
            )}
          </li>
        ))}
      </ul>
    </details>
  );

  if (!rows.length)
    return (
      <div className="space-y-3">
        {summary}
        <p className="text-sm italic text-ink-3">Nobody has handed in yet.</p>
        {missing}
      </div>
    );

  return (
    // In a wide window (the tablet held wide) each hand in is two columns: the work on the left, and the name,
    // the reply and Send on the right, held in view while the work scrolls. All three sit in one grid row,
    // so the reading order stays name, work, reply.
    <div className="@container space-y-5">
      {summary}
      {missing}
      {rows.map((s) => {
        const student = studentById(db, s.studentId);
        return (
          <div key={s.id} className="border-b border-hairline pb-5 last:border-0 last:pb-0 @min-[60rem]:grid @min-[60rem]:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] @min-[60rem]:gap-x-8">
            <div className="mb-2 flex flex-wrap items-center gap-2 @min-[60rem]:sticky @min-[60rem]:top-4 @min-[60rem]:col-start-2 @min-[60rem]:row-start-1 @min-[60rem]:mb-0 @min-[60rem]:h-12 @min-[60rem]:content-start @min-[60rem]:gap-y-0 @min-[60rem]:self-start @min-[60rem]:overflow-hidden">
              <span className="text-base font-semibold text-ink @min-[60rem]:basis-full @min-[60rem]:truncate">{student ? displayName(student.username) : "Unknown"}</span>
              <span className="text-sm text-ink-3">handed in {formatTimestamp(s.submittedAt)}</span>
              {focusNote(s.studentId)}
            </div>
            <div className="min-w-0 @min-[60rem]:col-start-1 @min-[60rem]:row-start-1">
              <PageStack urls={s.fileUrls} label={`${student ? displayName(student.username) : "Student"}'s work`} />
            </div>
            <div className="@min-[60rem]:sticky @min-[60rem]:top-16 @min-[60rem]:col-start-2 @min-[60rem]:row-start-1 @min-[60rem]:mt-12 @min-[60rem]:self-start">
            <FeedbackBox
              initial={s.feedback ?? ""}
              onDirty={(on) => onUnsent(s.id, on)}
              draftKey={`hw-feedback-draft:${s.id}`}
              onSave={async (text) => {
                await store.setAssignmentFeedback(s.id, text);
                onUnsent(s.id, false);
                toast("Feedback sent.", "success");
                staffLog(session, `replied to ${student ? displayName(student.username) : "a student"}'s homework${a ? `, "${a.title}"` : ""}`);
              }}
            />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function FeedbackBox({ initial, onSave, onDirty, draftKey }: { initial: string; onSave: (text: string) => Promise<void>; onDirty: (dirty: boolean) => void; draftKey: string }) {
  // An unsent reply is kept on this device, so a locked phone or a reload doesn't lose it.
  const [text, setText] = useState(() => {
    try {
      return window.localStorage.getItem(draftKey) ?? initial;
    } catch {
      return initial;
    }
  });
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);
  const keep = (v: string) => {
    try {
      if (v.trim() === initial.trim()) window.localStorage.removeItem(draftKey);
      else window.localStorage.setItem(draftKey, v);
    } catch {
      /* private mode: the draft just isn't kept */
    }
  };
  // A restored draft counts as typed-but-unsent.
  useEffect(() => {
    if (text.trim() !== initial.trim()) onDirty(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  async function send() {
    setSending(true);
    setFailed(false);
    try {
      await onSave(text.trim());
      try { window.localStorage.removeItem(draftKey); } catch { /* ignore */ }
    } catch {
      setFailed(true);
    } finally {
      setSending(false);
    }
  }
  return (
    <div className="mt-3">
      <Textarea
        label="Feedback"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          keep(e.target.value);
          setFailed(false);
          onDirty(e.target.value.trim() !== initial.trim());
        }}
        placeholder="What they did well, what to fix…"
        className="min-h-20"
      />
      {failed && <p role="alert" className="mt-1 text-sm font-medium text-error">Not sent. Check your connection and try again. Your text is still here.</p>}
      <Button size="sm" className="mt-2" variant={text.trim() === initial.trim() ? "secondary" : "primary"} disabled={text.trim() === initial.trim()} loading={sending} onClick={() => void send()}>
        {failed ? "Try again" : "Send feedback"}
      </Button>
    </div>
  );
}
