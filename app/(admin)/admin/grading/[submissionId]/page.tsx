"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import type { Question, Submission } from "@/types";
import type { Database } from "@/lib/data/seed";
import { useDatabase, useStore } from "@/lib/data/store";
import { submissionById, studentById, testById, archivedCohortIds, isArchivedSubmission, asSeenBy, inLateWindow } from "@/lib/data/selectors";
import { useToast } from "@/components/toast";
import { HandOver } from "@/components/admin/brief/HandOver";
import { PartsModal } from "@/components/admin/brief/PartsModal";
import { partsOf, sheetState, type PaperMarks } from "@/lib/mark-data";
import { paperNow, patchHand, readStoredPaper, useMarks, type PaperRead } from "@/lib/mark-store";
import { setMarkingMenu, useMarkingMenu } from "@/lib/marking-menu";
import { AnswerPane, ChoiceList } from "@/components/admin/marking/AnswerPane";
import { CommentBox, TASK_LINE } from "@/components/admin/marking/CommentBox";
import { MarkDock, type DockItem } from "@/components/admin/marking/MarkDock";
import { QuestionPane } from "@/components/admin/marking/QuestionPane";
import { SheetTotal } from "@/components/admin/marking/SheetTotal";
import { Split } from "@/components/admin/marking/Split";
import { SaveStatus } from "@/components/admin/SaveStatus";
import { farOff, markHint, testKeys, usualRange } from "@/lib/class-brief";
import { marksOf } from "@/lib/paper-parts";
import { staffLog, useIsStaff } from "@/lib/staff";
import { useAuth } from "@/lib/auth-context";
import { Button, EmptyState, Icon, Modal } from "@/components/ui";
import { isFullyGraded } from "@/lib/scoring";
import { gradeSubmission } from "@/lib/grading";
import { displayName } from "@/lib/display-name";
import { takenTimeOf } from "@/lib/photo-time";
import { cn } from "@/lib/cn";

