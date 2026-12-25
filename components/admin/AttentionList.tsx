"use client";

import Link from "next/link";
import { useState } from "react";
import { alertLine, speakLine, type AttentionResult, type AttentionRow, type ReasonKind, type SpeakRow } from "@/lib/attention";
import { displayName } from "@/lib/display-name";
import { pkDate } from "@/lib/timetable";
import {
  parentSubjectAbsent,
  parentUpdate,
  studentAbsent,
  studentCheckIn,
  studentFirstClass,
  studentHomeworkMissing,
  studentLowScore,
  studentMissedClass,
  studentMissedTest,
  studentSubjectAbsent,
  studentWelcome,
} from "@/lib/portal-messages";
import { useDatabase } from "@/lib/data/store";
import { introNeeded } from "@/lib/sent-log";
import { joinAnd } from "@/lib/outgoing-message";
import { SentHistory } from "@/components/admin/SentHistory";
import { useTeacherNotes } from "@/lib/teacher-notes";
import { NoteEditor, NOTE_LABEL } from "@/components/admin/StudentNote";
import { useToast } from "@/components/toast";
import { Card, Icon } from "@/components/ui";
import { Face } from "@/components/admin/brief/parts";
import { buttonClasses } from "@/components/ui/Button";
import { panelTitle } from "@/components/admin/surface";

/** "Small things" in a few words, by the most common reasons there. */
const SMALL_WORDS: Record<ReasonKind, string> = {
  homework_late: "late homework",
  groundwork: "no focus time",
  low_score: "a low mark",
  homework_missing: "homework missing",
  missed_test: "a missed test",
  recording: "a missed class",
  signin: "not on the portal",
  absent_streak: "missed classes",
  no_class_yet: "no class yet",
};
function smallSummary(rows: AttentionRow[]): string {
  const n = new Map<ReasonKind, number>();
  for (const r of rows) for (const k of new Set(r.reasons.map((x) => x.kind))) n.set(k, (n.get(k) ?? 0) + 1);
  const words = [...n.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => SMALL_WORDS[k]);
  const line = words.join(", ");
  return line.charAt(0).toUpperCase() + line.slice(1);
}
/** "Not spoken to lately" shows this many before its own Show all. */
const ROTATION_TOP = 3;

const waTo = (e164: string | undefined, text: string) =>
  e164 ? `https://wa.me/${e164.replace(/\D/g, "")}?text=${encodeURIComponent(text)}` : null;
