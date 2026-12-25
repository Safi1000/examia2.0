"use client";

import { useIsStaff, staffLog } from "@/lib/staff";
import { needsHamza } from "@/lib/class-brief";
import { uploadPdfPages } from "@/lib/cloudinary";
import { fileKey } from "@/lib/mark-data";
import { readPaperFile, saveParts, type PaperRead } from "@/lib/mark-store";
import { marksOf } from "@/lib/paper-parts";
import { staffAllowed } from "@/lib/staff-areas";
import { useAuth } from "@/lib/auth-context";
import { useMemo, useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { TestStatus } from "@/types";
import { useDatabase, useStore } from "@/lib/data/store";
import { useAdminFilter, useStickyFilter } from "@/lib/admin-filter";
import { archivedCohortIds, cohortById, isArchivedTest, liveStatus, submissionsForTest, testStats } from "@/lib/data/selectors";
import { ArchiveTabs, archiveFromUrl, type ArchiveView } from "@/components/admin/ArchiveTabs";
import { useToast } from "@/components/toast";
import { RowMenu } from "@/components/admin/RowMenu";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button, Card, Badge, Pill, CohortTag, EmptyState, Icon, Input, Select } from "@/components/ui";
import { FilterChips } from "@/components/admin/FilterChips";
import { BulkBar, ConfirmBulk, NameList, OneByOne, RowCheck, SelectAll, chaseSteps, downloadCsv, outcome, plural, type BulkAction, type Step } from "@/components/admin/BulkBar";
import { useSelection } from "@/lib/use-selection";
import { displayName } from "@/lib/display-name";
import { gradeSubmission } from "@/lib/grading";
import { isFullyGraded } from "@/lib/scoring";
import { formatWhen, fromLocalInput } from "@/lib/time";
import { LEVEL_LABEL, levelOf } from "@/lib/timetable";
import { shownPercent } from "@/lib/performance";
import { useNow } from "@/hooks/useNow";
import { buttonClasses } from "@/components/ui/Button";
import { PastPaperSheet, type PastPaperBuild } from "@/components/admin/PastPaperSheet";
import { questionFromBuilt, testMinutes } from "@/lib/paper-builder";
import { useSittingNow } from "@/lib/sitting-now";
import { goesWide, wideLine } from "@/lib/test-audience";

const STATUS_TONE: Record<TestStatus, "neutral" | "success" | "warning"> = {
  draft: "neutral",
  active: "success",
  closed: "warning",
};

/** The time right now, read when an action runs (not while drawing the page). */
const clock = () => Date.now();

