"use client";

import { useEffect, useRef, useState } from "react";
import type { Assignment } from "@/types";
import { useAuth } from "@/lib/auth-context";
import { useDatabase, useStore } from "@/lib/data/store";
import { assignmentsForStudent } from "@/lib/data/selectors";
import { uploadAsImages } from "@/lib/cloudinary";
import { useToast } from "@/components/toast";
import { PageStack } from "@/components/PageStack";
import { PastPaperHomework } from "@/components/student/PastPaperHomework";
import { SOURCES_PREFIX, withoutSourcesLine } from "@/lib/paper-builder";
import { Card, Button, Badge, EmptyState, Icon } from "@/components/ui";
import { formatRelative, formatTimestamp, formatWhen } from "@/lib/time";
import { cn } from "@/lib/cn";
import { useNow } from "@/hooks/useNow";
import { FocusOnThis } from "@/components/student/FocusOnThis";
import { EmptyArt, FinishMoment, PageHeader, ProgressRing, type FinishAction } from "@/components/student/PortalKit";
import { nextOpenTest } from "@/components/student/StudyCoach";

// Replies the student has seen, kept on this phone: assignment id -> the reply's time.
const seenKey = (studentId: string) => `examia.replySeen.${studentId}`;
function readSeen(studentId: string | null): Record<string, string> {
  if (!studentId || typeof window === "undefined") return {};
  try {
    return (JSON.parse(window.localStorage.getItem(seenKey(studentId)) ?? "{}") as Record<string, string>) ?? {};
  } catch {
    return {};
  }
}
function markSeen(studentId: string, assignmentId: string, at: string) {
  try {
    const all = readSeen(studentId);
    all[assignmentId] = at;
    window.localStorage.setItem(seenKey(studentId), JSON.stringify(all));
  } catch {
    /* private mode: the marker just shows again next time */
  }
}
/** Replies older than this aren't called new (so the first visit after this change isn't full of them). */
const NEW_REPLY_MS = 14 * 86_400_000;

/**
 * Weekly assignments. Work is handed in as photos or a PDF and answered with
 * written feedback — assignments are never marked.
 */