const telTo = (e164: string | undefined) => (e164 ? `tel:+${e164.replace(/\D/g, "")}` : null);
const shortDate = (ms: number) => new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Karachi" });
const ymdLabel = (ymd: string) => new Date(`${ymd}T12:00:00+05:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Karachi" });
const weekday = (ms: number) => new Date(ms).toLocaleDateString("en-GB", { weekday: "long", timeZone: "Asia/Karachi" });
const names = (list: Array<{ username: string }>) => list.map((s) => displayName(s.username) || s.username).join(", ");

/** What "Message" says, by the heaviest reason, and what it is about (for the log). Never mentions what the portal tracks. */
function studentMessage(r: AttentionRow, nowMs: number, intro: boolean): { text: string; what: string } {
  const w = { id: r.student.id, username: r.student.username, intro };
  if (r.isNew && !r.reasons.length) return r.hadClass ? { text: studentFirstClass(w), what: "first_class" } : { text: studentWelcome(w), what: "welcome" };
  // Absences weigh most (REASON_WEIGHT), then a missed test, then a low mark: the same order the list ranks by.
  if (r.absent >= 2 && r.absentSubject)
    return { text: studentSubjectAbsent({ ...w, subject: joinAnd(r.absentSubject.subjects), days: r.absentSubject.days }), what: "absence" };
  if (r.absent >= 2) return { text: studentAbsent(w), what: "absence" };
  if (r.missed.length) return { text: studentMissedTest({ ...w, title: r.missed[0].title }), what: "missed_test" };
  if (r.lowRecent) return { text: studentLowScore(w), what: "low_score" };
  if (r.missingHomework.length) return { text: studentHomeworkMissing({ ...w, title: r.missingHomework[0].title }), what: "homework_missing" };
  const rec = r.recordings.find((x) => x.closesMs > nowMs);
  if (rec) return { text: studentMissedClass({ ...w, subject: rec.slot.subject, day: weekday(rec.slot.startMs) }), what: "missed_class" };
  return { text: studentCheckIn(w), what: "check_in" };
}

/** To the parent: only facts a parent can see for themselves (never Groundwork, sign-ins or recordings opened). */
function parentMessage(r: AttentionRow, intro: boolean): { text: string; what: string } {
  const who = { id: r.student.id, username: r.student.username, intro };
  // The absence line already says they missed classes, so the recording line would say it twice; two facts at most reads as a note, not a report.
  const absent = r.reasons.some((x) => x.kind === "absent_streak");
  const facts = r.reasons
    .filter((x) => !(absent && x.kind === "recording"))
    .map((x) => x.parent)
    .filter((x): x is string => !!x)
    .slice(0, 2);
  // Missing one subject is the whole story: the subject's own message, with the days.
  if (absent && r.absentSubject && facts.length === 1)
    return {
      text: parentSubjectAbsent({ ...who, subject: joinAnd(r.absentSubject.subjects), missed: r.absentSubject.missed, days: r.absentSubject.days, fine: r.absentSubject.fine }),
      what: "absence",
    };
  return { text: parentUpdate({ ...who, facts }), what: facts.length ? "update" : "check_in" };
}

/** What Today records for each button. */
export type AttentionAct = { kind: "student" | "parent"; what?: string } | { kind: "spoke" | "parent_knows" } | { kind: "away"; until: string };

/**
 * Who to speak to today: five names at most (lib/attention speakTo, the same
 * names on every page), each with what happened in a sentence and the one
 * message to send (the student, then the parent, then a call). Everything else
 * for a student is under More; everyone else is one tap away. A message or
 * Done hides a student for a week, unless something heavier happens.
 */
export function AttentionList({
  data,
  speak,
  gold,
  studentCount,
  nowMs,
  loadingMore,
  pushOn,
  onAct,
}: {
  data: Pick<AttentionResult, "rotation" | "away" | "followUp">;
  speak: { top: SpeakRow[]; rest: SpeakRow[] };
  /** The first message is the page's one gold button (not while a class card has it). */
  gold: boolean;
  studentCount: number;
  nowMs: number;
  /** Groundwork, activity or recordings still loading: a few reasons may still appear. */
  loadingMore: boolean;
  /** Students with phone reminders on (null: unknown, so no row is marked). */
  pushOn: Set<string> | null;
  onAct: (studentId: string, act: AttentionAct) => void;
}) {
  const { rotation, away, followUp } = data;
  const { top, rest } = speak;
  // The reminder log: whether a message is one of the first two to that person.
  const db = useDatabase();
  const { toast } = useToast();
  const { notes, loaded: notesLoaded } = useTeacherNotes();
  const [showRest, setShowRest] = useState(false);
  const [showRotation, setShowRotation] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [moreFor, setMoreFor] = useState<string | null>(null);
  const today = pkDate(nowMs);
  const [awayDate, setAwayDate] = useState("");

  const rot = showRotation ? rotation : rotation.slice(0, ROTATION_TOP);
  const nothing = !top.length && !rest.length && !rotation.length;

  const closeNote = (saved: boolean) => {
    setEditing(null);
    if (saved) toast("Note saved.", "success");
  };
  const act = (id: string, a: AttentionAct) => {
    onAct(id, a);
    setMoreFor(null);
  };

  const row = (r: SpeakRow, first = false) => {
    const s = r.student;
    const name = displayName(s.username) || s.username;
    const sMsg = studentMessage(r, nowMs, introNeeded(db, s.id, "student"));
    const pMsg = parentMessage(r, introNeeded(db, s.id, "parent"));
    const studentLink = waTo(s.phone, sMsg.text);
    const parentLink = waTo(s.whatsapp, pMsg.text);
    const callLink = telTo(s.whatsapp);
    const note = notes[s.id]?.text;
    // The suggested next step is the row's one button; the others wait under More.
    const step = r.next.step === "student" && !studentLink ? "parent" : r.next.step;
    const open = moreFor === s.id;
    // Unknown while it loads: then no row is marked. The automatic alerts reach nobody without them.
    const alerts = alertLine(r, !!pushOn && !pushOn.has(s.id));
    const hello = r.isNew && !r.reasons.length;
    const ladder =
      r.next.since && r.next.step === "parent"
        ? `Messaged ${name} on ${shortDate(r.next.since)}, no change since. The parent is next.`
        : r.next.since && r.next.step === "call"
          ? `Messaged the parent on ${shortDate(r.next.since)}, no change since. Time for a call.`
          : null;
    const options: Array<{ k: "student" | "parent" | "call"; href: string | null; label: string; external: boolean }> = [
      { k: "student", href: studentLink, label: hello ? "Say hello" : "Message", external: true },
      { k: "parent", href: parentLink, label: "Message parent", external: true },
      { k: "call", href: step === "call" ? callLink : null, label: "Call parent", external: false },
    ];
    // The suggested step first, then the usual order.
    const buttons = options
      .filter((o) => o.href)
      .sort((a, b) => Number(b.k === step) - Number(a.k === step))
      .map((o, i) => (
        <a
          key={o.k}
          href={o.href!}
          {...(o.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
          onClick={() => onAct(s.id, o.k === "student" ? { kind: "student", what: sMsg.what } : { kind: "parent", what: o.k === "call" ? undefined : pMsg.what })}
          aria-label={`${o.label}: ${name}`}
          className={buttonClasses({ variant: i ? "ghost" : first && gold ? "primary" : "secondary", size: "sm" })}
        >
          {o.label}
        </a>
      ));
    return (
      <li key={s.id} className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-3 py-3.5 sm:grid-cols-[2.5rem_minmax(0,1fr)_auto]">
        <Face k={{ name, photo: s.photoUrl }} size={40} />
        <div className="min-w-0">
          <Link href={`/admin/roster/${s.id}`} className="inline-flex items-center text-base font-semibold text-ink underline-offset-4 hover:underline pointer-coarse:min-h-11">
            {name}
          </Link>
          <p className="text-sm text-ink-2">{speakLine(r)}</p>
          {(ladder ?? alerts) && <p className="mt-0.5 text-sm text-ink-3">{ladder ?? alerts}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2 max-sm:col-start-2 max-sm:mt-2.5 sm:self-start">
          {buttons[0] ?? (
            // Opens the student's details form, where the parent's WhatsApp number goes.
            <Link href={`/admin/roster?edit=${s.id}`} className={buttonClasses({ variant: "ghost", size: "sm" })}>
              Add parent&apos;s number
            </Link>
          )}
          <button
            type="button"
            onClick={() => {
              setMoreFor(open ? null : s.id);
              setEditing(null);
              setAwayDate("");
            }}
            aria-expanded={open}
            aria-label={`${open ? "Less" : "More"} for ${name}`}
            className={buttonClasses({ variant: "ghost", size: "sm" })}
          >
            {open ? "Less" : "More"}
          </button>
        </div>
        {open && (
          <div className="col-span-full mt-3 rounded-field bg-surface-2/40 p-3 sm:col-start-2">
            <div className="flex flex-wrap items-center gap-2">
              {buttons.slice(1)}
              <button type="button" onClick={() => act(s.id, { kind: "spoke" })} className={buttonClasses({ variant: "secondary", size: "sm" })}>
                Spoke to them
              </button>
              <button type="button" onClick={() => act(s.id, { kind: "parent_knows" })} className={buttonClasses({ variant: "secondary", size: "sm" })}>
                Parent knows
              </button>
              {notesLoaded && (
                <button
                  type="button"
                  onClick={() => setEditing((cur) => (cur === s.id ? null : s.id))}
                  aria-expanded={editing === s.id}
                  className={buttonClasses({ variant: "ghost", size: "sm" })}
                  aria-label={`${note ? "Edit" : "Add"} private note for ${name}`}
                >
                  Note
                </button>
              )}
              <span className="inline-flex flex-wrap items-center gap-2">
                <label htmlFor={`away-${s.id}`} className="text-sm text-ink-2">
                  Away until
                </label>
                <input
                  id={`away-${s.id}`}
                  type="date"
                  min={today}
                  value={awayDate}
                  onChange={(e) => setAwayDate(e.target.value)}
                  className="h-10 rounded-field border border-border-strong bg-transparent px-3 text-sm text-ink pointer-coarse:h-11"
                />
                <button
                  type="button"
                  disabled={!/^\d{4}-\d{2}-\d{2}$/.test(awayDate) || awayDate < today}
                  onClick={() => act(s.id, { kind: "away", until: awayDate })}
                  className={buttonClasses({ variant: "secondary", size: "sm" })}
                >
                  Save
                </button>
              </span>
            </div>
            <p className="mt-2 text-sm text-ink-3">Spoke to them and Parent knows hide {name} for a week. Away keeps them off this list, the parent reminders and the automatic nudge until that day.</p>
            {editing === s.id ? (
              <div className="mt-3 max-w-xl">
                <p className="mb-1.5 label-quiet text-ink-3">{NOTE_LABEL}</p>
                <NoteEditor studentId={s.id} onDone={closeNote} autoFocus />
              </div>
            ) : (
              note && <p className="mt-2 text-sm text-ink-2">Note: {note}</p>
            )}
            {r.good && <p className="mt-2 text-sm text-ink-2">{r.good}.</p>}
            {alerts && ladder && <p className="mt-2 text-sm text-ink-3">{alerts}</p>}
            {r.lastChecked && <p className="mt-2 text-sm text-ink-3">Last checked in {shortDate(r.lastChecked)}.</p>}
            <SentHistory studentId={s.id} nowMs={nowMs} />
          </div>
        )}
      </li>
    );
  };

  const section = (label: string) => <p className="label-quiet mt-4 border-t border-border-strong pt-3 text-ink-3 first:mt-2 first:border-t-0 first:pt-0">{label}</p>;

  return (
    <Card id="attention" className="min-w-0 scroll-mt-24 p-5 sm:p-6 lg:col-span-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className={panelTitle}>{top.length > 1 ? `Speak to these ${top.length} today` : top.length ? "Speak to this student today" : "Speak to today"}</h2>
      </div>
      {loadingMore && !nothing && <p className="mt-1 text-sm text-ink-3">Still checking focus time, recordings and portal visits.</p>}
      {followUp && (followUp.cameBack.length > 0 || followUp.stillAway.length > 0) && (
        <p className="mt-2 text-sm text-ink-2">
          <span className="text-ink-3">Since you messaged, last 7 days: </span>
          {followUp.cameBack.length > 0 && <>Came back: <span className="font-semibold text-ink">{names(followUp.cameBack)}</span>. </>}
          {followUp.stillAway.length > 0 && <>Still away: <span className="font-semibold text-ink">{names(followUp.stillAway)}</span>.</>}
        </p>
      )}
      {nothing ? (
        <p className="mt-2 text-base text-ink-2">
          {studentCount === 0 ? (
            <>
              No students here yet. Add them in{" "}
              <Link href="/admin/roster" className="font-semibold text-ink underline underline-offset-4">Roster</Link>.
            </>
          ) : (
            "Everyone is on track, and you've checked in with everyone lately."
          )}
        </p>
      ) : (
        <div className="mt-3">
          {top.length === 0 ? (
            <p className="py-2 text-base text-ink-2">Nobody needs a word right now.</p>
          ) : (
            <ul className="divide-y divide-hairline">
              {top.map((r, i) => (
                row(r, i === 0)
              ))}
            </ul>
          )}
          {rest.length > 0 && (
            <>
              <p className="label-quiet mt-5 text-ink-3">Everyone else</p>
              <button
                type="button"
                onClick={() => setShowRest((v) => !v)}
                aria-expanded={showRest}
                className="-mx-2 flex min-h-11 w-[calc(100%+1rem)] items-center justify-between gap-3 rounded-field px-2 text-left text-base text-ink-2 transition-colors hover:bg-white/[0.025] hover:text-ink"
              >
                <span className="min-w-0 truncate">{smallSummary(rest)}</span>
                <span className="inline-flex shrink-0 items-center gap-2 text-sm tabular-nums text-ink-3">
                  {rest.length}
                  <Icon.ChevronRight className={`h-4 w-4 transition-transform duration-200 motion-reduce:transition-none ${showRest ? "-rotate-90" : "rotate-90"}`} aria-hidden />
                </span>
              </button>
              {showRest && (
                <ul className="divide-y divide-hairline">
                  {rest.map((r) => (
                    row(r)
                  ))}
                </ul>
              )}
            </>
          )}
          {rotation.length > 0 && (
            <>
              {section("Not spoken to lately")}
              <ul className="divide-y divide-hairline">
                {rot.map((r) => (
                  row({ ...r, unanswered: [] })
                ))}
              </ul>
              {!showRotation && rotation.length > ROTATION_TOP && (
                <button type="button" onClick={() => setShowRotation(true)} className="mt-1 min-h-11 text-sm font-semibold text-ink-2 hover:text-ink">
                  Show all {rotation.length}
                </button>
              )}
            </>
          )}
        </div>
      )}
      {away.length > 0 && (
        <p className="mt-3 border-t border-hairline pt-3 text-sm text-ink-3">
          Away for now: {away.map((a) => `${displayName(a.student.username) || a.student.username} until ${ymdLabel(a.until)}`).join(", ")}.
        </p>
      )}
    </Card>
  );
}