export default function AdminTestsPage() {
  // Staff set, edit, close and release tests. Deleting one, and messaging students, stay with Hamza.
  const staff = useIsStaff();
  // Releasing results and marking need the marking switch; the results spreadsheet is never staff's.
  const { session } = useAuth();
  const mayMark = !staff || staffAllowed(session?.staffAccess).includes("marking");
  const db = useDatabase();
  const store = useStore();
  const router = useRouter();
  const { toast } = useToast();
  const { cohortId } = useAdminFilter();

  const [subjectFilter, setSubjects] = useStickyFilter("tests.subject");
  const [statuses, setStatuses] = useStickyFilter("tests.status");
  const [search, setSearch] = useState("");
  // One test's Delete. A published test with handed in papers first offers
  // "Hide from students" (papers and marks kept); Delete for good sits behind it.
  const [deleteId, setDeleteIdRaw] = useState<string | null>(null);
  const [deleteStep, setDeleteStep] = useState<"hide" | "delete">("delete");
  const setDeleteId = (id: string | null, step: "hide" | "delete" = "delete") => {
    setDeleteIdRaw(id);
    setDeleteStep(step);
  };
  // Bulk work: tick rows, then act on them all in one go.
  const [bulkClose, setBulkClose] = useState("");
  const [ask, setAsk] = useState<null | "publish" | "draft" | "extend" | "close-at" | "close" | "release" | "cohort" | "duplicate" | "delete">(null);
  const [bulkCohort, setBulkCohort] = useState("");
  const [steps, setSteps] = useState<Step[] | null>(null);

  const subjects = useMemo(() => Array.from(new Set(db.tests.map((t) => t.subject))).sort(), [db.tests]);

  // Tests for switched-off cohorts live in the archive.
  const [view, setView] = useState<ArchiveView>("current");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (archiveFromUrl()) setView("archive");
  }, []);
  const archived = useMemo(() => {
    const off = archivedCohortIds(db);
    return new Set(db.tests.filter((t) => isArchivedTest(db, t, off)).map((t) => t.id));
  }, [db]);

  const tests = useMemo(() => {
    return db.tests
      .filter((t) => (view === "archive") === archived.has(t.id))
      .filter((t) => (cohortId ? t.cohortId === cohortId || t.cohortId === null : true))
      .filter((t) => (subjectFilter.length === 0 ? true : subjectFilter.includes(t.subject)))
      .filter((t) => (statuses.length === 0 ? true : statuses.includes(liveStatus(t))))
      .filter((t) => {
        const q = search.trim().toLowerCase();
        return !q || t.title.toLowerCase().includes(q) || t.testCode.toLowerCase().includes(q);
      })
      .sort(
        (a, b) =>
          (liveStatus(a) === "closed" ? 1 : 0) - (liveStatus(b) === "closed" ? 1 : 0) ||
          +new Date(b.createdAt) - +new Date(a.createdAt),
      );
  }, [db.tests, cohortId, subjectFilter, statuses, search, view, archived]);

  // Worked out once per data change, not again for every row each time a box is ticked.
  const statsById = useMemo(() => new Map(tests.map((t) => [t.id, testStats(db, t)])), [db, tests]);

  // Ticked tests: only ever ones the filters show (a filter change drops hidden ones).
  const ids = useMemo(() => tests.map((t) => t.id), [tests]);
  const sel = useSelection(ids);
  const chosen = useMemo(() => tests.filter((t) => sel.isSelected(t.id)), [tests, sel]);

  // The close date is Pakistan time; it must be in the future and after each test opens.
  const now = useNow();
  const bulkCloseIso = bulkClose ? fromLocalInput(bulkClose) : null;
  const bulkCloseProblem = !bulkCloseIso
    ? null
    : +new Date(bulkCloseIso) <= now
      ? "That time has passed."
      : chosen.some((t) => +new Date(bulkCloseIso) <= +new Date(t.opensAt))
        ? "That is before one of these tests opens."
        : null;

  // What each action would touch, worked out from the ticked tests.
  const drafts = chosen.filter((t) => t.status === "draft");
  const live = chosen.filter((t) => t.status !== "draft");
  const running = chosen.filter((t) => liveStatus(t, now) === "active");
  const handedIn = (id: string) => submissionsForTest(db, id).filter((x) => x.status !== "in_progress").length;
  // Only fully marked papers go out: unmarked written work would reach students as zeros.
  const waiting = (t: (typeof chosen)[number]) => submissionsForTest(db, t.id).filter((x) => x.status === "submitted");
  const markedOf = (t: (typeof chosen)[number]) => waiting(t).filter((x) => isFullyGraded(t, x) && !(staff && needsHamza(db, t, x)));
  const pending = chosen.filter((t) => waiting(t).length > 0);
  const pendingCount = pending.reduce((n, t) => n + markedOf(t).length, 0);
  const unmarkedCount = pending.reduce((n, t) => n + waiting(t).length - markedOf(t).length, 0);
  const resultsLost = chosen.reduce((n, t) => n + handedIn(t.id), 0);
  const names = chosen.map((t) => t.title);
  const target = deleteId ? db.tests.find((t) => t.id === deleteId) : null;

  // Students writing it right now: Back to draft would pull the paper off
  // their screens, and Delete would wipe their work. Read when asked.
  const sittingFor = ask === "draft" ? live : ask === "delete" ? chosen : target ? [target] : [];
  const sitting = useSittingNow(db, sittingFor, sittingFor.length > 0, now);
  const sittingIds = (id: string) => sitting.byTest.get(id) ?? [];
  const sittingAll = [...new Set(sittingFor.flatMap((t) => sittingIds(t.id)))];
  const sittingLine = (ids: string[], these: string) => {
    if (!ids.length) return null;
    const first = db.students.find((x) => x.id === ids[0]);
    const name = first ? displayName(first.username) : "A student";
    return ids.length === 1
      ? `${name} is sitting ${these} right now.`
      : `${name} and ${ids.length - 1} ${ids.length === 2 ? "other" : "others"} are sitting ${these} right now.`;
  };
  // Published to every class or every subject: worth one more look before it goes.
  const wideDrafts = drafts.filter((t) => !publishProblem(t) && goesWide(t));

  /** Why a draft can't go live yet (the same checks as Publish on its edit page). */
  function publishProblem(t: (typeof chosen)[number]) {
    if (!t.title.trim()) return "no title";
    // Students would see these: "Untitled test" is never announced, "(copy)" looks unfinished.
    if (/^untitled test$/i.test(t.title.trim()) || /\(copy\)\s*$/i.test(t.title.trim())) return "it needs a real title";
    if (t.questions.length === 0) return "no questions yet";
    if (t.questions.some((q) => q.marks <= 0)) return "marks missing on a written question";
    if (+new Date(t.closesAt) <= now) return "its closing time has passed";
    return null;
  }

  const undoTests = (before: { id: string; closesAt: string; status: (typeof chosen)[number]["status"]; cohortId: string | null }[], fields: ("closesAt" | "status" | "cohortId")[]) => ({
    label: "Undo",
    onClick: () => {
      before.forEach((b) => store.updateTest(b.id, Object.fromEntries(fields.map((f) => [f, b[f]]))));
      toast(`Put back on ${plural(before.length, "test")}.`, "success");
    },
  });
  const snapshot = (list: typeof chosen) => list.map((t) => ({ id: t.id, closesAt: t.closesAt, status: t.status, cohortId: t.cohortId }));

  function runPublish() {
    const problems: { name: string; why: string }[] = [];
    let done = 0;
    for (const t of drafts) {
      const why = publishProblem(t);
      if (why) problems.push({ name: t.title, why });
      else {
        store.setTestStatus(t.id, "active");
        staffLog(session, `published the test "${t.title}"`);
        done++;
      }
    }
    setAsk(null);
    sel.clear();
    toast(outcome(done, "published", problems, "test"), problems.length ? (done ? "info" : "error") : "success");
  }

  function runDraft() {
    const ok = live.filter((t) => handedIn(t.id) === 0 && sittingIds(t.id).length === 0);
    const problems = live
      .filter((t) => handedIn(t.id) > 0 || sittingIds(t.id).length > 0)
      .map((t) => ({ name: t.title, why: handedIn(t.id) > 0 ? "students have handed it in" : "students are sitting it now" }));
    const before = snapshot(ok);
    ok.forEach((t) => store.setTestStatus(t.id, "draft"));
    setAsk(null);
    sel.clear();
    toast(outcome(ok.length, "moved back to draft", problems, "test"), problems.length && !ok.length ? "error" : "success", ok.length ? undoTests(before, ["status"]) : undefined);
  }

  /** One more day from now or from the close time, whichever is later; a closed test reopens (as on its edit page). */
  function runExtend() {
    const list = live;
    const before = snapshot(list);
    const at = clock();
    for (const t of list) {
      const was = new Date(t.closesAt).getTime();
      const closed = t.status === "closed" || was <= at;
      store.updateTest(t.id, { closesAt: new Date(Math.max(at, was) + 86_400_000).toISOString(), ...(closed ? { status: "active" as const } : {}) });
    }
    setAsk(null);
    sel.clear();
    staffLog(session, `gave ${plural(list.length, "test")} one more day`);
    toast(`${plural(list.length, "test")} given one more day.`, "success", undoTests(before, ["closesAt", "status"]));
  }

  function runCloseAt() {
    if (!bulkCloseIso || bulkCloseProblem) return;
    const before = snapshot(chosen);
    chosen.forEach((t) => store.updateTest(t.id, { closesAt: bulkCloseIso, ...(t.status === "closed" ? { status: "active" as const } : {}) }));
    setAsk(null);
    sel.clear();
    setBulkClose("");
    staffLog(session, `changed the close time of ${plural(before.length, "test")} to ${formatWhen(bulkCloseIso)}`);
    toast(`${plural(before.length, "test")} now close ${formatWhen(bulkCloseIso)}.`, "success", undoTests(before, ["closesAt", "status"]));
  }

  function runClose() {
    const before = snapshot(running);
    running.forEach((t) => store.updateTest(t.id, { status: "closed" }));
    setAsk(null);
    sel.clear();
    toast(`${plural(before.length, "test")} closed.`, "success", undoTests(before, ["status"]));
  }

  function runRelease() {
    let done = 0;
    const problems: { name: string; why: string }[] = [];
    for (const t of pending) {
      const marked = markedOf(t);
      const unmarked = waiting(t).length - marked.length;
      if (unmarked) problems.push({ name: `${t.title}: ${plural(unmarked, "paper")}`, why: staff ? "not fully marked, or for Hamza to look at" : "not fully marked yet" });
      if (!marked.length) continue;
      // A test still open refuses every paper: one line for the test, not one per paper.
      if (!store.releaseSubmission(marked[0].id)) {
        problems.push({ name: t.title, why: "still open" });
        continue;
      }
      done += 1;
      for (const x of marked.slice(1)) if (store.releaseSubmission(x.id)) done++;
    }
    setAsk(null);
    sel.clear();
    toast(outcome(done, "released", problems, "result"), problems.length ? (done ? "info" : "error") : "success");
  }

  function runCohort() {
    const to = bulkCohort === "all" ? null : bulkCohort;
    const before = snapshot(chosen);
    chosen.forEach((t) => store.updateTest(t.id, { cohortId: to }));
    const name = to ? (db.cohorts.find((c) => c.id === to)?.name ?? "that cohort") : "all cohorts";
    setAsk(null);
    sel.clear();
    setBulkCohort("");
    toast(`${plural(before.length, "test")} now set for ${name}.`, "success", undoTests(before, ["cohortId"]));
  }

  async function runDuplicate() {
    const copies: string[] = [];
    const problems: { name: string; why: string }[] = [];
    for (const t of chosen) {
      try {
        copies.push(await store.duplicateTest(t.id));
      } catch (e) {
        problems.push({ name: t.title, why: e instanceof Error ? e.message.replace(/\.$/, "") : "the copy didn't save" });
      }
    }
    setAsk(null);
    sel.clear();
    toast(
      `${outcome(copies.length, "copied", problems, "test")}${copies.length ? " The copies are hidden drafts at the top." : ""}`,
      problems.length ? (copies.length ? "info" : "error") : "success",
      copies.length
        ? {
            label: "Undo",
            onClick: () => {
              copies.forEach((id) => void store.deleteTest(id));
              toast(`${plural(copies.length, "copy", "copies")} removed.`, "success");
            },
          }
        : undefined,
    );
  }

  // "Deleted" is said only for tests the server has really removed; the rest stay in the list.
  async function runDelete() {
    if (staff) return setAsk(null);
    const list = chosen;
    const lost = list.map((t) => handedIn(t.id));
    const results = await Promise.all(list.map((t) => store.deleteTest(t.id)));
    const problems = list.flatMap((t, i) => (results[i] ? [] : [{ name: t.title, why: "it didn't delete, check your internet and try again" }]));
    const done = list.length - problems.length;
    const resultsGone = lost.reduce((n, x, i) => n + (results[i] ? x : 0), 0);
    setAsk(null);
    sel.clear();
    if (!problems.length) return toast(`${plural(done, "test")} deleted, with ${plural(resultsGone, "result")}.`, "success");
    toast(outcome(done, "deleted", problems, "test"), done ? "info" : "error");
  }

  /** Start one test's Delete: a published test with handed in papers offers Hide from students first. */
  function askDelete(t: (typeof db.tests)[number]) {
    setDeleteId(t.id, t.status !== "draft" && handedIn(t.id) > 0 ? "hide" : "delete");
  }

  async function deleteOne() {
    if (!target || staff) return;
    const t = target;
    const ok = await store.deleteTest(t.id);
    setDeleteId(null);
    if (ok) toast("Test deleted.", "success");
    else toast(`"${t.title}" wasn't deleted. Check your internet and try again.`, "error");
  }

  /** Hide from students: back to draft. Every paper and mark stays; publish again to bring it back. */
  function hideOne() {
    if (!target) return;
    const before = snapshot([target]);
    store.setTestStatus(target.id, "draft");
    setDeleteId(null);
    toast("Hidden from students. Every paper and mark is kept.", "success", undoTests(before, ["status"]));
  }

  function exportResults() {
    const rows: Record<string, string | number>[] = [];
    for (const t of chosen) {
      for (const sub of submissionsForTest(db, t.id)) {
        if (sub.status === "in_progress") continue;
        const st = db.students.find((x) => x.id === sub.studentId);
        const g = gradeSubmission(t, sub);
        rows.push({
          Test: t.title,
          Code: t.testCode,
          Subject: t.subject,
          Student: st ? displayName(st.username) : "Removed student",
          Username: st?.username ?? "",
          Status: sub.status === "released" ? "Released" : "To mark",
          "Mark %": sub.status === "released" ? shownPercent(g.percent) : "",
          Grade: sub.status === "released" ? g.letter : "",
          "Handed in": sub.submittedAt ? sub.submittedAt.slice(0, 16).replace("T", " ") : "",
        });
      }
    }
    if (!rows.length) return toast("No results yet in the selected tests.", "info");
    downloadCsv(rows, "test-results");
    toast(`Downloaded ${plural(rows.length, "result")} from ${plural(chosen.length, "test")}.`, "success");
  }

  function startChase() {
    if (staff) return;
    const list = chaseSteps(db, live, now);
    if (!list.length) return toast(drafts.length === chosen.length ? "These are drafts, so nobody can hand them in yet." : "Everyone has handed these in.", drafts.length === chosen.length ? "info" : "success");
    setSteps(list);
  }

  const actions: BulkAction[] = [
    ...(drafts.length ? [{ id: "publish", label: drafts.length === chosen.length ? "Publish" : `Publish ${plural(drafts.length, "draft")}`, run: () => setAsk("publish") }] : []),
    ...(pending.length && mayMark ? [{ id: "release", label: "Release results", run: () => setAsk("release") }] : []),
    ...(live.length ? [{ id: "extend", label: "One more day", run: () => setAsk("extend") }] : []),
    { id: "close-at", label: "Change close time", run: () => setAsk("close-at") },
    ...(live.length && !staff ? [{ id: "chase", label: "Message who hasn't sat it", run: startChase }] : []),
    { id: "cohort", label: "Set cohort", run: () => setAsk("cohort") },
    ...(running.length ? [{ id: "close", label: "Close now", run: () => setAsk("close") }] : []),
    { id: "duplicate", label: "Duplicate", run: () => setAsk("duplicate") },
    ...(staff ? [] : [{ id: "export", label: "Download spreadsheet", run: exportResults }]),
    ...(live.length ? [{ id: "draft", label: "Back to draft", run: () => setAsk("draft") }] : []),
    ...(staff ? [] : [{ id: "delete", label: "Delete", danger: true, run: () => setAsk("delete") }]),
  ];
  if (actions[0] && !actions[0].danger) actions[0] = { ...actions[0], primary: true };

  // Duplicate: a copy of the test (questions and answers) as a hidden draft, opened to edit.
  const [copying, setCopying] = useState<string | null>(null);
  async function duplicate(id: string) {
    setCopying(id);
    try {
      const copy = await store.duplicateTest(id);
      router.push(`/admin/tests/${copy}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : "The copy didn't save. Try again.", "error");
      setCopying(null);
    }
  }

  // One tap, one test: a double click used to make two "Untitled test" drafts.
  const creating = useRef(false);
  function createTest() {
    if (creating.current) return;
    creating.current = true;
    const now = Date.now();
    const code = `NEW-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const id = store.addTest({
      title: "Untitled test",
      subject: "General",
      subjectId: null,
      classId: null,
      durationMinutes: 30,
      uploadMinutes: 0,
      cohortId: cohortId ?? null,
      opensAt: new Date(now).toISOString(),
      closesAt: new Date(now + 7 * 86_400_000).toISOString(),
      testCode: code,
      // A new test is a draft: students see nothing until Hamza presses Publish.
      status: "draft",
    });
    router.push(`/admin/tests/${id}`);
  }

  // From one PDF: pages up, questions, marks, topics and time read from it, a draft test opened to check and publish.
  const pdfRef = useRef<HTMLInputElement>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  async function fromPdf(file: File) {
    if (creating.current) return;
    creating.current = true;
    setPdfBusy(true);
    try {
      const nothing: PaperRead = { parts: [], choices: [], problems: [], topics: [] };
      const [pages, read] = await Promise.all([uploadPdfPages(file), readPaperFile(file, {}).catch(() => nothing)]);
      const marks = marksOf(read), ok = marks >= 1 && marks <= 100;
      const subject = db.subjects.find((x) => read.about?.subject && x.name.startsWith(read.about.subject));
      const now = Date.now();
      const id = store.addTest({
        title: file.name.replace(/\.pdf$/i, "").replace(/[_\s]+/g, " ").trim() || "Untitled test",
        subject: subject?.name ?? "General",
        subjectId: subject?.id ?? null,
        // The level printed on the paper, so an AS test never opens for IGCSE students.
        classId: (read.about?.level && db.classes.find((c) => levelOf(c) === read.about?.level)?.id) || null,
        durationMinutes: read.about?.minutes ?? 30,
        // Written on paper: 5 minutes to photograph and hand in.
        uploadMinutes: 5,
        cohortId: cohortId ?? null,
        opensAt: new Date(now).toISOString(),
        closesAt: new Date(now + 7 * 86_400_000).toISOString(),
        testCode: `PDF-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
        status: "draft",
      });
      await store.testSaved(id);
      if (!store.getSnapshot().tests.some((t) => t.id === id)) throw new Error("The test didn't save. Try again.");
      store.addQuestion(id, { type: "photo", prompt: "", topic: "General", marks: ok ? marks : 1, attachments: pages } as Parameters<typeof store.addQuestion>[1], { bank: false });
      const key = pages[0] && fileKey(pages[0]);
      if (ok && key) await saveParts(key, read).catch(() => toast("The question list didn't save. It is read again when the first paper is marked.", "info"));
      if (ok && !read.problems.length) toast(`${read.parts.length} question parts, ${marks} marks${read.about?.minutes ? `, ${read.about.minutes} minutes` : ""}. Check it, then publish.`, "success");
      else toast(ok ? `Check the question list: ${read.problems[0]}` : "I couldn't read the marks in this PDF. Open question 1 and set them before you publish.", "error");
      router.push(`/admin/tests/${id}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : "That PDF didn't upload. Try again.", "error");
    } finally {
      creating.current = false;
      setPdfBusy(false);
    }
  }

  // From past papers: a draft test, questions and answers in, opened to check and publish.
  const [papersOpen, setPapersOpen] = useState(false);
  async function fromPapers(b: PastPaperBuild) {
    // Students see this title: the level, then up to two topics in plain words ("AS Economics: Elasticity and Demand").
    const topic =
      b.topicNames.length > 2 ? "mixed topics" : b.topicNames.length === 2 ? `${b.topicNames[0]} and ${b.topicNames[1]}` : (b.topicNames[0] ?? "Past papers");
    const cls = db.classes.find((c) => c.id === b.classId);
    const level = cls ? levelOf(cls) : null;
    const id = store.addTest({
      title: `${level ? `${LEVEL_LABEL[level]} ` : ""}${b.subjectName.replace(/ Studies$/, "")}: ${topic}`,
      subject: b.subjectName,
      subjectId: b.subjectId,
      classId: b.classId,
      durationMinutes: testMinutes(b.questions),
      // Written answers are photographed: a few minutes after the writing time.
      uploadMinutes: b.questions.some((q) => q.kind === "written") ? 5 : 0,
      cohortId: b.cohortId,
      opensAt: b.opensAt,
      closesAt: b.closesAt,
      testCode: `PP-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      status: "draft",
    });
    // Questions only once the test row is saved (they point at it).
    await store.testSaved(id);
    if (!store.getSnapshot().tests.some((t) => t.id === id)) {
      setPapersOpen(false);
      toast("The test didn't save. Try again.", "error");
      return;
    }
    for (const q of b.questions) store.addQuestion(id, questionFromBuilt(q), { bank: false });
    setPapersOpen(false);
    router.push(`/admin/tests/${id}`);
  }


  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8">
      <PageHeader
        title="Tests"
        subtitle={`${tests.length} ${tests.length === 1 ? "test" : "tests"}`}
        actions={
          <>
            <Button variant="secondary" onClick={() => setPapersOpen(true)}><Icon.Layers className="h-4 w-4" /> From past papers</Button>
            <Button variant="secondary" onClick={createTest}><Icon.Plus className="h-4 w-4" /> New test</Button>
            <input ref={pdfRef} type="file" accept="application/pdf" className="sr-only" tabIndex={-1} aria-label="Test PDF" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void fromPdf(f); }} />
            <Button loading={pdfBusy} onClick={() => pdfRef.current?.click()}>{pdfBusy ? "Reading the PDF" : "Upload a PDF"}</Button>
          </>
        }
      />

      {/* Admins land here, so this is where what-needs-chasing lives. */}


      <ArchiveTabs
        view={view}
        onChange={(v) => { setView(v); sel.clear(); }}
        currentLabel="Current"
        currentCount={db.tests.length - archived.size}
        archiveCount={archived.size}
      />

      <div className="mb-4 space-y-2">
        {/* Find last month's test by its title or code. */}
        <div className="max-w-sm"><Input compact type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search title or code" aria-label="Search tests" /></div>
        <FilterChips
          label="Subject"
          options={subjects.map((s) => ({ value: s, label: s }))}
          selected={subjectFilter}
          onChange={setSubjects}
        />
        <FilterChips
          label="Status"
          options={[
            { value: "active", label: "Active" },
            { value: "closed", label: "Closed" },
            { value: "draft", label: "Draft" },
          ]}
          selected={statuses}
          onChange={setStatuses}
        />
      </div>

      {tests.length === 0 ? (
        <EmptyState
          icon={<Icon.Doc />}
          title="No tests match"
          message="Adjust your filters, or create a new test to get started."
          action={<Button onClick={createTest}><Icon.Plus className="h-4 w-4" /> New test</Button>}
        />
      ) : (
        <>
        <div role="group" aria-label="Tests" onKeyDown={sel.listKeyDown}>
        <SelectAll sel={sel} noun="test" />
        <Card className="divide-y divide-hairline overflow-hidden p-0">
          {tests.map((t) => {
            const stats = statsById.get(t.id) ?? testStats(db, t);
            const cohort = cohortById(db, t.cohortId);
            const who = cohort ? <CohortTag color={cohort.color} name={cohort.name} className="text-xs" /> : <span className="text-xs text-ink-3">All cohorts</span>;
            const closing = t.status !== "draft" && now >= +new Date(t.opensAt) ? `${liveStatus(t, now) === "closed" ? "Closed" : "Closes"} ${formatWhen(t.closesAt)}` : "";
            const line = [closing, figures(stats, t.status === "draft")].filter(Boolean).join(", ").replace(/^n/, "N");
            return (
              <div key={t.id} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-3 px-4 py-4 transition-colors duration-150 hover:bg-white/[0.018] sm:px-5 lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:gap-x-5 xl:grid-cols-[auto_minmax(0,1fr)_19rem_auto] xl:items-center tab-tall:grid-cols-[auto_minmax(0,1fr)_auto] tab-tall:gap-x-4 tab-tall:py-3.5">
                    <span className="pt-0.5 xl:pt-0">
                      <RowCheck id={t.id} checked={sel.isSelected(t.id)} onToggle={sel.toggle} label={`Select ${t.title}`} />
                    </span>
                    <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Pill>{t.testCode}</Pill>
                      {/* Published for later: not "Active" until students can actually sit it. */}
                      {liveStatus(t, now) === "active" && now < +new Date(t.opensAt) ? (
                        <Badge tone="neutral">Opens {formatWhen(t.opensAt)}</Badge>
                      ) : (
                        <Badge tone={STATUS_TONE[liveStatus(t, now)]} className="capitalize">{liveStatus(t, now)}</Badge>
                      )}
                      {/* Tablet held tall: who it is for sits up here, so the line under the title stays one line. */}
                      <span className="hidden tab-tall:contents">{who}</span>
                    </div>
                    <h3 className="mt-1.5 text-base font-semibold tracking-[-0.01em] text-ink">
                      <Link href={`/admin/tests/${t.id}`} className="relative underline-offset-4 hover:underline any-pointer-coarse:before:absolute any-pointer-coarse:before:inset-x-0 any-pointer-coarse:before:-inset-y-3 any-pointer-coarse:before:content-['']">{t.title}</Link>
                    </h3>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm tabular-nums text-ink-3">
                      {/* The level, so the AS and O Level versions of a test tell apart. */}
                      <span>{db.classes.find((c) => c.id === t.classId)?.name ?? "All levels"}</span>
                      <span>·</span>
                      <span>{t.subject}</span>
                      <span>·</span>
                      <span>{t.questions.length} {t.questions.length === 1 ? "question" : "questions"}</span>
                      <span>·</span>
                      <span>{t.durationMinutes} min</span>
                      {closing && (
                        <>
                          <span className="tab-tall:hidden">·</span>
                          <span className="tab-tall:hidden">{closing}</span>
                        </>
                      )}
                      <span className="contents tab-tall:hidden">{who}</span>
                    </p>
                    {/* Tablet held tall: the closing time and the three figures as one line of words, so twice as many tests fit. */}
                    {line && <p className="mt-0.5 hidden text-sm tabular-nums text-ink-2 tab-tall:block">{line}</p>}
                    </div>

                <div className="col-span-2 grid grid-cols-3 gap-2 border-t border-hairline pt-3 lg:col-span-1 lg:col-start-2 lg:max-w-md lg:self-center lg:border-0 lg:pt-0 xl:col-start-auto xl:max-w-none tab-tall:hidden">
                  <Stat label="Handed in" value={String(stats.submissionCount)} />
                  {stats.averagePercent != null ? (
                    <Stat label="Average" value={`${Math.round(stats.averagePercent)}%`} />
                  ) : (
                    <Stat
                      label={stats.pendingCount > 0 ? "To mark" : "Average"}
                      value={stats.pendingCount > 0 ? String(stats.pendingCount) : stats.submissionCount > 0 ? "All marked" : "None yet"}
                    />
                  )}
                  <Stat label="Completion" value={`${stats.completionPercent}%`} />
                </div>

                  <div className="col-span-2 flex items-center justify-end gap-1.5 lg:col-span-1 tab-tall:col-span-1 tab-tall:self-start">
                    <Link href={`/admin/tests/${t.id}`} className={buttonClasses({ variant: "secondary", size: "sm" })}>
                      <Icon.Edit className="h-4 w-4" /> Edit
                    </Link>
                    <RowMenu
                      label={`More for ${t.title}`}
                      items={[
                        {
                          label: copying === t.id ? "Copying" : "Duplicate",
                          disabled: copying !== null,
                          title: "Make a copy to edit: same questions and answers, as a hidden draft",
                          onSelect: () => void duplicate(t.id),
                        },
                        ...(staff ? [] : [{ label: "Delete", danger: true, onSelect: () => askDelete(t) }]),
                      ]}
                    />
                  </div>
              </div>
            );
          })}
        </Card>
        </div>
        </>
      )}

      <BulkBar count={sel.count} onClear={sel.clear} actions={actions} />

      <PastPaperSheet open={papersOpen} onClose={() => setPapersOpen(false)} mode="test" defaultCohortId={cohortId ?? null} onBuilt={(b) => void fromPapers(b)} />

      {/* Every bulk change is confirmed, says how many, and can be undone where the store allows. */}
      <ConfirmBulk
        open={ask === "publish"}
        onClose={() => setAsk(null)}
        title={`Publish ${plural(drafts.length, "draft")}?`}
        description="Students in each test's cohort, level and subject see it at its opening time and get a notice."
        confirmLabel="Publish"
        ack={wideDrafts.length ? `I've checked who ${wideDrafts.length === 1 ? "it goes" : "they go"} to.` : undefined}
        onConfirm={runPublish}
      >
        <NameList names={drafts.map((t) => t.title)} />
        {wideDrafts.map((t) => (
          <p key={t.id} className="rounded-field border border-warning/30 bg-warning-soft px-3 py-2 text-warning">
            {wideLine(db, t, `"${t.title}"`)} Is that right? If not, open it and pick the class and subject first.
          </p>
        ))}
        {drafts.some((t) => publishProblem(t)) && (
          <p>{plural(drafts.filter((t) => publishProblem(t)).length, "draft")} can&apos;t go live yet and will be left as drafts: {drafts.filter((t) => publishProblem(t)).map((t) => `${t.title} (${publishProblem(t)})`).join(", ")}.</p>
        )}
        {chosen.length > drafts.length && <p>{plural(chosen.length - drafts.length, "test")} already published {chosen.length - drafts.length === 1 ? "is" : "are"} left as {chosen.length - drafts.length === 1 ? "it is" : "they are"}.</p>}
      </ConfirmBulk>

      <ConfirmBulk
        open={ask === "draft"}
        onClose={() => setAsk(null)}
        title={`Move ${plural(live.length, "test")} back to draft?`}
        description="Students stop seeing them until you publish again."
        confirmLabel="Back to draft"
        disabled={sitting.loading}
        onConfirm={runDraft}
      >
        <NameList names={live.map((t) => t.title)} />
        {live.some((t) => handedIn(t.id) > 0) && <p>Tests students have already handed in stay published, so their results are safe.</p>}
        {sitting.loading && <p>Checking who is sitting {live.length === 1 ? "it" : "them"} right now…</p>}
        {sittingAll.length > 0 && (
          <p className="font-semibold text-warning">
            {sittingLine(sittingAll, live.length === 1 ? "it" : "one of these")} {live.length === 1 ? "It stays" : "Those stay"} published, so nobody loses their paper halfway through.
          </p>
        )}
      </ConfirmBulk>

      <ConfirmBulk
        open={ask === "extend"}
        onClose={() => setAsk(null)}
        title={`Give ${plural(live.length, "test")} one more day?`}
        description="Each closes a day after its close time, or a day from now if it has already closed (it opens again)."
        confirmLabel="Give one more day"
        onConfirm={runExtend}
      >
        <NameList names={live.map((t) => t.title)} />
        {drafts.length > 0 && <p>{plural(drafts.length, "draft")} {drafts.length === 1 ? "is" : "are"} left out: change a draft&apos;s dates with Change close time.</p>}
      </ConfirmBulk>

      <ConfirmBulk
        open={ask === "close-at"}
        onClose={() => setAsk(null)}
        title={`New close time for ${plural(chosen.length, "test")}`}
        description="Pakistan time. A closed test opens again until then."
        confirmLabel="Change close time"
        disabled={!bulkCloseIso || !!bulkCloseProblem}
        onConfirm={runCloseAt}
      >
        <input
          type="datetime-local"
          value={bulkClose}
          onChange={(e) => setBulkClose(e.target.value)}
          className="h-12 w-full rounded-field border border-field bg-surface px-3.5 text-base tabular-nums text-ink transition-colors hover:border-ink-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          aria-label="New close time (Pakistan time)"
          aria-invalid={!!bulkCloseProblem}
        />
        {bulkCloseProblem && <p role="alert" className="font-medium text-error">{bulkCloseProblem}</p>}
        <NameList names={names} />
      </ConfirmBulk>

      <ConfirmBulk
        open={ask === "close"}
        onClose={() => setAsk(null)}
        title={`Close ${plural(running.length, "test")} now?`}
        description="Students who haven't handed in won't be able to any more."
        confirmLabel="Close now"
        onConfirm={runClose}
      >
        <NameList names={running.map((t) => t.title)} />
        <p>You can undo this straight after, or give one more day later.</p>
      </ConfirmBulk>

      <ConfirmBulk
        open={ask === "release"}
        onClose={() => setAsk(null)}
        title={pendingCount ? `Release ${plural(pendingCount, "result")}?` : "Nothing is ready to release"}
        description={pendingCount ? "Each student sees their mark and feedback straight away and gets a notice. This can't be taken back from here." : undefined}
        confirmLabel="Release"
        disabled={pendingCount === 0}
        onConfirm={runRelease}
      >
        <NameList names={pending.map((t) => t.title)} />
        {unmarkedCount > 0 && <p>{plural(unmarkedCount, "paper")} not fully marked yet {unmarkedCount === 1 ? "stays" : "stay"} back. Mark {unmarkedCount === 1 ? "it" : "them"} first.</p>}
        {pending.some((t) => liveStatus(t, now) === "active") && <p>Tests still open are skipped: results go out once a test has closed.</p>}
      </ConfirmBulk>

      <ConfirmBulk
        open={ask === "cohort"}
        onClose={() => setAsk(null)}
        title={`Set the cohort for ${plural(chosen.length, "test")}`}
        description="Published tests appear for that cohort's students straight away."
        confirmLabel="Set cohort"
        disabled={!bulkCohort}
        onConfirm={runCohort}
      >
        <Select label="Cohort" value={bulkCohort} onChange={(e) => setBulkCohort(e.target.value)}>
          <option value="">Choose…</option>
          <option value="all">All cohorts</option>
          {db.cohorts.filter((c) => c.active).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        <NameList names={names} />
      </ConfirmBulk>

      <ConfirmBulk
        open={ask === "duplicate"}
        onClose={() => setAsk(null)}
        title={`Copy ${plural(chosen.length, "test")}?`}
        description="Each copy has the same questions and answers, as a hidden draft. Students see nothing until you publish it."
        confirmLabel="Make copies"
        onConfirm={runDuplicate}
      >
        <NameList names={names} />
      </ConfirmBulk>

      <ConfirmBulk
        open={ask === "delete"}
        onClose={() => setAsk(null)}
        title={`Delete ${plural(chosen.length, "test")}?`}
        description={resultsLost ? `Their ${plural(resultsLost, "handed in paper")} and results go too. This cannot be undone.` : "This cannot be undone."}
        confirmLabel={`Delete ${plural(chosen.length, "test")}`}
        danger
        disabled={sitting.loading}
        ack={
          resultsLost || sittingAll.length
            ? [
                resultsLost ? `I understand ${plural(resultsLost, "student result")} will be deleted for good.` : "",
                sittingAll.length ? `I understand the ${sittingAll.length === 1 ? "student" : `${sittingAll.length} students`} sitting it now will lose their work.` : "",
              ].filter(Boolean).join(" ")
            : undefined
        }
        onConfirm={runDelete}
      >
        <NameList names={names} />
        {sitting.loading && <p>Checking who is sitting {chosen.length === 1 ? "it" : "them"} right now…</p>}
        {sittingAll.length > 0 && <p className="font-semibold text-error">{sittingLine(sittingAll, chosen.length === 1 ? "this" : "one of these")}</p>}
        {live.length > 0 && <p>Students who could see {live.length === 1 ? "it" : "them"} are told the test was cancelled.</p>}
      </ConfirmBulk>

      <OneByOne onClose={() => setSteps(null)} title="Message who hasn't sat it" steps={steps} />

      {/* Papers handed in: keep them by hiding the test. Delete for good is one quiet step further. */}
      <ConfirmBulk
        open={!!target && deleteStep === "hide"}
        onClose={() => setDeleteId(null)}
        title="Hide this test instead?"
        description={target ? `${plural(handedIn(target.id), "student")} handed in "${target.title}". Hiding keeps every paper and mark. Students stop seeing it until you publish it again.` : undefined}
        confirmLabel="Hide from students"
        disabled={sitting.loading || (!!target && sittingIds(target.id).length > 0)}
        onConfirm={hideOne}
      >
        {sitting.loading && <p>Checking who is sitting it right now…</p>}
        {target && sittingIds(target.id).length > 0 && (
          <p className="font-semibold text-warning">{sittingLine(sittingIds(target.id), "this")} Hide it once they have handed in.</p>
        )}
        <button
          type="button"
          onClick={() => target && setDeleteId(target.id, "delete")}
          className="min-h-11 text-sm font-semibold text-ink-3 underline underline-offset-4 transition-colors hover:text-error"
        >
          Delete it for good instead
        </button>
      </ConfirmBulk>

      {/* The same confirm as the bulk Delete: a tick box whenever results or a sitting student would be lost. */}
      <ConfirmBulk
        open={!!target && deleteStep === "delete"}
        onClose={() => setDeleteId(null)}
        title="Delete this test?"
        description={target && handedIn(target.id) ? `Its ${plural(handedIn(target.id), "handed in paper")} and results go too. This cannot be undone.` : "This cannot be undone."}
        confirmLabel="Delete test"
        danger
        disabled={sitting.loading}
        ack={
          target && (handedIn(target.id) || sittingIds(target.id).length)
            ? [
                handedIn(target.id) ? `I understand ${plural(handedIn(target.id), "student result")} will be deleted for good.` : "",
                sittingIds(target.id).length ? `I understand the ${sittingIds(target.id).length === 1 ? "student" : `${sittingIds(target.id).length} students`} sitting it now will lose their work.` : "",
              ].filter(Boolean).join(" ")
            : undefined
        }
        onConfirm={deleteOne}
      >
        {target && <NameList names={[target.title]} />}
        {sitting.loading && <p>Checking who is sitting it right now…</p>}
        {target && sittingIds(target.id).length > 0 && <p className="font-semibold text-error">{sittingLine(sittingIds(target.id), "this")}</p>}
        {target && target.status !== "draft" && <p>Students who could see it are told the test was cancelled.</p>}
      </ConfirmBulk>
    </div>
  );
}

/** The row's figures in words: "4 handed in, average 62%, 80% complete". Nothing for a draft nobody has sat. */
function figures(s: ReturnType<typeof testStats>, draft: boolean) {
  if (!s.submissionCount) return draft ? "" : "none handed in yet";
  const marks = s.averagePercent != null ? `average ${Math.round(s.averagePercent)}%` : s.pendingCount > 0 ? `${s.pendingCount} to mark` : "all marked";
  return `${s.submissionCount} handed in, ${marks}, ${s.completionPercent}% complete`;
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="xl:text-right">
      <p className="text-base font-semibold tabular-nums text-ink">{value}</p>
      <p className="text-xs text-ink-3">{label}</p>
    </div>
  );
}
