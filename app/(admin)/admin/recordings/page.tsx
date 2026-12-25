"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { Student } from "@/types";
import { useDatabase } from "@/lib/data/store";
import { useNow } from "@/hooks/useNow";
import { useTablet } from "@/hooks/useTablet";
import { useToast } from "@/components/toast";
import { archivedCohortIds } from "@/lib/data/selectors";
import { displayName, isTestAccount } from "@/lib/display-name";
import { useStudentProfiles } from "@/lib/student-profiles";
import { checkFor, checkLabel } from "@/lib/recording-check";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button, Card, Icon, Modal, filterField, segmentGroup, segmentItem } from "@/components/ui";
import { buttonClasses } from "@/components/ui/Button";
import { RowMenu } from "@/components/admin/RowMenu";
import { cn } from "@/lib/cn";
import { panelTitle } from "@/components/admin/surface";
import { driveFileId, watchLabel } from "@/lib/watch";
import { LEVEL_LABEL, RECORDING_HOURS, addDays, levelOf, pkDate, slotsOn, useSchedule, type LevelKey } from "@/lib/classes";
import { useRecordingRows, useTeacherAccess, type RecordingRow, type TeacherResult } from "@/lib/recordings";
import { CATCH_UP_HOURS, REACH_CHOICES, REFRESH_EVERY_DAYS, catchUpLabel, noAccess, openUntil, pkWhen, pkWhenLong } from "@/lib/recording-access";
import { DurationPicker, ReachPicker } from "@/components/admin/StudentRecordings";
import { BulkBar, ConfirmBulk, RowCheck, SelectAll, copyText, outcome, type BulkAction } from "@/components/admin/BulkBar";
import { useSelection } from "@/lib/use-selection";
import { useClassChapters } from "@/lib/class-chapters-client";
import { REVISION, bookOf, chapterAt, chapterInfo, chapterRows, chaptersView, chapterLine, type ChapterLabel } from "@/lib/class-chapters";
import { subjectOf as subjectKeyOf } from "@/lib/timetable";
import { ChapterPicker, ChapterStrip, ScopeAsk, type StripClass } from "@/components/admin/ClassChapters";
import type { NoteBook } from "@/lib/notes-catalog";

/**
 * Hamza's Recordings page: every class recording so far, whether students can
 * open it right now, and the controls that open and close them (one at a
 * time, all at once for a catch-up of 1 day to 2 weeks, or for one student),
 * plus new links for older ones.
 */

