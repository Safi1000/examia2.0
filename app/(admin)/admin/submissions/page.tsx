"use client";

import { useMemo, useState, useEffect } from "react";
import Link from "next/link";
import { useDatabase, useStore } from "@/lib/data/store";
import { useAdminFilter, useStickyFilter } from "@/lib/admin-filter";
import { archivedCohortIds, cohortById, inLateWindow, isArchivedSubmission, isAwaitingMarking, studentById } from "@/lib/data/selectors";
import { displayName } from "@/lib/display-name";
import { ArchiveTabs, archiveFromUrl, type ArchiveView } from "@/components/admin/ArchiveTabs";
import { useToast } from "@/components/toast";
import { stickyHead, tableBox } from "@/components/admin/surface";
import { RowMenu } from "@/components/admin/RowMenu";
import { PageHeader } from "@/components/admin/PageHeader";
import { Card, Button, Badge, CohortDot, EmptyState, Icon, TableScroll, Table, Th, Td, Modal, filterField } from "@/components/ui";
import { FilterChips } from "@/components/admin/FilterChips";
import { BulkBar, ConfirmBulk, OneByOne, RowCheck, SelectAll, chaseSteps, downloadCsv, plural, type BulkAction, type Step } from "@/components/admin/BulkBar";
import { useSelection } from "@/lib/use-selection";
import { useNow } from "@/hooks/useNow";
import { useTablet } from "@/hooks/useTablet";
import { cn } from "@/lib/cn";
import { buttonClasses } from "@/components/ui/Button";
import { gradeSubmission, isAllMcq } from "@/lib/grading";
import { isFullyGraded } from "@/lib/scoring";
import { formatTimestamp } from "@/lib/time";
import { shownPercent } from "@/lib/performance";
import { useIsStaff } from "@/lib/staff";
import { needsHamza } from "@/lib/class-brief";
import type { Submission, Test } from "@/types";

/**
 * Where a paper stands, beyond released or not: a fully marked paper waiting
 * to be released (or part marked) no longer looks untouched, and a released
 * paper with a question still unmarked is flagged so it can never hide.
 */
function markState(test: Test, sub: Submission) {
  const full = isFullyGraded(test, sub);
  if (sub.status === "released") return { kind: "released" as const, missing: !full };
  if (full) return { kind: "marked" as const, missing: false };
  const byHand = test.questions.filter((q) => q.type !== "mcq");
  const done = byHand.filter((q) => typeof sub.answers.find((a) => a.questionId === q.id)?.marksAwarded === "number").length;
  return done > 0 ? { kind: "part" as const, missing: false, done, of: byHand.length } : { kind: "waiting" as const, missing: false };
}