export default function GradingPage() {
  const params = useParams();
  const subId = String(params.submissionId);
  const db = useDatabase();
  const store = useStore();
  const { toast } = useToast();
  const router = useRouter();
  // Which question part the marks bar is on, what a phone shows, and the two small windows.
  const [picked, setPicked] = useState<string | null>(null);
  const [side, setSide] = useState<"left" | "right">("right");
  const [windowOpen, setWindowOpen] = useState<"comment" | "details" | "list" | null>(null);
  const [oneTotal, setOneTotal] = useState<ReadonlySet<string>>(new Set());
  const [stampNote, setStampNote] = useState<{ q: string; text: string } | null>(null);
  // Question lists read from the stored PDF that need a person: they didn't add up, or couldn't be read.
  const [asked, setAsked] = useState<Partial<Record<string, PaperRead | "none">>>({});
  const menuBack = useMarkingMenu();
  const staffHere = useIsStaff();
  const { session } = useAuth();
  // "Mark again" on a released result: asked in the portal's own dialog.
  const [markAgain, setMarkAgain] = useState(false);
  // Set by the first Release tap: a fast second tap (or Ctrl+Enter) must not release twice.
  const releasing = useRef<string | null>(null);
  // Each card's comment and pen strokes still in their short pause: saved before a release.
  const flushers = useRef(new Map<string, () => void>());
  const registerFlush = useCallback((key: string, fn: () => void) => {
    flushers.current.set(key, fn);
    return () => {
      flushers.current.delete(key);
    };
  }, []);

  const submission = submissionById(db, subId);
  const test = submission ? testById(db, submission.testId) : null;
  const student = submission ? studentById(db, submission.studentId) : null;
  const here = !!submission;
  // Marking by question part: each question's list, and this student's file (lib/mark-data.ts).
  const { parts: lists, hands, ready: marksReady, failed: marksFailed } = useMarks(test ? testKeys([test]) : [], submission ? [submission.studentId] : []);
  // Back to unreleased (a release held because a mark didn't save, or taken
  // back elsewhere): Release and Ctrl+Enter must work again.
  const isOut = submission?.status === "released";
  useEffect(() => {
    if (!isOut) releasing.current = null;
  }, [isOut]);
  // The pen strokes on photo answers are left out of the full load (they are
  // heavy): read here, fresh on every open (another device may have marked
  // this paper), and only once the paper itself has arrived.
  // A failed read is tried again a few times; after that the cards say so,
  // with Try again, instead of "Getting your markings…" for good.
  const [strokesFailedFor, setStrokesFailedFor] = useState<string | null>(null);
  const [strokesTry, setStrokesTry] = useState(0);
  useEffect(() => {
    if (!here) return;
    let stop = false;
    void (async () => {
      for (let i = 0; i < 3; i++) {
        if (i) await new Promise((r) => setTimeout(r, 1500 * i));
        if (stop) return;
        // An older copy already on screen is fine to mark on: no need to keep asking.
        if ((await store.loadAnnotations(subId, true)) || store.strokesReady(subId)) return;
      }
      if (!stop) setStrokesFailedFor(subId);
    })();
    return () => {
      stop = true;
    };
  }, [store, subId, here, strokesTry]);
  const retryStrokes = useCallback(() => {
    setStrokesFailedFor(null);
    setStrokesTry((n) => n + 1);
  }, []);
  // Closing or leaving the tab: the comment and strokes still in their short
  // pause go into the save queue now (which then warns before the tab closes).
  useEffect(() => {
    const flushAll = () => flushers.current.forEach((flush) => flush());
    const onHide = () => {
      if (document.visibilityState === "hidden") flushAll();
    };
    const onUnload = (e: BeforeUnloadEvent) => {
      flushAll();
      if (store.pendingSaves()) e.preventDefault();
    };
    window.addEventListener("pagehide", flushAll);
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("pagehide", flushAll);
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [store]);

  // The next paper's strokes and first page are fetched while this one is
  // marked, so "Release & next" opens it at once.
  const nextId = nextPaper(db, submission);
  const nextPhoto = firstPhoto(db, nextId);
  useEffect(() => {
    if (!nextId) return;
    void store.loadAnnotations(nextId);
    if (nextPhoto) new Image().src = nextPhoto;
  }, [store, nextId, nextPhoto]);

  // A paper uploaded as one PDF gets its question list by itself, once, for every student.
  const toRead = submission && test && marksReady && submission.status !== "released" ? test.questions.find((q) => q.type === "photo" && q.attachments?.length && !partsOf(q, lists) && !asked[q.id]) : undefined;
  const readHint = test ? markHint(db, test) : null;
  const startRead = useEffectEvent((q: Question) => {
    const key = q.id;
    void readStoredPaper(q, readHint ?? {}).then((r) => setAsked((v) => ({ ...v, [key]: r?.parts.length ? r : "none" })));
  });
  const readId = toRead?.id;
  useEffect(() => {
    const q = test?.questions.find((x) => x.id === readId);
    if (q) startRead(q);
    // Once per question: the test itself is redrawn on every change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readId]);

  if (!submission || !test || !student) {
    // Opened from a link while the device's saved copy is on screen: the paper
    // is probably on its way, so say so instead of "no longer exists".
    const loading = store.restored;
    return (
      <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8">
        <Link href="/admin/submissions" className="mb-6 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-ink-2 hover:text-ink"><Icon.ChevronLeft className="h-4 w-4" /> Marking</Link>
        <EmptyState icon={<Icon.Inbox />} title={loading ? "Getting this paper…" : "This paper no longer exists"} />
      </div>
    );
  }

  const released = submission.status === "released";
  const grade = gradeSubmission(test, submission);
  const total = grade.total;
  const hand = hands[submission.studentId];
  /** Every written or photo answer, with its question list when it is marked part by part. */
  const work = test.questions.flatMap((q, i) => {
    if (q.type === "mcq") return [];
    const answer = submission.answers.find((x) => x.questionId === q.id);
    const photos = answer?.photoUrls ?? (answer?.photoDataUrl ? [answer.photoDataUrl] : []);
    const list = partsOf(q, lists), kept: PaperMarks | undefined = hand?.papers[subId]?.[q.id];
    const started = !!kept && Object.keys(kept.marks).length > 0;
    const answered = q.type === "photo" ? photos.length > 0 : !!answer?.text?.trim();
    const on = !!list && marksOf(list) === q.marks && marksReady && answered && !oneTotal.has(q.id) && (!released || started);
    return [{ q, n: i + 1, answer, photos, answered, list, sheet: on ? { list, data: kept, started, state: sheetState(list, kept, photos.length, q.id, staffHere) } : null }];
  });
  const sheets = work.flatMap((w) => (w.sheet?.started ? [{ q: w.q, list: w.sheet.list, data: w.sheet.data!, state: w.sheet.state }] : []));
  const fullyGraded = isFullyGraded(test, submission) && (!staffHere || sheets.every((s) => s.state.ready));
  const range = usualRange(db, submission.studentId, test, subId);
  // The assistant's to release, unless the mark is far from this student's usual: then Hamza looks first.
  const look = staffHere && submission.status !== "released" && fullyGraded && farOff(range, Math.round((grade.awarded / (total || 1)) * 100));
  const withHamza = staffHere && !!hand?.sent[subId];
  const releaseLabel = withHamza ? "With Hamza" : look ? "Send to Hamza" : null;
  // Writing time ended at start + duration (or when the test closed, if sooner).
  // Photos taken well after that are flagged gently; nothing is blocked.
  const writeEndMs = submission.startedAt
    ? Math.min(new Date(submission.startedAt).getTime() + test.durationMinutes * 60_000, new Date(asSeenBy(db, test, submission.studentId).closesAt).getTime())
    : null;
  const pagePhotos = test.questions
    .filter((q) => q.type === "photo")
    .flatMap((q) => {
      const a = submission.answers.find((x) => x.questionId === q.id);
      const urls = a?.photoUrls ?? (a?.photoDataUrl ? [a.photoDataUrl] : []);
      const qn = test.questions.indexOf(q) + 1;
      return urls.map((u, i) => ({ label: `Q${qn}${urls.length > 1 ? ` p${i + 1}` : ""}`, taken: takenTimeOf(u) }));
    });
  const off = archivedCohortIds(db);
  const waiting = db.submissions.filter((s) => s.status === "submitted" && !isArchivedSubmission(db, s, off)).length;
  // Questions left blank and not yet scored: one tap gives them 0. A multiple
  // choice question with no answer at all (added after hand in, or skipped and
  // never saved) has no automatic mark, so it used to block release for good.
  const blanks = test.questions.filter((q) => {
    const a = submission.answers.find((x) => x.questionId === q.id);
    if (typeof a?.marksAwarded === "number") return false;
    if (q.type === "mcq") return !a || a.selectedIndex == null;
    return !a || (q.type === "text" ? !a.text?.trim() : !(a.photoUrls?.length || a.photoDataUrl));
  });

  const mcqs = test.questions.filter((q) => q.type === "mcq");

  // The marks bar: the parts of each paper, or the whole question where there is no list.
  const items: DockItem[] = work.flatMap((w): DockItem[] =>
    w.sheet
      ? w.sheet.list.parts.map((p) => {
          const choice = w.sheet!.list.choices.find((c) => c.qs.includes(p.q));
          return { key: `${w.q.id}:${p.id}`, q: w.q.id, part: p.id, label: work.length > 1 ? `Q${w.n} ${p.label}` : p.label, max: p.marks, value: w.sheet!.data?.marks[p.id], why: w.sheet!.data?.why[p.id], note: choice ? `Answer ${choice.pick} of questions ${choice.qs.join(", ")}` : undefined };
        })
      : [{ key: w.q.id, q: w.q.id, label: work.length > 1 ? `Q${w.n}` : "Total", max: w.q.marks, value: w.answer?.marksAwarded ?? undefined }],
  );
  const now = items.find((x) => x.key === picked) ?? items.find((x) => x.value === undefined) ?? items[0];
  const cur = work.find((w) => w.q.id === now?.q);

  function giveMark(item: DockItem, n: number | null) {
    if (released) return;
    setPicked(item.key);
    if (!item.part) {
      setStampNote(null);
      return store.gradeAnswer(subId, item.q, n);
    }
    const p = paperNow(submission!.studentId, subId, item.q), marks = { ...p.marks }, why = { ...p.why };
    if (n === null) delete marks[item.part];
    else marks[item.part] = n;
    if (n === null || n >= item.max / 2) delete why[item.part];
    patchHand(submission!.studentId, { paper: { sub: subId, q: item.q, data: { ...p, marks, why } } });
  }
  function giveWhy(item: DockItem, w: string) {
    const p = paperNow(submission!.studentId, subId, item.q);
    if (item.part) patchHand(submission!.studentId, { paper: { sub: subId, q: item.q, data: { ...p, why: { ...p.why, [item.part]: w } } } });
  }
  function sawPages(q: string, pages: number[]) {
    if (released) return;
    const p = paperNow(submission!.studentId, subId, q), have = p.seen[q] ?? [], fresh = pages.filter((n) => !have.includes(n));
    if (fresh.length) patchHand(submission!.studentId, { paper: { sub: subId, q, data: { ...p, seen: { ...p.seen, [q]: [...have, ...fresh] } } } });
  }
  /** Marks stamped on the page fill an empty score, never one given by hand. */
  function onStamps(w: (typeof work)[number], sum: number, before: number, stamps: number) {
    const fit = (n: number) => Math.max(0, Math.min(w.q.marks, Math.round(n))), has = w.answer?.marksAwarded ?? undefined;
    if (has !== undefined && has !== fit(before)) return setStampNote(stamps && fit(sum) !== has ? { q: w.q.id, text: `Stamps add up to ${sum}` } : null);
    if (stamps || has !== undefined) store.gradeAnswer(subId, w.q.id, stamps ? fit(sum) : null);
    setStampNote(stamps && sum > w.q.marks ? { q: w.q.id, text: `Stamps add up to ${sum}, more than ${w.q.marks}` } : null);
  }

  // The one thing still missing, in the order it is worth doing.
  const partsLeft = work.flatMap((w) => (w.sheet && (w.sheet.started || w.answer?.marksAwarded === undefined) ? w.sheet.state.left.map((p) => `${w.q.id}:${p.id}`) : !w.sheet && typeof w.answer?.marksAwarded !== "number" ? [w.q.id] : []));
  const whyLeft = sheets.flatMap((s) => s.state.needWhy.map((p) => `${s.q.id}:${p.id}`));
  const pageLeft = sheets.flatMap((s) => s.state.unopened.map((n) => ({ q: s.q.id, n })))[0];
  const missing = released || fullyGraded ? null
    : partsLeft.length ? { text: `${partsLeft.length} left`, go: () => setPicked(partsLeft[0]) }
    : whyLeft.length ? { text: `${whyLeft.length} without a reason`, go: () => setPicked(whyLeft[0]) }
    : pageLeft ? { text: `Page ${pageLeft.n + 1} not opened`, go: () => { setSide("right"); setPicked(items.find((x) => x.q === pageLeft.q)?.key ?? null); requestAnimationFrame(() => document.querySelector(`[data-annot-scroll] [data-page="${pageLeft.n}"]`)?.scrollIntoView({ block: "start" })); } }
    : null;
  const lateShots = writeEndMs ? pagePhotos.filter((p) => p.taken && p.taken.getTime() > writeEndMs + GRACE_MS).length : 0;
  const read: PaperRead | "none" | "reading" | undefined = !cur || cur.list ? undefined : (asked[cur.q.id] ?? (cur.q.attachments?.length ? "reading" : "none"));
  const topicsToCheck = cur?.sheet?.list.parts.filter((p) => !p.sure).length ?? 0;
  // The same tidy name as the Roster ("Amelia K"), not the sign-in name.
  const name = displayName(student.username);

  /** A released result changes only after it is taken back: the student sees nothing until it goes out again. */
  function takeBack() {
    store.unreleaseSubmission(subId);
    releasing.current = null;
    toast("Opened for marking again.", "info");
  }

  function release(goNext: boolean) {
    if (released || releasing.current === subId) return;
    releasing.current = subId;
    // A comment or pen strokes still in their short pause are saved now; the
    // release itself then waits until every save for this paper has landed.
    flushers.current.forEach((flush) => flush());
    if (withHamza || look) {
      if (!withHamza) patchHand(submission!.studentId, { sent: { sub: subId, on: true } });
      releasing.current = null;
      toast(`${name}'s paper is with Hamza.`, "success");
      staffLog(session, `sent ${name}'s "${test!.title}" to you to look at`);
      if (goNext && nextId) router.push(`/admin/grading/${nextId}`);
      return;
    }
    // Refused while the test is still open (the store says why).
    if (!store.releaseSubmission(subId)) {
      releasing.current = null;
      return;
    }
    if (hand?.sent[subId]) patchHand(submission!.studentId, { sent: { sub: subId, on: false } });
    toast(`${name}'s result released.`, "success");
    if (goNext && nextId) router.push(`/admin/grading/${nextId}`);
  }

  // Counts the sheet's marks as they go in, before the paper itself has its total.
  const running = test.questions.reduce((sum, q) => {
    const w = work.find((x) => x.q.id === q.id);
    return sum + (w?.sheet?.started ? w.sheet.state.got : (submission.answers.find((x) => x.questionId === q.id)?.marksAwarded ?? 0));
  }, 0);
  const releaseWords = releaseLabel ?? (nextId ? "Release and next" : "Release");
  const releaseButton = <Button data-release disabled={!fullyGraded} onClick={() => { setWindowOpen(null); release(!!nextId); }}>{releaseWords}</Button>;
  const late = !!submission.late && !inLateWindow(db, submission);
  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <ReleaseShortcut enabled={fullyGraded && !released} onRelease={() => release(!!nextId)} />
      {sheets.map((s) => (
        <SheetTotal key={`${subId}-${s.q.id}`} total={s.state.ready ? s.state.got : null} saved={submission.answers.find((x) => x.questionId === s.q.id)?.marksAwarded} on={!released} send={(n) => store.gradeAnswer(subId, s.q.id, n)} />
      ))}

      <header className="flex shrink-0 items-center gap-1 bg-surface px-2 py-1.5 pt-[max(0.375rem,env(safe-area-inset-top))]">
        <button type="button" aria-pressed={menuBack} aria-label="Menu" onClick={() => (window.matchMedia("(min-width: 768px)").matches ? setMarkingMenu(!menuBack) : window.dispatchEvent(new Event("ht-menu")))} className={cn(barBtn, "px-3", menuBack && "bg-white/[0.1] text-ink")}><Icon.Menu className="h-5 w-5" /></button>
        <Link href="/admin/submissions" aria-label="Back to all papers" className={cn(barBtn, "px-3")}><Icon.ChevronLeft className="h-5 w-5" /></Link>
        <h1 className="min-w-0 truncate pl-1 text-base font-semibold text-ink">{name}<span className="ml-2 text-sm font-normal text-ink-3 max-sm:hidden">{test.title}</span></h1>
        {(late || lateShots > 0) && <button type="button" onClick={() => setWindowOpen("details")} className={cn(barBtn, "text-warning hover:text-warning")}>{late ? "Handed in late" : `${lateShots} late ${lateShots === 1 ? "photo" : "photos"}`}</button>}
        <span className="ml-auto" />
        <SaveStatus className="max-sm:hidden" />
        <button type="button" onClick={() => setSide(side === "left" ? "right" : "left")} className={cn(barBtn, "md:hidden")}>{side === "left" ? "Answer" : "Questions"}</button>
        <button type="button" onClick={() => setWindowOpen("details")} className={barBtn}>Details</button>
        {nextId && !released && <Link href={`/admin/grading/${nextId}`} title={`${waiting} to mark`} className={cn(barBtn, "max-sm:hidden")}>Skip</Link>}
      </header>

      {cur ? (
        <Split
          show={side}
          left={<QuestionPane key={cur.q.id} question={cur.q} number={cur.n} testId={test.id} />}
          right={
            <AnswerPane
              key={`${subId}-${cur.q.id}-${released}`}
              question={cur.q}
              answer={cur.answer}
              photos={cur.photos}
              submissionId={subId}
              released={released}
              failed={strokesFailedFor === subId}
              onRetry={retryStrokes}
              registerFlush={registerFlush}
              onSeen={(pages) => sawPages(cur.q.id, pages)}
              onStamps={cur.sheet ? undefined : (sum, before, stamps) => onStamps(cur, sum, before, stamps)}
            />
          }
        />
      ) : (
        <div className="min-h-0 flex-1 overflow-auto p-4"><ChoiceList test={test} submission={submission} /></div>
      )}

      {marksFailed && <p role="status" className="shrink-0 bg-surface px-3 pt-2 text-sm font-semibold text-warning">The marks aren&apos;t saving yet. I&apos;m trying again. Keep this page open.</p>}
      {look && !withHamza && range && <p className="shrink-0 bg-surface px-3 pt-2 text-sm font-semibold text-warning">Far from the usual {range[0]}% to {range[1]}%, so Hamza looks before it goes out.</p>}
      {cur && !released && cur.answered && cur.q.type === "photo" && !cur.sheet && !oneTotal.has(cur.q.id) && marksReady && (
        <p role="status" className="flex shrink-0 flex-wrap items-center gap-x-3 bg-surface px-3 pt-1 text-sm text-ink-2">
          {read === "reading" ? "Reading the questions from the PDF…" : (
            <>
              {read && read !== "none" ? `I found ${marksOf(read)} marks in the PDF, but the paper is worth ${cur.q.marks}.` : cur.list ? `The question list adds up to ${marksOf(cur.list)}, but the paper is worth ${cur.q.marks}.` : "I couldn't read the questions in this paper, so it has one total."}
              <button type="button" onClick={() => setWindowOpen("list")} className="min-h-11 font-semibold text-ink underline underline-offset-4 hover:no-underline">{cur.list || (read && read !== "none") ? "Correct it" : "Add the questions"}</button>
            </>
          )}
        </p>
      )}

      <MarkDock
        key={subId}
        items={items}
        at={now?.key ?? null}
        onAt={setPicked}
        onMark={giveMark}
        onWhy={giveWhy}
        disabled={released}
        mustSayWhy={staffHere}
        parts={{
          note: stampNote && stampNote.q === cur?.q.id ? <span className="text-sm text-warning">{stampNote.text}</span> : null,
          status: missing && partsLeft.length > 0 && blanks.length > 0 ? (
            <button type="button" className={barBtn} onClick={() => { for (const q of blanks) store.gradeAnswer(subId, q.id, 0); toast(`Gave 0 to ${blanks.length === 1 ? "1 blank answer" : `${blanks.length} blank answers`}.`, "success"); }}>0 for {blanks.length === 1 ? "the blank" : `${blanks.length} blanks`}</button>
          ) : missing ? <button type="button" onClick={missing.go} className={cn(barBtn, "text-warning hover:text-warning")}>{missing.text}</button> : null,
          total: <span className="whitespace-nowrap text-lg font-bold tabular-nums text-ink" aria-label={`Total ${running} of ${total}`}>{running}<span className="text-sm font-normal text-ink-3">/{total}</span></span>,
          comment: cur ? <button type="button" onClick={() => setWindowOpen("comment")} className={barBtn}>Comment</button> : null,
          release: released ? (
            <>
              <Button variant="secondary" onClick={() => setMarkAgain(true)}>Mark again</Button>
              {nextId && <Button onClick={() => router.push(`/admin/grading/${nextId}`)}>Next paper</Button>}
            </>
          ) : staffHere && fullyGraded && sheets.length > 0 && !withHamza ? (
            // The assistant leaves a task and a line for Hamza on the way out.
            <Button onClick={() => setWindowOpen("comment")}>Finish</Button>
          ) : releaseButton,
        }}
      />

      <Modal open={windowOpen === "comment"} onClose={() => setWindowOpen(null)} title={work.length > 1 && cur ? `Comment on question ${cur.n}` : `Comment for ${name}`} size="lg" footer={<><Button variant="secondary" onClick={() => setWindowOpen(null)}>{released ? "Close" : "Back to marking"}</Button>{!released && fullyGraded && releaseButton}</>}>
        {cur && <CommentBox key={`${subId}-${cur.q.id}`} question={cur.q} answer={cur.answer} submissionId={subId} testId={test.id} readOnly={released} registerFlush={registerFlush} />}
        {fullyGraded && !released && sheets.length > 0 && (
          <HandOver
            key={subId}
            studentId={submission.studentId}
            submissionId={subId}
            name={name}
            sheets={sheets}
            hand={hand}
            own={!staffHere}
            onTask={(task) => {
              // One line at the end of the comment the student gets with the result.
              flushers.current.forEach((flush) => flush());
              const q = sheets[0].q;
              const said = (store.getSnapshot().submissions.find((x) => x.id === subId)?.answers.find((x) => x.questionId === q.id)?.feedback ?? "").replace(TASK_LINE, "").trimEnd();
              store.gradeAnswer(subId, q.id, undefined, task ? `${said}${said ? "\n" : ""}For next class: ${task}.` : said);
            }}
          />
        )}
      </Modal>

      <Modal open={windowOpen === "details"} onClose={() => setWindowOpen(null)} title="Details" size="lg" footer={<Button variant="secondary" onClick={() => setWindowOpen(null)}>Close</Button>}>
        <div className="space-y-6">
          {pagePhotos.length > 0 && writeEndMs && <PhotoTimes writeEndMs={writeEndMs} submittedAt={submission.submittedAt ?? null} late={late} pages={pagePhotos} />}
          {range && <p className="text-base text-ink-2">Usual result in this subject: <span className="tabular-nums text-ink">{range[0]}% to {range[1]}%</span></p>}
          {cur && cur.q.type === "photo" && !released && (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => setWindowOpen("list")}>{topicsToCheck ? `Check ${topicsToCheck} ${topicsToCheck === 1 ? "topic" : "topics"}` : "Question list"}</Button>
              {!staffHere && (cur.sheet || oneTotal.has(cur.q.id)) && (
                <Button variant="secondary" onClick={() => { const next = new Set(oneTotal); if (!next.delete(cur.q.id)) next.add(cur.q.id); setOneTotal(next); setWindowOpen(null); }}>{oneTotal.has(cur.q.id) ? "Mark by question" : "Give one total instead"}</Button>
              )}
            </div>
          )}
          {cur && mcqs.length > 0 && <ChoiceList test={test} submission={submission} />}
        </div>
      </Modal>
      {windowOpen === "list" && cur && <PartsModal question={cur.q} list={cur.list ?? (read && typeof read === "object" ? { ...read, at: "" } : null)} hint={markHint(db, test)} onClose={() => setWindowOpen(null)} />}

      <Modal
        open={markAgain}
        onClose={() => setMarkAgain(false)}
        title="Take this result back to mark again?"
        description="The student won't see it until you release it again."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setMarkAgain(false)}>Keep it out</Button>
            <Button onClick={() => { setMarkAgain(false); takeBack(); }}>Mark again</Button>
          </>
        }
      >
        <p className="text-sm text-ink-2">They get a fresh notice when it goes out again.</p>
      </Modal>
    </div>
  );
}