const LEVEL_ORDER: LevelKey[] = ["O", "AS", "A2"];
const dayLabel = (ymd: string) => new Date(`${ymd}T12:00:00+05:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Karachi" });
const monthLabel = (ym: string) => new Date(`${ym}-15T12:00:00+05:00`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "Asia/Karachi" });
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** Presses of a batch button before giving up (each handles a dozen or so recordings). */
const MAX_ROUNDS = 120;

type Row = RecordingRow & { level: LevelKey | null; levelName: string; subject: string; until: number; book: NoteBook | null; chapter: { label: ChapterLabel; n: number } | null; ownChapter: boolean };

export default function RecordingsPage() {
  const db = useDatabase();
  const nowMs = useNow();
  const { toast } = useToast();
  useSchedule(); // re-render once the saved timetable arrives (normal 48 hour windows use it)
  const { rows: raw, ready, reload } = useRecordingRows(true);
  const { state, error, act, reload: reloadAccess } = useTeacherAccess();
  const profiles = useStudentProfiles();
  const today = pkDate(nowMs);

  // Current students only (not past cohorts, not Hamza's test account): who opened a recording.
  const counted = useMemo(() => {
    const off = archivedCohortIds(db);
    return db.students.filter((s) => !off.has(s.cohortId) && !isTestAccount(s));
  }, [db]);
  const openedBy = useMemo(() => {
    const m = new Map<string, Opened[]>();
    for (const st of counted) for (const k of profiles[st.id]?.watched ?? []) m.set(k, [...(m.get(k) ?? []), { st, sec: profiles[st.id]?.watchSec?.[k] ?? 0 }]);
    // Longest watch first.
    for (const list of m.values()) list.sort((x, y) => y.sec - x.sec);
    return m;
  }, [counted, profiles]);

  const view = state?.view ?? noAccess;
  const chapters = useClassChapters();
  const chapterFile = chapters.file;
  // Each recording's chapter and class number (the same count students see).
  const numbered = useMemo(() => {
    if (!chapterFile) return new Map<string, { label: ChapterLabel; n: number } | null>();
    const pairs = [...new Map(raw.map((r) => [`${r.classId}|${r.subjectId}`, r])).values()].map((r) => {
      const cls = db.classes.find((c) => c.id === r.classId);
      const sub = db.subjects.find((s) => s.id === r.subjectId);
      return { classId: r.classId, subjectId: r.subjectId, level: cls ? levelOf(cls) : null, subject: sub ? subjectKeyOf(sub) : null };
    });
    return chapterRows(raw, chaptersView(chapterFile, pairs));
  }, [raw, db, chapterFile]);
  const rows: Row[] = useMemo(() => {
    const oldest = addDays(today, -3);
    return raw.map((r) => {
      const cls = db.classes.find((c) => c.id === r.classId);
      const level = cls ? levelOf(cls) : null;
      const sub = db.subjects.find((s) => s.id === r.subjectId);
      // Its own 48 hours, from the class's end on the timetable (only the last few days can still be open).
      const slot = r.date >= oldest ? slotsOn(db, r.date).find((s) => s.classId === r.classId && s.subjectId === r.subjectId) : undefined;
      const normal = slot ? slot.endMs + RECORDING_HOURS * 3_600_000 : 0;
      return {
        ...r,
        level,
        levelName: level ? LEVEL_LABEL[level] : (cls?.name ?? "Other"),
        subject: db.subjects.find((s) => s.id === r.subjectId)?.name ?? "Class",
        until: openUntil(r.key, r.date, normal, view, nowMs),
        book: bookOf(level, sub ? subjectKeyOf(sub) : null),
        chapter: numbered.get(r.key) ?? null,
        ownChapter: !!chapterFile?.one[r.key],
      };
    });
  }, [raw, db, today, view, nowMs, numbered, chapterFile]);

  // ---- Chapters ------------------------------------------------------------
  // The classes taught lately (recordings in the last 3 weeks) and today's, one line per notes book.
  const stripClasses: StripClass[] = useMemo(() => {
    const out = new Map<string, StripClass & { order: number }>();
    const add = (classId: string, subjectId: string, onToday = false) => {
      const cls = db.classes.find((c) => c.id === classId);
      const sub = db.subjects.find((s) => s.id === subjectId);
      const level = cls ? levelOf(cls) : null;
      const book = bookOf(level, sub ? subjectKeyOf(sub) : null);
      if (!book || !level) return;
      const had = out.get(book.key);
      if (had) {
        if (onToday) had.today = true;
        return;
      }
      out.set(book.key, { id: book.key, label: `${LEVEL_LABEL[level]} ${book.subject}`, book, today: onToday, order: LEVEL_ORDER.indexOf(level) * 10 + ["Accounting", "Business", "Economics"].indexOf(book.subject) });
    };
    const since = addDays(today, -21);
    for (const r of raw) if (r.date >= since) add(r.classId, r.subjectId);
    for (const s of slotsOn(db, today)) if (!s.cancelled) add(s.classId, s.subjectId, true);
    return [...out.values()].sort((a, b) => a.order - b.order);
  }, [raw, db, today]);
  type PickFor = { kind: "class"; c: StripClass } | { kind: "row"; r: Row };
  const [pickFor, setPickFor] = useState<PickFor | null>(null);
  const [scopeFor, setScopeFor] = useState<{ r: Row; ch: string } | null>(null);
  const said = (err: string | null, ok: string, undo?: () => void) =>
    err ? toast(err, "error") : toast(ok, "success", undo ? { label: "Undo", onClick: undo } : undefined);
  const nameOf = (book: NoteBook | null, ch: string) => (ch === REVISION ? "Revision or test" : book ? (chapterInfo(book, ch) ? `${ch} ${chapterInfo(book, ch)!.name}` : ch) : ch);
  async function nextFor(c: StripClass, ch: string, was: string | null) {
    const err = await chapters.act({ action: "start", book: c.book.key, date: today, ch });
    said(err, `${c.label} is on ${ch} from today.`, was ? () => void chapters.act({ action: "start", book: c.book.key, date: today, ch: was }).then((e) => e && toast(e, "error")) : undefined);
  }
  async function picked(ch: string) {
    const p = pickFor;
    setPickFor(null);
    if (!p) return;
    if (p.kind === "class") {
      const err = await chapters.act({ action: "start", book: p.c.book.key, date: today, ch });
      return said(err, `${p.c.label} is on ${ch} from today.`);
    }
    const r = p.r;
    if (!r.book) return;
    if (ch === REVISION) return said(await chapters.act({ action: "one", key: r.key, ch }), `${dayLabel(r.date)} is a revision or test class.`);
    // Later classes of this book that follow on from this one: ask whether they change too.
    const later = rows.some((x) => x.book?.key === r.book!.key && x.date > r.date);
    if (later) return setScopeFor({ r, ch });
    said(await chapters.act({ action: "start", book: r.book.key, date: r.date, ch, key: r.key }), `${dayLabel(r.date)} is on ${ch} now.`);
  }
  async function scoped(fromHere: boolean) {
    const s = scopeFor;
    setScopeFor(null);
    if (!s?.r.book) return;
    const err = fromHere
      ? await chapters.act({ action: "start", book: s.r.book.key, date: s.r.date, ch: s.ch, key: s.r.key })
      : await chapters.act({ action: "one", key: s.r.key, ch: s.ch });
    said(err, fromHere ? `${s.ch} from ${dayLabel(s.r.date)} on.` : `${dayLabel(s.r.date)} is on ${s.ch} now.`);
  }

  // ---- Filters ---------------------------------------------------------------
  // One class at a time: a level and a subject are always chosen (the first of each to begin with).
  const [levelPick, setLevel] = useState<string | null>(null);
  const [subjectPick, setSubject] = useState<string | null>(null);
  const months = useMemo(() => [...new Set(rows.map((r) => r.date.slice(0, 7)))].sort().reverse(), [rows]);
  const [monthPick, setMonthPick] = useState<string | null>(null);
  const month = monthPick ?? months[0] ?? "all";
  const levels = useMemo(() => [...new Set(rows.map((r) => r.levelName))].sort((a, b) => order(rows, a) - order(rows, b)), [rows]);
  const level = levelPick && levels.includes(levelPick) ? levelPick : (levels[0] ?? "");
  // Only the subjects this level has, so a level never opens on an empty list.
  const subjects = useMemo(() => [...new Set(rows.filter((r) => r.levelName === level).map((r) => r.subject))].sort(), [rows, level]);
  const subject = subjectPick && subjects.includes(subjectPick) ? subjectPick : (subjects[0] ?? "");
  const list = useMemo(
    () => rows.filter((r) => r.levelName === level && r.subject === subject && (month === "all" || r.date.startsWith(month))).toSorted((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)),
    [rows, level, subject, month],
  );

  // Ticked recordings: only ever ones the list shows, in the order they appear. Tick boxes show once "Select" is pressed.
  const ids = useMemo(() => list.map((r) => r.key), [list]);
  const sel = useSelection(ids);
  const [selecting, setSelecting] = useState(false);
  const chosen = list.filter((r) => sel.isSelected(r.key));
  const chosenOpen = chosen.filter((r) => r.until > nowMs);
  const chosenClosed = chosen.filter((r) => r.until <= nowMs);
  const [ask, setAsk] = useState<null | "open" | "close" | "refresh">(null);
  const labelOf = (r: Row) => `${r.levelName} ${r.subject}, ${dayLabel(r.date)}`;

  const openNow = rows.filter((r) => r.until > nowMs);
  const closedCount = rows.length - openNow.length;

  // ---- Batch runs ------------------------------------------------------------
  const [busy, setBusy] = useState<string | null>(null);
  const busyRef = useRef(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [confirmAll, setConfirmAll] = useState(false);
  /** How long a catch-up for everyone lasts (Hamza picks: 1 day to 2 weeks). */
  const [allHours, setAllHours] = useState<number>(CATCH_UP_HOURS);
  /** Which classes it covers: the last few days, or everything (0). */
  const [allDays, setAllDays] = useState<number>(3);
  const [refreshAsk, setRefreshAsk] = useState<{ title: string; keys: string[] } | null>(null);

  /** Press a batch button until the server says nothing is left (or it stops moving). */
  async function run(label: string, first: () => Promise<TeacherResult>, more: (r: TeacherResult) => Promise<TeacherResult> | null) {
    if (busyRef.current) return null;
    busyRef.current = true;
    setBusy(label);
    try {
      let r = await first();
      for (let i = 0; i < MAX_ROUNDS && !r.error; i++) {
        const next = more(r);
        if (!next) break;
        r = await next;
      }
      if (r.error) toast(r.error, "error");
      return r;
    } finally {
      busyRef.current = false;
      setBusy(null);
      setProgress(null);
    }
  }

  const keepOpening = (r: TeacherResult) => {
    const c = r.catchUp;
    if (!c || !c.waiting) return null;
    setProgress(`Opening recordings in Google Drive: ${c.total - c.waiting - c.failed.length} of ${c.total} done. Keep this page open.`);
    return act("catchup-continue");
  };
  const keepClosing = (r: TeacherResult) => {
    if (!r.closing || r.closing <= 0) return null;
    setProgress(`Closing recordings in Google Drive: ${plural(r.closing, "recording")} left.`);
    return act("sweep");
  };

  async function startAll() {
    setConfirmAll(false);
    const r = await run("all", () => act("catchup-start", { hours: allHours, days: allDays }, allCount), keepOpening);
    if (r && !r.error && r.catchUp) {
      const failed = r.catchUp.failed.length;
      toast(
        failed
          ? `Open to students until ${pkWhen(r.catchUp.endsAt)}. ${failed} couldn't be opened; use "Try the rest again".`
          : `${plural(r.catchUp.total, "recording")} ${r.catchUp.total === 1 ? "is" : "are"} open to students until ${pkWhen(r.catchUp.endsAt)}.`,
        failed ? "error" : "success",
      );
    }
  }
  async function closeAll() {
    const r = await run("close-all", () => act("catchup-close"), keepClosing);
    if (r && !r.error) toast(r.closing && r.closing > 0 ? "Closed for students. Google is still closing a few; the site keeps trying every 15 minutes." : "Closed. Students can no longer open older recordings.", "success");
  }
  async function retry() {
    await run("all", () => act("catchup-retry"), keepOpening);
  }
  async function continueOpening() {
    await run("all", () => act("catchup-continue"), keepOpening);
  }
  async function refresh(keys: string[]) {
    setRefreshAsk(null);
    let done = 0;
    let skipped = 0;
    const failed: string[] = [];
    const r = await run(
      "refresh",
      () => act("refresh", { keys }, keys.length),
      (prev) => {
        done += prev.refreshed ?? 0;
        skipped += prev.skipped ?? 0;
        failed.push(...(prev.failed ?? []).map((f) => f.key));
        if (!prev.left?.length) return null;
        setProgress(`Making new links: ${done} done, ${prev.left.length} to go. Keep this page open.`);
        return act("refresh", { keys: prev.left });
      },
    );
    if (r && !r.error) {
      toast(
        `${plural(done, "recording")} got a new link.${skipped ? ` ${skipped} open to students right now were left as they are.` : ""}${failed.length ? ` ${failed.length} couldn't be done; try them again later.` : ""}`,
        failed.length ? "error" : "success",
      );
      void reload();
    }
  }
  // ---- After a change of Google account: bring the old recordings over -----------
  const [move, setMove] = useState<TeacherResult["move"] | null>(null);
  const moveAsked = useRef(false);
  const canAskMove = !!state?.ready && !!state.google;
  useEffect(() => {
    if (!canAskMove || moveAsked.current) return;
    moveAsked.current = true;
    void act("move-status").then((r) => !r.error && setMove(r.move ?? null));
  }, [canAskMove, act]);
  async function moveAll() {
    let done = 0;
    const failed: string[] = [];
    let why = "";
    const take = (r: TeacherResult) => {
      done += r.moved ?? 0;
      for (const f of r.failed ?? []) {
        failed.push(f.key);
        why ||= f.why;
      }
    };
    const r = await run(
      "move",
      () => act("move"),
      (prev) => {
        take(prev);
        // Nothing left, or the skip list is full: stop here and say what happened.
        if (!prev.moveLeft || failed.length >= 400) return null;
        setProgress(`Moving recordings: ${done} done, ${prev.moveLeft} to go. Keep this page open.`);
        return act("move", { keys: failed });
      },
    );
    if (!r || r.error) return;
    toast(
      failed.length ? `${plural(done, "recording")} moved. ${failed.length} couldn't be moved: ${why}` : `All done: ${plural(done, "recording")} moved to this Google account.`,
      failed.length ? "error" : "success",
    );
    void reload();
    const after = await act("move-status");
    if (!after.error) setMove(after.move ?? null);
  }

  // Delete: asked first, then the video goes to Drive's bin and the portal forgets it.
  const [delAsk, setDelAsk] = useState<Row | null>(null);
  async function removeOne() {
    const r0 = delAsk;
    setDelAsk(null);
    if (!r0 || busyRef.current) return;
    busyRef.current = true;
    setBusy(r0.key);
    try {
      const r = await act("delete", { key: r0.key });
      if (r.error) toast(r.error, "error");
      else {
        toast(r.kept ? "Removed for this class. The video stays, as a class taught with it still uses it." : r.binned === false ? "Removed from the portal. Google didn't answer, so delete the video in Drive yourself." : "Deleted. It's in your Google Drive bin for 30 days.", "success");
        void reload();
      }
    } finally {
      busyRef.current = false;
      setBusy(null);
    }
  }
  // The main recordings folder in Drive, opened in a new tab.
  async function openFolder() {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy("folder");
    // Opened straight away, so the browser doesn't block it as a pop-up; the address follows.
    const tab = window.open("about:blank", "_blank");
    try {
      const r = await act("folder");
      if (r.error || !r.folderUrl) {
        tab?.close();
        toast(r.error ?? "Couldn't find the folder. Try again.", "error");
      } else if (tab) tab.location.href = r.folderUrl;
      else window.location.href = r.folderUrl;
    } finally {
      busyRef.current = false;
      setBusy(null);
    }
  }

  async function one(key: string, action: "open" | "close") {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(key);
    try {
      const r = await act(action, { key });
      if (r.error) toast(r.error, "error");
      else if (action === "open") toast(`Open to students for ${CATCH_UP_HOURS} hours.`, "success");
      else toast(r.closed === false ? "Closed for students. Google didn't answer, so the site keeps trying every 15 minutes." : "Closed for students.", "success");
    } finally {
      busyRef.current = false;
      setBusy(null);
    }
  }

  /** The same open or close as each row's own button, one recording after another. */
  async function many(list: Row[], action: "open" | "close") {
    setAsk(null);
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy("selected");
    let done = 0;
    const problems: { name: string; why: string }[] = [];
    try {
      for (let i = 0; i < list.length; i++) {
        setProgress(`${action === "open" ? "Opening" : "Closing"} ${i + 1} of ${list.length}. Keep this page open.`);
        try {
          const r = await act(action, { key: list[i].key });
          if (r.error) problems.push({ name: labelOf(list[i]), why: r.error.replace(/\.$/, "") });
          else done++;
        } catch (e) {
          problems.push({ name: labelOf(list[i]), why: e instanceof Error ? e.message.replace(/\.$/, "") : "no answer" });
        }
      }
    } finally {
      busyRef.current = false;
      setBusy(null);
      setProgress(null);
    }
    sel.clear();
    toast(
      outcome(done, action === "open" ? `open to students for ${CATCH_UP_HOURS} hours` : "closed for students", problems, "recording"),
      problems.length ? (done ? "info" : "error") : "success",
    );
  }

  async function copyLinks() {
    const ok = await copyText(chosen.map((r) => `${labelOf(r)}: ${r.url}`).join("\n"));
    toast(ok ? `${plural(chosen.length, "link")} copied, one per line.` : "Couldn't copy. Your browser blocked it; try again.", ok ? "success" : "error");
  }

  const bulkActions: BulkAction[] = [
    ...(chosenClosed.length ? [{ id: "open", label: `Open for ${CATCH_UP_HOURS} hours`, primary: true, run: () => setAsk("open") }] : []),
    ...(chosenOpen.length ? [{ id: "close", label: "Close now", primary: !chosenClosed.length, run: () => setAsk("close") }] : []),
    { id: "copy", label: "Copy links", run: () => void copyLinks() },
    ...(chosenClosed.length ? [{ id: "refresh", label: "New links", run: () => setAsk("refresh") }] : []),
  ];

  const catchUp = state?.catchUp ?? null;
  const daysSinceRefresh = state?.refreshedAt ? Math.floor((nowMs - state.refreshedAt) / 86_400_000) : null;
  const olderThan30 = rows.filter((r) => r.date <= addDays(today, -REFRESH_EVERY_DAYS) && r.until <= nowMs).map((r) => r.key);
  const endsIfStarted = nowMs + CATCH_UP_HOURS * 3_600_000;
  const allCount = allDays ? rows.filter((r) => r.date >= addDays(today, -allDays)).length : rows.length;
  const allEnds = nowMs + allHours * 3_600_000;

  const tablet = useTablet() !== null;
  const strip = <ChapterStrip classes={stripClasses} file={chapterFile} today={today} onNext={(c, ch, was) => void nextFor(c, ch, was)} onChange={(c) => setPickFor({ kind: "class", c })} />;
  const unset = chapterFile ? stripClasses.filter((c) => !chapterAt(chapterFile, c.book.key, today)).length : 0;

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 *:max-w-4xl">
      <PageHeader
        title="Recordings"
        actions={
          <span className="flex flex-wrap items-center gap-1">
            <Link href="/admin/recordings/chapters" className={buttonClasses({ variant: "ghost", size: "sm" })}>
              Sort by chapter
            </Link>
            <Link href="/admin/recordings/students" className={buttonClasses({ variant: "ghost", size: "sm" })}>
              Student access
            </Link>
            <Button variant="ghost" size="sm" loading={busy === "folder"} onClick={() => void openFolder()}>
              Recordings folder
            </Button>
          </span>
        }
      />
      {rows.map(r => {
        const lesson = checkFor({ ...r, level: r.levelName });
        if (!lesson) return null;
        const results = counted.flatMap(st => {
          const profile = profiles[st.id];
          const result = profile?.recordingChecks?.[r.key];
          const opened = profile?.watched?.includes(r.key);
          if (!opened && !result) return [];
          return [{ st, opened, result }];
        });
        if (!results.length) return null;
        return <details key={r.key} className="my-4 rounded-tile border border-border p-4">
          <summary className="cursor-pointer font-semibold tab:min-h-11 tab:content-center">{r.levelName} {r.subject}, {lesson.title}: {results.filter(x => x.result?.score === 3).length} of {results.length} got 3 of 3</summary>
          <p className="my-3 text-sm text-ink-2">Students who opened the recording or tried the practice check. Latest attempt only.</p>
          {results.map(({ st, opened, result }) => (
            <div key={st.id} className="flex flex-wrap justify-between gap-2 py-2">
              <Link href={`/admin/roster/${st.id}`} className="underline tab:inline-flex tab:min-h-11 tab:items-center">{displayName(st.username)}</Link>
              <span>{opened ? "Opened" : "Not opened"}, {checkLabel(result?.score)}{result ? ` Tries: ${result.tries}` : ""}</span>
            </div>
          ))}
        </details>;
      })}
      <Modal
        open={!!delAsk}
        onClose={() => setDelAsk(null)}
        title="Delete this recording?"
        description={delAsk ? `${delAsk.subject}, ${dayLabel(delAsk.date)}` : ""}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDelAsk(null)}>Keep it</Button>
            <Button variant="danger" onClick={() => void removeOne()}>Delete</Button>
          </>
        }
      >
        <p className="text-sm text-ink-2">Students won&apos;t see it any more. The video goes to the bin in your Google Drive, where you can restore it for 30 days. If a class taught together with this one still uses the video, only this class&apos;s link is removed and the video stays.</p>
      </Modal>

      {error && !state && (
        <Card className="mb-4 p-5 text-base text-ink-2 sm:p-6">
          Couldn&apos;t load who can open recordings right now. <button type="button" className="font-semibold text-ink underline" onClick={() => void reloadAccess()}>Try again</button>
        </Card>
      )}

      {/* ---- Move from the old Google account ---- */}
      {move && move.toMove > 0 && (
        <Card className="mb-4 p-5 sm:p-6">
          <h2 className={panelTitle}>Move recordings to this Google account</h2>
          <p className="mt-1 max-w-[65ch] text-base text-ink-2">
            {plural(move.toMove, "video")} {move.toMove === 1 ? "is" : "are"} not fully in this account&apos;s own Drive folder yet. Moving puts each one in {move.email ?? "the connected account"}, in its own &quot;Hamza Teaches recordings&quot; folder, and points its class at it. Nothing is deleted from the old account.
          </p>
          <p className="mt-2 max-w-[65ch] text-sm text-ink-2">
            First, in the old account&apos;s Google Drive, share the &quot;Hamza Teaches recordings&quot; folder with {move.email ?? "the new account"} as Editor.
            {move.freeBytes !== null && ` Free space in this account: ${Math.floor(move.freeBytes / 1e9)} GB.`}
          </p>
          {progress && busy === "move" && <p className="mt-2 text-sm text-ink-2" role="status">{progress}</p>}
          <div className="mt-3">
            <Button loading={busy === "move"} disabled={!!busy} onClick={() => void moveAll()}>
              Move {plural(move.toMove, "recording")}
            </Button>
          </div>
        </Card>
      )}

      {/* ---- One status sentence: who can open what right now ---- */}
      <div className="space-y-2" aria-live="polite">
        {ready === null ? (
          <p className="text-base text-ink-3">Loading recordings…</p>
        ) : ready === false ? (
          <p className="text-base text-ink-2">Couldn&apos;t load the recordings. Check the internet, then open this page again.</p>
        ) : !rows.length ? (
          <p className="text-base text-ink-2">No recordings yet. Each class recording appears here after class.</p>
        ) : (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-base text-ink-2">
            <span aria-hidden className={cn("h-2 w-2 shrink-0 rounded-full", openNow.length ? "bg-success" : "bg-ink-3/60")} />
            <span>
              {catchUp
                ? `${catchUp.from ? `Recordings from ${dayLabel(catchUp.from)} on are` : "Every past recording is"} open to students until ${pkWhenLong(catchUp.endsAt)}`
                : openNow.length
                  ? `${plural(openNow.length, "recording")} open to students right now, the other ${closedCount} closed`
                  : `All ${rows.length} recordings are closed to students`}
            </span>
            {/* The two ways to open older ones stay together on one line. */}
            <span className="flex flex-wrap items-center gap-x-5">
            {catchUp ? (
              <button type="button" className={quietAction} disabled={!!busy && busy !== "close-all"} onClick={() => void closeAll()}>
                {busy === "close-all" ? "Closing" : "Close now"}
              </button>
            ) : (
              <button type="button" className={quietAction} disabled={!!busy || !state?.ready} onClick={() => setConfirmAll(true)}>
                Open for everyone
              </button>
            )}
            <Link href="/admin/recordings/students" className={cn(quietAction, "inline-flex items-center")}>Give to chosen students</Link>
            </span>
          </p>
        )}
        {catchUp && (catchUp.waiting > 0 || catchUp.failed.length > 0) && (
          <div className="space-y-2 pl-5">
            <p className="text-sm tabular-nums text-ink-3">
              {catchUp.total - catchUp.waiting - catchUp.failed.length} of {catchUp.total} opened in Google Drive
              {catchUp.failed.length ? `, ${catchUp.failed.length} failed` : ""}
              {catchUp.waiting ? `, ${catchUp.waiting} still to open` : ""}.
            </p>
            {catchUp.failed.length > 0 && (
              <details className="text-sm text-ink-3">
                <summary className="min-h-11 cursor-pointer content-center font-semibold text-ink-2">Which ones failed</summary>
                <ul className="mt-1 space-y-1">
                  {catchUp.failed.slice(0, 50).map((f) => {
                    const r = rows.find((x) => x.key === f.key);
                    return (
                      <li key={f.key}>
                        {r ? `${r.levelName} ${r.subject}, ${dayLabel(r.date)}` : f.key.split("|")[0]}: {f.why}
                      </li>
                    );
                  })}
                </ul>
              </details>
            )}
            <div className="flex flex-wrap gap-2">
              {catchUp.waiting > 0 && busy !== "all" && (
                <Button size="sm" variant="secondary" onClick={() => void continueOpening()} disabled={!!busy}>
                  Open the {catchUp.waiting} left
                </Button>
              )}
              {catchUp.failed.length > 0 && (
                <Button size="sm" variant="secondary" loading={busy === "all"} disabled={!!busy} onClick={() => void retry()}>
                  Try the rest again
                </Button>
              )}
            </div>
          </div>
        )}
        {progress && (busy === "all" || busy === "close-all" || busy === "refresh") && <p className="pl-5 text-sm text-ink-2" role="status">{progress}</p>}
        {!!state?.stuck.length && (
          <p className="pl-5 text-sm text-warning">
            Google wouldn&apos;t close {plural(state.stuck.length, "recording")} yet. The site tries again every 15 minutes.
          </p>
        )}
      </div>

      {/* ---- Chapters: what each class is on, so every recording is named by its chapter.
          On the tablet the recordings come first, and this folds into one line under them. ---- */}
      {!tablet && strip}
      <ChapterPicker
        open={!!pickFor}
        onClose={() => setPickFor(null)}
        title={pickFor?.kind === "class" ? `${pickFor.c.label}: chapter from today` : "Chapter of this class"}
        description={pickFor?.kind === "row" ? `${pickFor.r.levelName} ${pickFor.r.subject}, ${dayLabel(pickFor.r.date)}` : undefined}
        book={pickFor ? (pickFor.kind === "class" ? pickFor.c.book : pickFor.r.book) : null}
        current={pickFor ? (pickFor.kind === "class" ? (chapterFile ? chapterAt(chapterFile, pickFor.c.book.key, today) : null) : (pickFor.r.chapter?.label.ch ?? null)) : null}
        revision={pickFor?.kind === "row"}
        follow={
          pickFor?.kind === "row" && pickFor.r.ownChapter
            ? () => {
                const r = pickFor.r;
                setPickFor(null);
                void chapters.act({ action: "one", key: r.key, ch: null }).then((e) => said(e, `${dayLabel(r.date)} follows the class before again.`));
              }
            : undefined
        }
        onPick={(ch) => void picked(ch)}
      />
      <ScopeAsk open={!!scopeFor} onClose={() => setScopeFor(null)} chapter={scopeFor ? nameOf(scopeFor.r.book, scopeFor.ch) : ""} onPick={(f) => void scoped(f)} />

      {/* ---- Pick the class: level, subject, month ---- */}
      {rows.length > 0 && (
        <div className="mt-9 flex flex-wrap items-center gap-3">
          <Pick label="Level" value={level} onChange={setLevel} options={levels} />
          <Pick label="Subject" value={subject} onChange={setSubject} options={subjects} />
          <select aria-label="Month" value={month} onChange={(e) => setMonthPick(e.target.value)} className={filterField}>
            {months.map((m) => (
              <option key={m} value={m}>
                {monthLabel(m)}
              </option>
            ))}
            <option value="all">All months</option>
          </select>
          {list.length > 0 && (
            <button
              type="button"
              className={cn(quietAction, "ml-auto no-underline")}
              aria-pressed={selecting}
              onClick={() => {
                if (selecting) sel.clear();
                setSelecting(!selecting);
              }}
            >
              {selecting ? "Done" : "Select"}
            </button>
          )}
        </div>
      )}

      {/* ---- The list: one class, newest first. Click a row to open it; the rest is behind the three dots. ---- */}
      {list.length > 0 && (
        <div className="mt-5" role="group" aria-label="Recordings" onKeyDown={sel.listKeyDown}>
          {selecting && <SelectAll sel={sel} noun="recording" className="px-3" />}
          <ul>
            {list.map((r) => (
              <RecordingItem key={r.key} r={r} nowMs={nowMs} busy={busy} opened={openedBy.get(r.key) ?? []} onOne={one} onDelete={setDelAsk} onChapter={r.book && chapterFile ? () => setPickFor({ kind: "row", r }) : undefined} selecting={selecting} picked={sel.isSelected(r.key)} onPick={sel.toggle} />
            ))}
          </ul>
        </div>
      )}

      <BulkBar count={sel.count} onClear={sel.clear} actions={bulkActions} busy={busy} status={busy === "selected" ? progress : null} />

      <ConfirmBulk
        open={ask === "open"}
        onClose={() => setAsk(null)}
        title={`Open ${plural(chosenClosed.length, "recording")} for ${CATCH_UP_HOURS} hours?`}
        description={`Current students of each class can open ${chosenClosed.length === 1 ? "it" : "them"} until about ${pkWhenLong(endsIfStarted)} (Pakistan time). Then ${chosenClosed.length === 1 ? "it closes" : "they close"} by ${chosenClosed.length === 1 ? "itself" : "themselves"}.`}
        confirmLabel={`Open for ${CATCH_UP_HOURS} hours`}
        onConfirm={() => many(chosenClosed, "open")}
      >
        <p className="text-ink-3">{chosenClosed.slice(0, 6).map(labelOf).join("; ")}{chosenClosed.length > 6 ? ` and ${chosenClosed.length - 6} more` : ""}.</p>
        {chosenOpen.length > 0 && <p>{plural(chosenOpen.length, "recording")} already open {chosenOpen.length === 1 ? "is" : "are"} left as {chosenOpen.length === 1 ? "it is" : "they are"}.</p>}
        <p>Each one is opened in Google Drive in turn. Keep this page open until it says done.</p>
      </ConfirmBulk>

      <ConfirmBulk
        open={ask === "close"}
        onClose={() => setAsk(null)}
        title={`Close ${plural(chosenOpen.length, "recording")} now?`}
        description="Nobody can open them after this, not even with a saved link."
        confirmLabel="Close now"
        onConfirm={() => many(chosenOpen, "close")}
      >
        <p className="text-ink-3">{chosenOpen.slice(0, 6).map(labelOf).join("; ")}{chosenOpen.length > 6 ? ` and ${chosenOpen.length - 6} more` : ""}.</p>
      </ConfirmBulk>

      <ConfirmBulk
        open={ask === "refresh"}
        onClose={() => setAsk(null)}
        title={`New links for ${plural(chosenClosed.length, "recording")}?`}
        description="Any copy of an old link stops working for good. Recordings open right now are left as they are."
        confirmLabel="Make new links"
        onConfirm={() => {
          const keys = chosenClosed.map((r) => r.key);
          setAsk(null);
          sel.clear();
          return refresh(keys);
        }}
      >
        <p>Google Drive copies each video (it can take a while; keep this page open). The old files move to &quot;Hamza Teaches recordings / Replaced links&quot; and are never deleted by the site.</p>
      </ConfirmBulk>
      {rows.length > 0 && !list.length && <p className="mt-6 text-base text-ink-3">No {level} {subject} recordings in {month === "all" ? "any month" : monthLabel(month)}.</p>}

      {tablet && chapterFile && stripClasses.length > 0 && (
        <details className="group mt-6">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-md text-base font-semibold text-ink outline-none focus-visible:ring-2 focus-visible:ring-brand [&::-webkit-details-marker]:hidden">
            <Icon.ChevronRight className="h-4 w-4 text-ink-3 transition-transform duration-200 group-open:rotate-90 motion-reduce:transition-none" />
            Chapters
            {unset > 0 && <span className="text-sm font-normal text-ink-3">{plural(unset, "class", "classes")} not set yet</span>}
          </summary>
          {/* The line above is its heading here, so the strip's own title is only read out. */}
          <div className="pl-6 [&_h2]:sr-only [&>section]:mt-0">{strip}</div>
        </details>
      )}

      {/* ---- New links ---- */}
      {rows.length > 0 && (
        <details className="group mt-12">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm text-ink-3 hover:text-ink-2 [&::-webkit-details-marker]:hidden">
            <Icon.ChevronRight className="h-4 w-4 transition-transform duration-200 group-open:rotate-90" />
            New links for older recordings
            {daysSinceRefresh !== null && daysSinceRefresh >= REFRESH_EVERY_DAYS && <span className="text-warning">due, last done {daysSinceRefresh} days ago</span>}
          </summary>
          <div className="pb-2 pl-6 pt-2">
          <p className="max-w-[65ch] text-base text-ink-2">
            A closed recording can&apos;t be opened by anyone, so a past student&apos;s saved link only matters while recordings are open. New links make every old saved link stop working for good, even during a later catch-up.
          </p>
          <p className="mt-2 text-sm font-semibold text-ink">
            {daysSinceRefresh === null
              ? "Links have never been refreshed."
              : daysSinceRefresh >= REFRESH_EVERY_DAYS
                ? `It has been ${daysSinceRefresh} days since the links were refreshed.`
                : `Links were refreshed ${daysSinceRefresh === 0 ? "today" : `${plural(daysSinceRefresh, "day")} ago`}.`}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="secondary"
              loading={busy === "refresh"}
              disabled={!!busy || !olderThan30.length}
              onClick={() => setRefreshAsk({ title: `all ${plural(olderThan30.length, "recording")} older than ${REFRESH_EVERY_DAYS} days`, keys: olderThan30 })}
            >
              Refresh links older than {REFRESH_EVERY_DAYS} days ({olderThan30.length})
            </Button>
            {month !== "all" && (
              <Button
                size="sm"
                variant="ghost"
                disabled={!!busy}
                onClick={() => {
                  const keys = rows.filter((r) => r.date.startsWith(month) && r.until <= nowMs).map((r) => r.key);
                  if (keys.length) setRefreshAsk({ title: `the ${plural(keys.length, "closed recording")} from ${monthLabel(month)}`, keys });
                  else toast("Nothing to refresh: every recording in this month is open to students right now.", "error");
                }}
              >
                Refresh {monthLabel(month)}
              </Button>
            )}
          </div>
          <p className="mt-3 max-w-[65ch] text-sm text-ink-3">
            Recordings open to students right now are left as they are. Nothing is deleted: Google Drive keeps each old file in &quot;Hamza Teaches recordings / Replaced links&quot;. Each new link is a full copy of the video, so delete that folder&apos;s files in Drive when you want the space back.
          </p>
          </div>
        </details>
      )}

      <Modal
        open={confirmAll}
        onClose={() => setConfirmAll(false)}
        title="Open recordings for everyone?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmAll(false)}>Cancel</Button>
            <Button disabled={!allCount} onClick={() => void startAll()}>Open for {catchUpLabel(allHours)}</Button>
          </>
        }
      >
        <div className="space-y-3 text-sm text-ink-2">
          <div>
            <p className="mb-2 font-semibold text-ink">Which classes</p>
            <ReachPicker days={allDays} onChange={setAllDays} />
          </div>
          <div>
            <p className="mb-2 font-semibold text-ink">For how long</p>
            <DurationPicker hours={allHours} onChange={setAllHours} />
          </div>
          {state?.lastCatchUp && (
            <p className="text-ink-3">
              Last catch up: {dayLabel(pkDate(state.lastCatchUp.startedAt))} to {pkWhen(state.lastCatchUp.endsAt)}{state.lastCatchUp.opened ? `, ${plural(state.lastCatchUp.opened, "recording")} opened` : ""}.
            </p>
          )}
          {allCount ? (
            <p>
              Every current student can open {allDays ? `the recordings from the ${REACH_CHOICES.find((c) => c.days === allDays)!.label.toLowerCase()}` : "every past recording"}, for their own level and subjects, until <span className="font-semibold text-ink">{pkWhenLong(allEnds)}</span> (Pakistan time). Then it closes by itself.
            </p>
          ) : (
            <p className="font-semibold text-ink">There are no recordings from those days.</p>
          )}
          <p>Past students, removed students and anyone whose recordings are switched off won&apos;t see them. You can close it sooner with &quot;Close now&quot;.</p>
          <p>Opening {plural(allCount, "recording")} in Google Drive can take a minute or two. Keep this page open until it says done.</p>
        </div>
      </Modal>

      <Modal
        open={!!refreshAsk}
        onClose={() => setRefreshAsk(null)}
        title="Give these recordings new links?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRefreshAsk(null)}>Cancel</Button>
            <Button onClick={() => refreshAsk && void refresh(refreshAsk.keys)}>Make new links</Button>
          </>
        }
      >
        <div className="space-y-3 text-sm text-ink-2">
          <p>This makes new links for {refreshAsk?.title}. Any copy of an old link stops working for good.</p>
          <p>Google Drive copies each video (it can take a while; keep this page open). The old files move to &quot;Hamza Teaches recordings / Replaced links&quot; and are never deleted by the site.</p>
        </div>
      </Modal>
    </div>
  );
}