export default function StudentAssignmentsPage() {
  const db = useDatabase();
  const { session } = useAuth();
  const studentId = session?.studentId ?? null;

  // RLS already limits what this client can see to the student's own cohort,
  // class and subject, so nothing further needs filtering here.
  // Upcoming first (soonest at the top), then past work, newest first.
  const nowMs = useNow();
  const due = (a: { dueAt: string }) => +new Date(a.dueAt);
  const handedIn = (a: Assignment) => db.assignmentSubmissions.some((s) => s.assignmentId === a.id && s.studentId === studentId);
  const me = studentId ? db.students.find((s) => s.id === studentId) : undefined;
  const mine = me ? assignmentsForStudent(db, me) : db.assignments;
  const past = mine.filter((a) => due(a) < nowMs).sort((a, b) => due(b) - due(a));
  // Handed in on this visit: stays where it is (with its finish) instead of folding into Done.
  const [justIn, setJustIn] = useState<Set<string>>(() => new Set());
  const keep = (id: string) => setJustIn((s) => (s.has(id) ? s : new Set([...s, id])));
  const upcoming = mine.filter((a) => due(a) >= nowMs).sort((a, b) => due(a) - due(b));
  const assignments = [...upcoming, ...past.filter((a) => !handedIn(a) || justIn.has(a.id))];
  // A reply from me the student hasn't seen yet (read on this phone).
  const seen = readSeen(studentId);
  const unread = (a: Assignment) => {
    const sub = db.assignmentSubmissions.find((s) => s.assignmentId === a.id && s.studentId === studentId);
    if (!sub?.feedback?.trim() || !sub.feedbackAt || nowMs - +new Date(sub.feedbackAt) > NEW_REPLY_MS) return false;
    return !seen[a.id] || +new Date(seen[a.id]) < +new Date(sub.feedbackAt);
  };
  // Homework with a new reply stays in the main list for this visit, even
  // once it is read, so it doesn't jump into Done while they read it.
  const [pinned, setPinned] = useState<Set<string>>(() => new Set());
  const newlyUnread = past.filter((a) => handedIn(a) && !pinned.has(a.id) && !justIn.has(a.id) && unread(a));
  if (newlyUnread.length) setPinned(new Set([...pinned, ...newlyUnread.map((a) => a.id)]));
  const assignmentsShown = [...assignments, ...past.filter((a) => handedIn(a) && pinned.has(a.id) && !justIn.has(a.id))];
  // Handed in and past the deadline: folded away, so the list stays short
  // as the weeks go by (and their worksheets don't load until opened).
  const done = past.filter((a) => handedIn(a) && !pinned.has(a.id) && !justIn.has(a.id));

  // The one gold step after handing in: the next piece of work that is due
  // (homework still to hand in, or an open test), soonest first. Overdue
  // homework comes after that; with nothing left, back to Study.
  const test = me ? nextOpenTest(db, me, "") : null;
  const nextAfter = (id: string): FinishAction => {
    const hw = upcoming.find((a) => a.id !== id && !handedIn(a));
    if (hw && (!test || due(hw) <= +new Date(test.closesAt))) return { label: `Next: ${hw.title}`, href: `#a-${hw.id}` };
    if (test) return { label: `Next: ${test.title}`, href: `/test/${test.id}` };
    const late = past.find((a) => a.id !== id && !handedIn(a));
    if (late) return { label: `Next: ${late.title}`, href: `#a-${late.id}` };
    return { label: "Back to Study", href: "/study" };
  };
  const [doneOpen, setDoneOpen] = useState(() => {
    try {
      return done.some((a) => window.location.hash === `#a-${a.id}`);
    } catch {
      return false;
    }
  });

  // Home's "Hand in" and my reply's notification land on that assignment
  // (/assignments#a-<id>), opening Done first if it is in there.
  const landed = useRef(false);
  const doneIds = done.map((a) => a.id).join(",");
  useEffect(() => {
    if (landed.current || !window.location.hash.startsWith("#a-")) return;
    const id = window.location.hash.slice(3);
    if (!doneOpen && doneIds.split(",").includes(id)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDoneOpen(true);
      return;
    }
    const el = document.getElementById(`a-${id}`);
    if (!el) return;
    landed.current = true;
    requestAnimationFrame(() => el.scrollIntoView({ block: "start" }));
  }, [doneOpen, doneIds]);

  if (!studentId) return null;

  return (
    <div className="mx-auto max-w-3xl px-5 pb-16 pt-6 sm:px-6 sm:pt-8">
      <div className="rise space-y-10">
      <PageHeader title="Homework">Hand in your work as photos or a PDF.</PageHeader>

      {assignmentsShown.length === 0 && done.length === 0 ? (
        <EmptyState
          icon={<Icon.Doc />}
          art={<EmptyArt name="empty-all-caught-up" />}
          title="No homework right now"
          message="When I set homework, it appears here with its due date."
        />
      ) : assignmentsShown.length === 0 ? (
        <div className="surface flex items-center gap-4 rounded-card p-5 sm:p-6">
          <p className="text-base font-semibold text-ink">All handed in. Nothing to do right now.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {assignmentsShown.map((a) => (
            <AssignmentCard
              key={a.id}
              assignment={a}
              studentId={studentId}
              lead={a.id === assignments.find((x) => !handedIn(x))?.id}
              newReply={unread(a)}
              next={nextAfter(a.id)}
              onHandIn={keep}
            />
          ))}
        </div>
      )}

      {done.length > 0 && (
        <details open={doneOpen} onToggle={(e) => setDoneOpen(e.currentTarget.open)} className="group">
          <summary className="surface surface-link flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-card px-5 text-base font-semibold text-ink sm:px-6 [&::-webkit-details-marker]:hidden">
            <span>
              Done <span className="ml-1 font-normal text-ink-3 tabular-nums">{done.length}</span>
            </span>
            <Icon.ChevronRight className="h-5 w-5 text-ink-3 transition-transform duration-200 ease-[var(--ease-out)] group-open:rotate-90" />
          </summary>
          {doneOpen && (
            <div className="mt-3 space-y-3">
              {done.map((a) => (
                <AssignmentCard key={a.id} assignment={a} studentId={studentId} next={nextAfter(a.id)} />
              ))}
            </div>
          )}
        </details>
      )}
      </div>
    </div>
  );
}

/** One file up, with two quiet tries more before it counts as failed (phone data drops for a moment). */
async function sendPage(f: File, onProgress: (p: number) => void): Promise<string[]> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await uploadAsImages(f, onProgress);
    } catch (e) {
      if (attempt === 2) throw e;
      onProgress(0);
      await new Promise((r) => setTimeout(r, attempt === 0 ? 1_500 : 4_000));
    }
  }
}