const barBtn = "inline-flex h-11 shrink-0 items-center rounded-full px-3 text-sm font-semibold text-ink-2 transition-colors duration-150 hover:bg-white/[0.06] hover:text-ink";

/**
 * Where "next" goes. Papers waiting to be marked stand in a fixed order (by
 * hand in time) with this one in its place, and next is the first after it
 * from the same test, then from any other, wrapping round. Before, it was
 * always the oldest other paper, so Skip went A to B and back to A.
 * Archived work (switched-off cohorts) stays out.
 */
function nextPaper(db: Database, current: Submission | null): string | undefined {
  if (!current) return undefined;
  const off = archivedCohortIds(db);
  const order = [...db.submissions.filter((s) => s.status === "submitted" && s.id !== current.id && !isArchivedSubmission(db, s, off)), current].sort(
    (a, b) => (a.submittedAt ?? "").localeCompare(b.submittedAt ?? "") || a.id.localeCompare(b.id),
  );
  const at = order.indexOf(current);
  const after = [...order.slice(at + 1), ...order.slice(0, at)];
  return (after.find((s) => s.testId === current.testId) ?? after[0])?.id;
}

/** The first photo page of a paper (to have it ready before it opens). */
function firstPhoto(db: Database, id: string | undefined): string | undefined {
  const sub = id ? db.submissions.find((s) => s.id === id) : undefined;
  const a = sub?.answers.find((x) => x.photoUrls?.length || x.photoDataUrl);
  return a?.photoUrls?.[0] ?? a?.photoDataUrl;
}