/** Timetable order of a level name (O Level, AS, A2), unknown levels last. */
function order(rows: Row[], levelName: string) {
  const r = rows.find((x) => x.levelName === levelName);
  const i = r?.level ? LEVEL_ORDER.indexOf(r.level) : -1;
  return i < 0 ? 99 : i;
}

/** A two or three way switch: one is always chosen. */
function Pick({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: string[] }) {
  if (options.length < 2) return null;
  return (
    <div role="group" aria-label={label} className={cn(segmentGroup, "max-w-full flex-wrap")}>
      {options.map((o) => (
        <button key={o} type="button" aria-pressed={value === o} onClick={() => onChange(o)} className={segmentItem(value === o)}>
          {o.replace(/ Studies$/, "")}
        </button>
      ))}
    </div>
  );
}

/** A plain text action beside a sentence. */
const quietAction = "inline-flex min-h-11 items-center text-sm font-semibold text-ink underline decoration-ink-3/60 underline-offset-4 transition-colors hover:decoration-ink disabled:opacity-50";

/** A student who opened a recording, and the seconds it was open on their screen (0 = opened before this was counted, or in Drive). */
type Opened = { st: Student; sec: number };

function RecordingItem({
  r,
  nowMs,
  busy,
  opened,
  onOne,
  onDelete,
  onChapter,
  selecting,
  picked,
  onPick,
}: {
  r: Row;
  nowMs: number;
  busy: string | null;
  opened: Opened[];
  onOne: (key: string, a: "open" | "close") => void;
  onDelete: (r: Row) => void;
  onChapter?: () => void;
  selecting: boolean;
  picked: boolean;
  onPick: (key: string, range: boolean) => void;
}) {
  const { toast } = useToast();
  const [who, setWho] = useState(false);
  const open = r.until > nowMs;
  const fileId = driveFileId(r.url);
  const timed = opened.filter((o) => o.sec > 0);
  const average = timed.length ? timed.reduce((n, o) => n + o.sec, 0) / timed.length : 0;
  const working = busy === r.key;
  return (
    <li className="rounded-tile transition-colors duration-150 hover:bg-white/[0.03]">
      <div className="flex items-center gap-3 px-3 py-1">
        {selecting && <RowCheck id={r.key} checked={picked} onToggle={onPick} label={`Select the ${r.subject} recording from ${dayLabel(r.date)}`} />}
        {/* The row itself opens the recording. */}
        <a
          href={r.url}
          target="_blank"
          rel="noreferrer"
          aria-label={`Open the ${r.subject} recording from ${dayLabel(r.date)}`}
          className="flex min-h-11 min-w-0 flex-1 flex-wrap items-center gap-x-6 gap-y-0.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          <span className="w-28 shrink-0 text-base font-semibold tabular-nums text-ink">{dayLabel(r.date)}</span>
          <span className="inline-flex min-w-0 items-center gap-2 text-base text-ink-2">
            <span aria-hidden className={cn("h-2 w-2 shrink-0 rounded-full", open ? "bg-success" : "bg-ink-3/60")} />
            {working ? (open ? "Closing" : "Opening") : open ? `Open until ${pkWhen(r.until)}` : "Closed"}
          </span>
        </a>
        {onChapter && (
          <button
            type="button"
            onClick={onChapter}
            title="Change the chapter"
            className="hidden min-h-11 min-w-0 max-w-[22rem] shrink items-center truncate rounded-md text-left text-sm text-ink-3 outline-none transition-colors hover:text-ink focus-visible:ring-2 focus-visible:ring-brand md:inline-flex"
          >
            <span className="truncate">{r.chapter ? `${chapterLine(r.chapter.label)}${r.chapter.label.ch === REVISION ? "" : `, class ${r.chapter.n}`}` : "Set chapter"}</span>
          </button>
        )}
        {opened.length > 0 && (
          <button
            type="button"
            className="hidden min-h-11 shrink-0 items-center text-sm text-ink-3 transition-colors hover:text-ink sm:inline-flex"
            aria-expanded={who}
            onClick={() => setWho((w) => !w)}
          >
            {opened.length} watched{average > 0 ? `, ${watchLabel(average)}${timed.length > 1 ? " on average" : ""}` : ""}
          </button>
        )}
        <RowMenu
          label={`More for ${dayLabel(r.date)}`}
          items={[
            ...(onChapter ? [{ label: r.chapter ? "Change chapter" : "Set chapter", onSelect: onChapter }] : []),
            ...(opened.length ? [{ label: who ? "Hide who watched" : "Who watched", onSelect: () => setWho((w) => !w) }] : []),
            {
              label: "Copy link",
              onSelect: () => {
                void navigator.clipboard
                  ?.writeText(r.url)
                  .then(() => toast("Link copied.", "success"))
                  .catch(() => toast("Couldn't copy. Open it, then copy the address.", "error"));
              },
            },
            ...(fileId ? [{ label: "Download", onSelect: () => void window.open(`https://drive.google.com/uc?export=download&id=${fileId}`, "_blank", "noopener,noreferrer") }] : []),
            open
              ? { label: "Close now", disabled: !!busy, onSelect: () => onOne(r.key, "close") }
              : { label: `Open for ${CATCH_UP_HOURS} hours`, disabled: !!busy, onSelect: () => onOne(r.key, "open") },
            { label: "Delete", danger: true, disabled: !!busy, onSelect: () => onDelete(r) },
          ]}
        />
      </div>
      {/* Phones: the chapter on its own line, tap to change it. */}
      {onChapter && (
        <button type="button" onClick={onChapter} className="-mt-1 block w-full truncate px-3 pb-1.5 text-left text-sm text-ink-3 outline-none focus-visible:ring-2 focus-visible:ring-brand md:hidden">
          {r.chapter ? `${chapterLine(r.chapter.label)}${r.chapter.label.ch === REVISION ? "" : `, class ${r.chapter.n}`}` : "Set chapter"}
        </button>
      )}
      {who && opened.length > 0 && (
        <ul className="space-y-1 px-3 pb-3 pl-[8.5rem] text-sm max-sm:pl-3">
          {opened.map(({ st, sec }) => (
            <li key={st.id} className="flex max-w-md items-baseline justify-between gap-3 tab:items-center">
              <Link href={`/admin/roster/${st.id}`} className="min-w-0 truncate font-semibold text-ink-2 hover:text-ink tab:min-h-11 tab:content-center">{displayName(st.username)}</Link>
              <span className={cn("shrink-0 tabular-nums", sec ? "font-semibold text-ink" : "text-ink-3")}>{sec ? watchLabel(sec) : "opened, no time counted"}</span>
            </li>
          ))}
          <li className="max-w-md pt-1 text-ink-3">Minutes are how long it was open on their screen in the portal. &quot;No time counted&quot; means it was opened in Google Drive, or before 17 Nov.</li>
        </ul>
      )}
    </li>
  );
}