function AssignmentCard({
  assignment,
  studentId,
  lead,
  newReply,
  next,
  onHandIn,
}: {
  assignment: Assignment;
  studentId: string;
  lead?: boolean;
  newReply?: boolean;
  /** The gold step on the finish after handing in. */
  next: FinishAction;
  /** Called just before a hand in is saved, so the page keeps this card in place. */
  onHandIn?: (id: string) => void;
}) {
  const db = useDatabase();
  const store = useStore();
  const { toast } = useToast();
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  // How many files this upload holds and how many are fully up, for "Uploading 2 of 4 pages".
  const [count, setCount] = useState({ done: 0, total: 0, pages: true });
  const fileRef = useRef<HTMLInputElement>(null);
  // The next upload replaces the work instead of adding to it (one wrong photo).
  const replacing = useRef(false);
  // Just handed in: how many pages are in now, for the finish in this card.
  const [finished, setFinished] = useState<number | null>(null);
  const finishRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = finishRef.current;
    if (finished === null || !el) return;
    // Bring the finish into view and give it focus, so a screen reader hears it.
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: "nearest", behavior: still ? "auto" : "smooth" });
  }, [finished]);

  const mine = db.assignmentSubmissions.find(
    (s) => s.assignmentId === assignment.id && s.studentId === studentId,
  );
  const nowMs = useNow();
  const overdue = +new Date(assignment.dueAt) < nowMs;
  const fromPapers = (assignment.instructions ?? "").split("\n").some((l) => l.startsWith(SOURCES_PREFIX));
  const instructions = withoutSourcesLine(assignment.instructions ?? "");
  const subjectName = assignment.subjectId ? db.subjects.find((x) => x.id === assignment.subjectId)?.name : undefined;

  // One removal at a time: a quick double tap must never take out two pages.
  const [removing, setRemoving] = useState(false);
  async function removePage(e: React.MouseEvent<HTMLButtonElement>) {
    const url = e.currentTarget.dataset.url;
    if (!mine || !url || removing) return;
    const before = mine.fileUrls;
    const i = before.indexOf(url);
    if (i < 0) return;
    setRemoving(true);
    try {
      await store.submitAssignment(assignment.id, studentId, before.filter((u) => u !== url));
      toast(`Page ${i + 1} removed.`, "default", {
        label: "Undo",
        onClick: () =>
          void store
            .submitAssignment(assignment.id, studentId, before)
            .catch(() => toast("Couldn't put that page back. Check your internet, then add it again.", "error")),
      });
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't remove it. Try again.", "error");
    } finally {
      setRemoving(false);
    }
  }

  // A new reply counts as read once most of it has been on screen.
  const replyRef = useRef<HTMLDivElement>(null);
  const feedbackAt = mine?.feedbackAt;
  useEffect(() => {
    const el = replyRef.current;
    if (!newReply || !el || !feedbackAt || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        markSeen(studentId, assignment.id, feedbackAt);
        io.disconnect();
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [newReply, feedbackAt, studentId, assignment.id]);

  // Pages that uploaded but didn't save (the hand-in itself failed).
  const [unsaved, setUnsaved] = useState<string[] | null>(null);
  // Pages that never went up. The photos themselves stay here: one taken straight
  // from the camera is often nowhere else on the phone, so "add it again" lost it.
  const [unsent, setUnsent] = useState<{ files: File[]; replace: boolean } | null>(null);
  function sendAgain() {
    if (!unsent) return;
    setUnsent(null);
    void addFiles(unsent.files, unsent.replace);
  }
  async function saveAgain() {
    if (!unsaved) return;
    setUploading(true);
    try {
      onHandIn?.(assignment.id);
      await store.submitAssignment(assignment.id, studentId, unsaved);
      setFinished(unsaved.length);
      setUnsaved(null);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Not handed in. Check your internet and try again.", "error");
    } finally {
      setUploading(false);
    }
  }

  async function addFiles(files: File[], replace = false) {
    const accepted = files.filter((f) => f.type.startsWith("image/") || f.type === "application/pdf");
    if (!accepted.length) {
      toast("Images or PDFs only, please.", "error");
      return;
    }
    setUploading(true);
    setProgress(0);
    setCount({ done: 0, total: accepted.length, pages: accepted.every((f) => f.type.startsWith("image/")) });
    // The full page list once the photos are up, kept if saving it fails, so a
    // weak signal at that last step never means uploading everything again.
    let list: string[] | null = null;
    let failed: File[] = [];
    try {
      const parts = accepted.map(() => 0);
      // Two at a time: ten photos at once on phone data often stalled and failed together.
      const results: PromiseSettledResult<string[]>[] = new Array(accepted.length);
      let next = 0;
      const worker = async () => {
        while (next < accepted.length) {
          const i = next++;
          results[i] = await sendPage(accepted[i], (p) => {
            parts[i] = p;
            setProgress(parts.reduce((a, b) => a + b, 0) / parts.length);
          }).then(
            (value) => ({ status: "fulfilled" as const, value }),
            (reason: unknown) => ({ status: "rejected" as const, reason }),
          );
          setCount((c) => ({ ...c, done: c.done + 1 }));
        }
      };
      await Promise.all([worker(), worker()]);
      const pages = results.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
      failed = accepted.filter((_, i) => results[i].status === "rejected");
      if (!pages.length) throw new Error("Nothing uploaded. Check your internet and try again.");
      list = [...(replace ? [] : (unsaved ?? mine?.fileUrls ?? [])), ...pages];
      onHandIn?.(assignment.id);
      await store.submitAssignment(assignment.id, studentId, list);
      setUnsaved(null);
      // Replacing one wrong photo is a fix, not a finish: a toast says it is done.
      // Pages still to send: no finish yet, the note under the button says what is left.
      if (failed.length) return;
      if (replace) toast("Replaced.", "success");
      else setFinished(list.length);
    } catch (err) {
      if (list) setUnsaved(list);
      toast(err instanceof Error ? err.message : "Upload failed. Try again.", "error");
    } finally {
      // What arrived is in place already, so the rest is added to it, never swapped in.
      if (failed.length) setUnsent((cur) => ({ files: [...(cur?.files ?? []), ...failed], replace: replace && !list }));
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <Card id={`a-${assignment.id}`} className="scroll-mt-24 p-5 sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-sm font-medium text-ink-3">{subjectName ?? "Homework"}</p>
        {newReply ? (
          <Badge tone="success">New reply</Badge>
        ) : mine ? (
          <Badge tone={+new Date(mine.submittedAt) > +new Date(assignment.dueAt) ? "neutral" : "success"}>{+new Date(mine.submittedAt) > +new Date(assignment.dueAt) ? "Handed in late" : "Handed in"}</Badge>
        ) : (
          overdue && <Badge tone="error">Overdue</Badge>
        )}
      </div>
      <h2 className="mt-1.5 text-base font-semibold leading-snug text-ink">{assignment.title}</h2>
      {/* Still to hand in: how long is left first, as Home and Tests say it, then the date. */}
      <p className={cn("mt-1 text-sm tabular-nums", overdue && !mine ? "font-semibold text-error" : "text-ink-2")}>
        {!mine && !overdue ? (
          <>
            Due {formatRelative(assignment.dueAt, nowMs)} <span className="text-ink-3">, {formatWhen(assignment.dueAt)}</span>
          </>
        ) : (
          <>Due {formatWhen(assignment.dueAt)}</>
        )}
      </p>
      {/* Past paper homework: the line naming the papers is for Hamza only. */}
      {instructions && <p className="mt-3 max-w-[65ch] whitespace-pre-wrap text-base leading-relaxed text-ink-2">{instructions}</p>}

      {assignment.attachments.length > 0 && (
        <div className="mt-4">
          {fromPapers ? <PastPaperHomework urls={assignment.attachments} /> : <PageStack urls={assignment.attachments} label="Worksheet" />}
        </div>
      )}

      {/* While the finish shows, the pages wait behind "See your pages". */}
      {mine && mine.fileUrls.length > 0 && finished === null && (
        <div className="mt-5 border-t border-hairline pt-4">
          <p className="mb-2 text-sm tabular-nums text-ink-3">
            Your work: {mine.fileUrls.length} {mine.fileUrls.length === 1 ? "page" : "pages"}, handed in {formatTimestamp(mine.submittedAt)}
          </p>
          <PageStack urls={mine.fileUrls} label="Your work" />
          {/* Wrong photo? Take it out (or swap the only one), until Hamza has replied. */}
          {!mine.feedback && mine.fileUrls.length === 1 && (
            <button
              type="button"
              disabled={uploading}
              onClick={() => {
                replacing.current = true;
                fileRef.current?.click();
              }}
              className="mt-3 inline-flex h-11 items-center gap-1.5 rounded-full border border-border-strong px-4 text-sm font-semibold text-ink-2 transition-colors duration-150 hover:border-ink-3 hover:text-ink disabled:opacity-40"
            >
              <Icon.Refresh className="h-4 w-4" /> Replace this photo
            </button>
          )}
          {!mine.feedback && mine.fileUrls.length > 1 && (
            <ul className="mt-3 flex flex-wrap gap-2" aria-label="Remove a page">
              {mine.fileUrls.map((url, i) => (
                <li key={url}>
                  <button
                    type="button"
                    disabled={uploading || removing}
                    data-url={url}
                    onClick={(e) => void removePage(e)}
                    className="inline-flex h-11 items-center gap-1.5 rounded-full border border-border-strong px-4 text-sm font-semibold text-ink-2 transition-colors duration-150 hover:border-error hover:text-error disabled:opacity-40"
                  >
                    <Icon.Close className="h-4 w-4" /> Remove page {i + 1}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {mine?.feedback && (
        <div ref={replyRef} className="mt-4 rounded-tile bg-surface-2 p-4">
          <p className="label-quiet text-ink-3">My feedback</p>
          <p className="mt-1.5 whitespace-pre-wrap text-base leading-relaxed text-ink">{mine.feedback}</p>
        </div>
      )}

      {finished !== null && (
        <div ref={finishRef} tabIndex={-1} className="mt-6 scroll-mb-28 scroll-mt-24 animate-fade-up border-t border-hairline pt-6 outline-none">
          <FinishMoment
            mark="tick"
            title="Handed in."
            facts={finished > 0 ? [{ value: finished, label: finished === 1 ? "Page handed in" : "Pages handed in" }] : undefined}
            primary={next}
            secondary={{ label: finished === 1 ? "See your page" : "See your pages", onClick: () => setFinished(null) }}
          />
        </div>
      )}

      <div className={cn("mt-5", finished !== null && "hidden")}>
        <input
          ref={fileRef}
          type="file"
          accept="image/*,application/pdf"
          multiple
          className="sr-only"
          onChange={(e) => {
            const replace = replacing.current;
            replacing.current = false;
            void addFiles(Array.from(e.target.files ?? []), replace);
          }}
          aria-label="Upload your work"
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={mine || !lead ? "secondary" : "primary"}
            loading={uploading}
            onClick={() => {
              replacing.current = false;
              fileRef.current?.click();
            }}
          >
            <Icon.Camera className="h-4 w-4" /> {mine ? "Add more pages" : overdue ? "Hand in late" : "Hand in work"}
          </Button>
          {!mine && <FocusOnThis kind="homework" title={assignment.title} subject={subjectName} id={assignment.id} />}
        </div>
        {uploading && (
          // Progress is a ring, never a bar: it fills with what has been sent and closes only when all is up.
          <div className="mt-2.5 flex items-center gap-2.5" role="status">
            <span aria-hidden className="inline-flex">
              <ProgressRing done={progress} total={1} size={20} stroke={2.5} />
            </span>
            <span className="text-sm font-semibold tabular-nums text-ink-2">
              {progress >= 0.99
                ? "Almost done…"
                : count.total <= 1
                  ? `Uploading your ${count.pages ? "page" : "file"}`
                  : `Uploading ${Math.min(count.done + 1, count.total)} of ${count.total} ${count.pages ? "pages" : "files"}`}
            </span>
          </div>
        )}
        {unsaved && !uploading && (
          <div role="alert" className="mt-3 rounded-tile border border-warning/35 bg-warning-soft p-4">
            <p className="text-sm text-ink">Your photos uploaded, but they didn&apos;t reach me. Check your internet, then tap Try again.</p>
            <Button variant="secondary" className="mt-3" onClick={() => void saveAgain()}>
              <Icon.Refresh className="h-4 w-4" /> Try again
            </Button>
          </div>
        )}
        {unsent && !unsaved && !uploading && (
          <div role="alert" className="mt-3 rounded-tile border border-warning/35 bg-warning-soft p-4">
            <p className="text-sm text-ink">
              {unsent.files.length === 1 ? "1 page didn\u2019t upload. It\u2019s" : `${unsent.files.length} pages didn\u2019t upload. They\u2019re`} still here, so stay on this page. Check your internet, then tap Send again.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="secondary" onClick={sendAgain}>
                <Icon.Refresh className="h-4 w-4" /> Send again
              </Button>
              <Button variant="ghost" onClick={() => setUnsent(null)}>
                Leave {unsent.files.length === 1 ? "it" : "them"} out
              </Button>
            </div>
          </div>
        )}
        {mine?.feedback && <p className="mt-2 text-sm text-ink-3">I&apos;ve already replied. If you add pages, message me so I see them.</p>}
        {/* One line of small print: the button already says "Hand in late" when it is late. */}
        {!mine && !uploading && <p className="mt-2 text-sm text-ink-3">A clear photo of each page, or one PDF.</p>}
      </div>
    </Card>
  );
}