export default function SubmissionsPage() {
  const db = useDatabase();
  const tablet = useTablet();
  const store = useStore();
  const { toast } = useToast();
  const { cohortId } = useAdminFilter();
  // Staff have no ticks or bulk bar, so their table has no empty tick column either.
  const staff = useIsStaff();

  const [subjectFilter, setSubjects] = useStickyFilter("submissions.subject");
  const [classFilter, setClasses] = useStickyFilter("submissions.class");
  const [statuses, setStatuses] = useStickyFilter("submissions.status");
  const [bulkOpen, setBulkOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [ask, setAsk] = useState<null | "release" | "delete">(null);
  const [steps, setSteps] = useState<{ title: string; label: string; noun: string; list: Step[] } | null>(null);
  // One student or one test, typed: finding a paper without scrolling the list.
  const [search, setSearch] = useState("");
  const nowMs = useNow();

  // Subjects that actually have submissions — filtering by an empty one is a
  // dead end the chips shouldn't offer.
  const subjects = useMemo(() => {
    const withSubs = new Set(db.submissions.map((s) => s.testId));
    return Array.from(new Set(db.tests.filter((t) => withSubs.has(t.id)).map((t) => t.subject))).sort();
  }, [db.tests, db.submissions]);

  // Work for switched-off cohorts lives in the archive.
  const [view, setView] = useState<ArchiveView>("current");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (archiveFromUrl()) setView("archive");
  }, []);
  const archived = useMemo(() => {
    const off = archivedCohortIds(db);
    return new Set(db.submissions.filter((s) => isArchivedSubmission(db, s, off)).map((s) => s.id));
  }, [db]);

  // Papers still to mark: the same rule (and number) as "To mark" on Today, whatever the chips below show.
  // The paper that has waited longest, for "Mark next".
  const nextToMark = useMemo(() => {
    const off = archivedCohortIds(db);
    return db.submissions
      .filter((s) => isAwaitingMarking(db, s, off) && (!cohortId || studentById(db, s.studentId)?.cohortId === cohortId))
      .sort((a, b) => +new Date(a.submittedAt ?? 0) - +new Date(b.submittedAt ?? 0))[0];
  }, [db, cohortId]);
  const toMarkCount = useMemo(() => {
    const off = archivedCohortIds(db);
    return db.submissions.filter((s) => isAwaitingMarking(db, s, off) && (!cohortId || studentById(db, s.studentId)?.cohortId === cohortId)).length;
  }, [db, cohortId]);

  // Lookups as maps (not a search per row), and 50 rows at a time.
  const [limit, setLimit] = useState(50);
  const rows = useMemo(() => {
    const testsById = new Map(db.tests.map((t) => [t.id, t]));
    const studentsById = new Map(db.students.map((st) => [st.id, st]));
    return db.submissions
      .filter((sub) => (view === "archive") === archived.has(sub.id))
      .map((sub) => ({ sub, test: testsById.get(sub.testId) ?? null, student: studentsById.get(sub.studentId) ?? null }))
      .filter((r): r is { sub: typeof r.sub; test: NonNullable<typeof r.test>; student: typeof r.student } => r.test !== null)
      .filter((r) => (cohortId ? r.student?.cohortId === cohortId : true))
      .filter((r) => (subjectFilter.length === 0 ? true : subjectFilter.includes(r.test.subject)))
      .filter((r) => (classFilter.length === 0 ? true : r.student?.classIds.some((c) => classFilter.includes(c)) ?? false))
      .filter((r) => (statuses.length === 0 ? true : statuses.includes(r.sub.status)))
      .filter((r) => {
        const needle = search.trim().toLowerCase();
        if (!needle) return true;
        const who = r.student ? `${r.student.username} ${displayName(r.student.username)}`.toLowerCase() : "";
        return who.includes(needle) || r.test.title.toLowerCase().includes(needle);
      })
      // Worked out once per row here, not several times per row on every render.
      .map((r) => ({ ...r, grade: gradeSubmission(r.test, r.sub), lateWindow: inLateWindow(db, r.sub), state: markState(r.test, r.sub) }))
      // Anything still needing a grade floats to the top; released work sinks.
      .sort(
        (a, b) =>
          (a.sub.status === "released" ? 1 : 0) - (b.sub.status === "released" ? 1 : 0) ||
          // Waiting papers oldest first (the order "Next" follows inside marking); marked ones newest first.
          (a.sub.status === "released" ? -1 : 1) * (+new Date(a.sub.submittedAt ?? 0) - +new Date(b.sub.submittedAt ?? 0)),
      );
  }, [db, cohortId, subjectFilter, classFilter, statuses, view, archived, search]);

  // Bulk release covers exactly what the filters are showing: every awaiting
  // submission on an all-MCQ test, which needs no human marking.
  const releasable = rows.filter((r) => r.sub.status === "submitted" && isAllMcq(r.test));

  // Ticked rows: only ever ones the filters show (a filter change drops hidden ones).
  const ids = useMemo(() => rows.map((r) => r.sub.id), [rows]);
  const sel = useSelection(ids);
  const chosenRows = rows.filter((r) => sel.isSelected(r.sub.id));
  // Only fully marked papers that haven't gone out yet. Unmarked written
  // work would reach students as zeros; released ones would notify twice.
  const ready = chosenRows.filter((r) => r.sub.status === "submitted" && isFullyGraded(r.test, r.sub));
  const toMark = chosenRows.filter((r) => r.sub.status === "submitted");
  const chosenTests = [...new Map(chosenRows.map((r) => [r.test.id, r.test])).values()];

  function markSteps() {
    setSteps({
      title: `Mark ${plural(toMark.length, "paper")}`,
      label: "Open paper",
      noun: "paper",
      list: toMark.map((r) => ({
        id: r.sub.id,
        name: r.student ? displayName(r.student.username) : "Removed student",
        detail: r.test.title,
        href: `/admin/grading/${r.sub.id}`,
      })),
    });
  }

  function chase() {
    const list = chaseSteps(db, chosenTests, nowMs);
    if (!list.length) return toast("Everyone has handed these in.", "success");
    setSteps({ title: "Message who hasn't handed in", label: "Open WhatsApp", noun: "chat", list });
  }

  function exportRows() {
    downloadCsv(
      chosenRows.map(({ sub, test, student, grade, lateWindow }) => ({
        Student: student ? displayName(student.username) : "Removed student",
        Username: student?.username ?? "",
        Test: test.title,
        Subject: test.subject,
        Status: sub.status === "released" ? "Released" : "To mark",
        Marks: sub.status === "released" ? grade.awarded : "",
        "Out of": sub.status === "released" ? grade.total : "",
        "Mark %": sub.status === "released" ? shownPercent(grade.percent) : "",
        Grade: sub.status === "released" ? grade.letter : "",
        Late: sub.late ? (lateWindow ? "Late window" : "Yes") : "No",
        // Pakistan time, like the rest of the portal (the stored time is UTC).
        "Handed in": sub.submittedAt ? new Date(sub.submittedAt).toLocaleString("sv-SE", { timeZone: "Asia/Karachi" }).slice(0, 16) : "",
      })),
      "papers",
    );
    toast(`Downloaded ${plural(chosenRows.length, "paper")}.`, "success");
  }

  function runDelete() {
    const n = chosenRows.length;
    chosenRows.forEach((r) => store.deleteSubmission(r.sub.id));
    setAsk(null);
    sel.clear();
    toast(`${plural(n, "paper")} deleted.`, "success");
  }

  const actions: BulkAction[] = [
    ...(toMark.length ? [{ id: "mark", label: `Mark ${plural(toMark.length, "paper")}`, run: markSteps }] : []),
    {
      id: "release",
      label: "Release results",
      run: () => (ready.length ? setAsk("release") : toast("Nothing to release: the ticked papers aren't fully marked yet, or are already released.", "info")),
    },
    { id: "chase", label: "Message who hasn't handed in", run: chase },
    { id: "export", label: "Download spreadsheet", run: exportRows },
    { id: "delete", label: "Delete", danger: true, run: () => setAsk("delete") },
  ];
  actions[0] = { ...actions[0], primary: true };

  /**
   * Releases each paper. A test that is still open refuses every paper, so
   * after its first refusal the rest of that test are skipped: one message,
   * not one per script.
   */
  function releaseMany(list: typeof rows): number {
    const refused = new Set<string>();
    let out = 0, held = 0;
    for (const r of list) {
      // The assistant's unusual papers go out one by one, after Hamza has looked.
      if (staff && needsHamza(db, r.test, r.sub)) {
        held++;
        continue;
      }
      if (refused.has(r.test.id)) continue;
      if (store.releaseSubmission(r.sub.id)) out++;
      else refused.add(r.test.id);
    }
    if (held) toast(`${plural(held, "paper")} far from the usual mark. Open and send to Hamza.`, "info");
    return out;
  }

  if (db.tests.length === 0) {
    return (
      <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8">
        <PageHeader title="Marking" />
        <EmptyState icon={<Icon.Inbox />} title="No tests yet" message="Papers show here to mark once students hand in a test." />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8">
      <PageHeader
        title="Marking"
        subtitle={`${rows.length} paper${rows.length === 1 ? "" : "s"} shown · ${toMarkCount} to mark`}
        actions={
          releasable.length > 0 || nextToMark ? (
            <>
              {releasable.length > 0 && (
                <Button variant={nextToMark ? "secondary" : "primary"} onClick={() => setBulkOpen(true)}>
                  <Icon.Check className="h-4 w-4" /> Release all (MCQ)
                </Button>
              )}
              {nextToMark && (
                <Link href={`/admin/grading/${nextToMark.id}`} className={buttonClasses()}>
                  Mark next ({toMarkCount}) <Icon.ChevronRight className="h-4 w-4" />
                </Link>
              )}
            </>
          ) : undefined
        }
      />

      <ArchiveTabs
        view={view}
        onChange={(v) => { setView(v); sel.clear(); }}
        currentLabel="Current"
        currentCount={db.submissions.length - archived.size}
        archiveCount={archived.size}
      />

      <div className="mb-4 space-y-2">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search student or test"
          aria-label="Search student or test"
          className={cn(filterField, "w-full sm:w-72")}
        />
        <FilterChips
          label="Subject"
          options={subjects.map((sub) => ({ value: sub, label: sub }))}
          selected={subjectFilter}
          onChange={setSubjects}
        />
        <FilterChips
          label="Level"
          options={db.classes.map((c) => ({ value: c.id, label: c.name }))}
          selected={classFilter}
          onChange={setClasses}
        />
        <FilterChips
          label="Status"
          options={[
            { value: "submitted", label: "To mark" },
            { value: "released", label: "Released" },
          ]}
          selected={statuses}
          onChange={setStatuses}
        />
      </div>


      {rows.length === 0 ? (
        <EmptyState icon={<Icon.Inbox />} title="No papers" message="Nothing matches the current filters." />
      ) : (
        <div role="group" aria-label="Papers" onKeyDown={sel.listKeyDown}>
        <span data-owner className="contents"><SelectAll sel={sel} noun="paper" /></span>
        <Card className="overflow-hidden p-0">
          <TableScroll className={tableBox}>
            <Table stickyFirst className={stickyHead}>
              <thead>
                <tr>
                  {!staff && <Th className="w-10"><span className="sr-only">Select</span></Th>}
                  <Th>Student</Th>
                  <Th>Test</Th>
                  <Th className="hidden xl:table-cell">Cohort</Th>
                  <Th className="hidden md:table-cell">Status</Th>
                  <Th className="hidden md:table-cell tab-tall:hidden">Score</Th>
                  <Th className="hidden md:table-cell">Submitted</Th>
                  <Th><span className="max-md:sr-only">Actions</span></Th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, limit).map(({ sub, test, student, grade, lateWindow, state }) => {
                  const cohort = student ? cohortById(db, student.cohortId) : null;
                  return (
                    <tr key={sub.id}>
                      {!staff && (
                        <Td>
                          <span data-owner className="contents"><RowCheck id={sub.id} checked={sel.isSelected(sub.id)} onToggle={sel.toggle} label={`Select ${student ? displayName(student.username) : "paper"}`} /></span>
                        </Td>
                      )}
                      <Td className="font-semibold">
                        {/* On a phone the actions sit off to the side: the name opens the paper too (a full fingertip tall). */}
                        <Link href={`/admin/grading/${sub.id}`} className="inline-flex items-center underline-offset-4 hover:underline pointer-coarse:min-h-11">
                          {student ? displayName(student.username) : "Removed student"}
                        </Link>
                      </Td>
                      <Td className="min-w-[8rem] text-ink-2 xl:min-w-[10rem]">
                        {/* On a phone the status and score sit here, so nothing scrolls sideways. */}
                        <Link href={`/admin/grading/${sub.id}`} className="md:pointer-events-none">{test.title}</Link>
                        <span className="block text-xs text-ink-3">{test.subject}</span>
                        <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs md:hidden">
                          {sub.status === "released" ? (
                            <span className="font-semibold tabular-nums text-ink">{shownPercent(grade.percent)}% · {grade.letter}</span>
                          ) : state.kind === "marked" ? (
                            <span className="tabular-nums text-ink-2">Marked, not released · {shownPercent(grade.percent)}%</span>
                          ) : (
                            <Badge tone="warning">{state.kind === "part" ? `Part marked (${state.done} of ${state.of})` : "To mark"}</Badge>
                          )}
                          {state.missing && <span className="font-semibold text-warning">A mark is missing</span>}
                          {sub.late && !lateWindow && <Badge tone="error" className="capitalize">late</Badge>}
                        </span>
                      </Td>
                      <Td className="hidden xl:table-cell">{cohort ? <span className="inline-flex items-center gap-1.5 text-ink-2"><CohortDot color={cohort.color} />{cohort.name}</span> : "No cohort"}</Td>
                      <Td className="hidden md:table-cell">
                        <span className="tab-tall:whitespace-nowrap">
                          {sub.status === "released" ? (
                            <Badge tone="success">Released</Badge>
                          ) : state.kind === "marked" ? (
                            <Badge tone="neutral">Marked, not released</Badge>
                          ) : (
                            <Badge tone="warning">{state.kind === "part" ? `Part marked (${state.done} of ${state.of})` : "To mark"}</Badge>
                          )}
                          {/* Held tall there is no Score column: the percent stands beside the status. */}
                          {(sub.status === "released" || state.kind === "marked") && <span className={cn("ml-2 hidden whitespace-nowrap text-sm tabular-nums tab-tall:inline", sub.status === "released" ? "font-semibold text-ink" : "text-ink-2")}>{shownPercent(grade.percent)}% {grade.letter}</span>}
                        </span>
                        {state.missing && <span className="ml-1 text-xs font-semibold text-warning">a mark is missing</span>}
                        {sub.autoSubmitted && <span className="ml-1 text-xs text-ink-3" title="Handed in by the timer when time ran out">timed out</span>}
                        {sub.late &&
                          (lateWindow ? (
                            <span className="ml-1 text-xs text-ink-3">late window</span>
                          ) : (
                            <Badge tone="error" className="ml-1 capitalize">late</Badge>
                          ))}
                      </Td>
                      <Td className="hidden whitespace-nowrap font-semibold tabular-nums md:table-cell tab-tall:hidden">{sub.status === "released" ? `${shownPercent(grade.percent)}% · ${grade.letter}` : state.kind === "marked" ? <span className="font-normal text-ink-2">{shownPercent(grade.percent)}% · {grade.letter}</span> : <span className="font-normal text-ink-3">Not yet</span>}</Td>
                      <Td className="hidden min-w-[6.5rem] tabular-nums tab-tall:min-w-[5.5rem] text-ink-2 md:table-cell xl:whitespace-nowrap">{!sub.submittedAt ? "Not yet" : tablet === "tall" ? (
                        // Two lines held tall: the date, then the time.
                        formatTimestamp(sub.submittedAt).split(", ").map((t, k, all) => <span key={t} className="block whitespace-nowrap">{t}{k < all.length - 1 && ","}</span>)
                      ) : formatTimestamp(sub.submittedAt)}</Td>
                      <Td>
                        <div className="flex items-center gap-1.5">
                          <Link href={`/admin/grading/${sub.id}`} className={cn(buttonClasses({ variant: "secondary", size: "sm" }), "max-md:hidden")}>
                            {sub.status === "released" ? "Open" : "Mark"}
                          </Link>
                          <span data-owner className="contents">
                            <RowMenu
                              label={`More for ${student ? `${displayName(student.username)}'s` : "this"} paper`}
                              items={[{ label: "Delete", danger: true, onSelect: () => setDeleteId(sub.id) }]}
                            />
                          </span>
                        </div>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          </TableScroll>
          {rows.length > limit && (
            <div className="flex justify-center border-t border-hairline p-2">
              <button type="button" onClick={() => setLimit((n) => n + 100)} className="h-11 rounded-full px-5 text-sm font-semibold text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink">
                Show more ({rows.length - limit} left)
              </button>
            </div>
          )}
        </Card>
        </div>
      )}

      <span data-owner className="contents"><BulkBar count={sel.count} onClear={sel.clear} actions={actions} /></span>

      <Modal
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        title="Release all multiple choice results?"
        description={`${releasable.length} paper${releasable.length === 1 ? "" : "s"} waiting in the current filter, already marked automatically.`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setBulkOpen(false)}>Cancel</Button>
            <Button
              onClick={() => {
                const out = releaseMany(releasable);
                setBulkOpen(false);
                if (out) toast(`${out} result${out === 1 ? "" : "s"} released.`, "success");
              }}
            >
              Release all
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-2">Every question is multiple choice and marked automatically, so results can be released in one click.</p>
      </Modal>

      <ConfirmBulk
        open={ask === "release"}
        onClose={() => setAsk(null)}
        title={`Release ${plural(ready.length, "result")}?`}
        description="Each student sees their mark and feedback straight away and gets a notice."
        confirmLabel="Release"
        onConfirm={() => {
          const out = releaseMany(ready);
          const skipped = chosenRows.length - out;
          setAsk(null);
          sel.clear();
          toast(
            out
              ? `${plural(out, "result")} released.${skipped ? ` ${skipped} not released: not fully marked, already released, or the test is still open.` : ""}`
              : "Nothing released: the test is still open.",
            out ? (skipped ? "info" : "success") : "error",
          );
        }}
      >
        {chosenRows.length > ready.length && (
          <p>
            {chosenRows.length - ready.length} of the ticked papers {chosenRows.length - ready.length === 1 ? "is" : "are"} not fully marked or already released, so {chosenRows.length - ready.length === 1 ? "it stays" : "they stay"} as {chosenRows.length - ready.length === 1 ? "it is" : "they are"}.
          </p>
        )}
      </ConfirmBulk>

      <ConfirmBulk
        open={ask === "delete"}
        onClose={() => setAsk(null)}
        title={`Delete ${plural(chosenRows.length, "paper")}?`}
        description="The students' answers, photos and marks for these papers are removed for good. This cannot be undone."
        confirmLabel={`Delete ${plural(chosenRows.length, "paper")}`}
        danger
        ack={`I understand ${plural(chosenRows.length, "student's paper", "students' papers")} will be deleted.`}
        onConfirm={runDelete}
      >
        <p className="text-ink-3">
          {chosenRows.slice(0, 6).map((r) => `${r.student ? displayName(r.student.username) : "Removed student"} (${r.test.title})`).join(", ")}
          {chosenRows.length > 6 ? ` and ${chosenRows.length - 6} more` : ""}.
        </p>
      </ConfirmBulk>

      <OneByOne onClose={() => setSteps(null)} title={steps?.title ?? ""} steps={steps?.list ?? null} openLabel={steps?.label} doneNoun={steps?.noun} />

      <Modal
        open={!!deleteId}
        onClose={() => setDeleteId(null)}
        title="Delete paper?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button>
            <Button variant="danger" onClick={() => { if (deleteId) store.deleteSubmission(deleteId); setDeleteId(null); toast("Paper deleted.", "success"); }}>Delete</Button>
          </>
        }
      >
        <p className="text-sm text-ink-2">
          {(() => {
            const sub = db.submissions.find((x) => x.id === deleteId);
            const who = db.students.find((x) => x.id === sub?.studentId)?.username;
            const what = db.tests.find((x) => x.id === sub?.testId)?.title;
            return who && what ? `This permanently removes ${displayName(who)}'s paper for ${what}.` : "This permanently removes the student's paper.";
          })()}
        </p>
      </Modal>
    </div>
  );
}