const GRACE_MS = 2 * 60_000;
// Pakistan time, like every other time in the portal (not the device's own zone).
const clock = (ms: number) =>
  new Date(ms).toLocaleTimeString("en-GB", { timeZone: "Asia/Karachi", hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s?(am|pm)\b/i, (_, m: string) => ` ${m.toUpperCase()}`);

/** Ctrl or Cmd + Enter anywhere on the page releases the result. */
function ReleaseShortcut({ enabled, onRelease }: { enabled: boolean; onRelease: () => void }) {
  const fire = useEffectEvent((e: KeyboardEvent) => {
    if (!enabled || !(e.metaKey || e.ctrlKey) || e.key !== "Enter" || e.repeat) return;
    e.preventDefault();
    onRelease();
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => fire(e);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return null;
}

/** When writing ended, when each page was photographed, when it came in. */
function PhotoTimes({ writeEndMs, submittedAt, late, pages }: { writeEndMs: number; submittedAt: string | null; late: boolean; pages: Array<{ label: string; taken: Date | null }> }) {
  const row = "flex justify-between gap-4 py-1 text-base";
  return (
    <dl className="tabular-nums">
      <div className={row}><dt className="text-ink-2">Writing ended</dt><dd className="font-semibold text-ink">{clock(writeEndMs)}</dd></div>
      {pages.map((p) => {
        const over = p.taken && p.taken.getTime() > writeEndMs + GRACE_MS;
        return <div key={p.label} className={row}><dt className="text-ink-2">{p.label} photographed</dt><dd className={over ? "font-semibold text-warning" : "text-ink"}>{p.taken ? clock(p.taken.getTime()) : "Time unknown"}</dd></div>;
      })}
      {submittedAt && <div className={row}><dt className="text-ink-2">Handed in</dt><dd className={late ? "font-semibold text-warning" : "text-ink"}>{clock(new Date(submittedAt).getTime())}{late ? ", late" : ""}</dd></div>}
    </dl>
  );
}
