"use client";

/**
 * ============================================================================
 * THE SINGLE DATA SEAM (Supabase-backed).
 *
 * Every read and write in the app goes through this module. It keeps an
 * in-memory cache of the database (hydrated from Supabase per session, scoped by
 * Row-Level Security) so the rest of the app can stay synchronous: components
 * read `useDatabase()` and call store actions without awaiting. Actions update
 * the cache optimistically (using client-generated UUIDs so returned ids are
 * available immediately) and persist to Supabase in the background; failures are
 * surfaced through the registered error reporter.
 *
 * Security notes:
 *  - MCQ grading runs in a Postgres trigger; answer keys live in question_keys
 *    (admin-only) and are merged into the cache from there (admin) or from the
 *    student's own released answers (student). They never load mid-test.
 *  - Privileged user provisioning goes through the `admin-users` edge function.
 * ============================================================================
 */
import { useSyncExternalStore } from "react";
import { syncAsLevels } from "@/lib/grading";
import { isFullyGraded } from "@/lib/scoring";
import type {
  Activity,
  ActivityType,
  Announcement,
  Assignment,
  AssignmentSubmission,
  AttendanceDay,
  AttendanceMonth,
  AttendanceStatus,
  ReportRecord,
  ReminderSent,
  Answer,
  ClassItem,
  Cohort,
  CohortColor,
  Note,
  NoteAssignment,
  Question,
  Annotation,
  Annotations,
  QuestionBankItem,
  QuestionCommon,
  QuestionVariant,
  Student,
  SubjectItem,
  Submission,
  Test,
  TestStatus,
} from "@/types";
import type { RealtimeChannel } from "@supabase/supabase-js";
import type { Database } from "@/lib/data/seed";
import { lateWindows } from "@/lib/data/selectors";
import { isReportLinkLive, reportLinkExpiry } from "@/lib/report-data";
import { DEMO } from "@/lib/demo";
import { supabase } from "@/lib/supabase";
import { keepSame } from "@/lib/same";
import { TIDY_MAX, TIDY_TYPES, findDoubledNotices, isUuid, stillExtra, type DoubledNotice, type NoticeRow } from "@/lib/doubled-notices";
import { cleanLevels, type LevelSubjects } from "@/lib/levels";
import { displayName } from "@/lib/display-name";
import { clearSnapshot, writeSnapshot, type Snapshot } from "@/lib/data/snapshot";

/**
 * How long a realtime channel is held open after its last subscriber leaves.
 * Covers a StrictMode remount and route-to-route handoff without closing and
 * immediately reopening the socket.
 */
const CHANNEL_TEARDOWN_MS = 5_000;

/** A shared realtime channel and the number of live subscribers holding it. */
type ChannelEntry = {
  channel: RealtimeChannel;
  refs: number;
  teardown: ReturnType<typeof setTimeout> | null;
};

/**
 * Discriminated "create" shapes. `Omit<Question, …>` collapses the variant union
 * (TS keeps only common keys), so we rebuild the union explicitly to read
 * type-specific fields (options/correctIndex/maxLength).
 */
type QuestionInput = Omit<QuestionCommon, "id"> & QuestionVariant;
type BankInput = Omit<QuestionCommon, "id"> & QuestionVariant & { subject: string };

/**
 * The same uuid every time for the same (kind, test, cohort): used as the feed
 * row id for one-off announcements, so the primary key refuses a second copy.
 * A 128 bit string hash (cyrb128) laid out as a uuid; not secret, only stable.
 */
function stableActivityId(kind: string, testId: string, cohortId: string | null | undefined): string {
  const key = `${kind}|${testId}|${cohortId ?? "all"}`;
  let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
  for (let i = 0; i < key.length; i++) {
    const k = key.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  h1 ^= h2 ^ h3 ^ h4;
  h2 ^= h1;
  h3 ^= h1;
  h4 ^= h1;
  const hex = [h1, h2, h3, h4].map((n) => (n >>> 0).toString(16).padStart(8, "0")).join("");
  // Version 8 ("custom") and the RFC 4122 variant, so it is a well formed uuid.
  const v = `${hex.slice(0, 12)}8${hex.slice(13, 16)}${((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16)}${hex.slice(17)}`;
  return `${v.slice(0, 8)}-${v.slice(8, 12)}-${v.slice(12, 16)}-${v.slice(16, 20)}-${v.slice(20, 32)}`;
}

function genId(): string {
  // Supabase columns are uuid; generating client-side keeps action returns sync.
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  // Fallback (older runtimes): RFC4122-ish.
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

const EMPTY: Database = {
  activities: [],
  cohorts: [],
  students: [],
  tests: [],
  submissions: [],
  announcements: [],
  bank: [],
  classes: [],
  assignments: [],
  assignmentSubmissions: [],
  reports: [],
  remindersSent: [],
  attendanceDays: [],
  attendanceMonths: [],
  subjects: [],
  notes: [],
  noteAssignments: [],
};

// ---------------------------------------------------------------------------
// Row <-> domain mappers (snake_case columns <-> camelCase types).
// ---------------------------------------------------------------------------
type Row = Record<string, unknown>;

/**
 * Supabase sends at most 1,000 rows per request. Tables that keep growing
 * (submissions, attendance, hand-ins) are read in pages, so nothing past row
 * 1,000 silently goes missing a few weeks into term.
 */
const PAGE = 1000;
async function allRows(
  page: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>,
): Promise<{ data: Row[] | null; error: { message: string } | null }> {
  // The first page on its own; if it's full, the next pages four at a time
  // side by side instead of one after another (attendance, reminders and
  // reports grow every day, and each trip from Pakistan costs a few hundred ms).
  const first = await page(0, PAGE - 1);
  if (first.error) return { data: null, error: first.error };
  const rows: Row[] = [...((first.data as Row[] | null) ?? [])];
  if (rows.length < PAGE) return { data: rows, error: null };
  for (let from = PAGE; ; from += PAGE * 4) {
    const batch = await Promise.all([0, 1, 2, 3].map((i) => page(from + i * PAGE, from + (i + 1) * PAGE - 1)));
    for (const r of batch) {
      // Asking past the last row can come back as "range not satisfiable": that just means the end.
      if (r.error && /range/i.test(r.error.message)) return { data: rows, error: null };
      if (r.error) return { data: null, error: r.error };
      const got = (r.data as Row[] | null) ?? [];
      rows.push(...got);
      if (got.length < PAGE) return { data: rows, error: null };
    }
  }
}

const mapCohort = (r: Row, classIds: string[] = [], subjectIds: string[] = []): Cohort => ({
  id: r.id as string,
  name: r.name as string,
  color: r.color as CohortColor,
  classIds,
  subjectIds,
  createdAt: r.created_at as string,
  active: (r.active as boolean) ?? true,
});

const mapStudent = (r: Row, classIds: string[] = [], subjectIds: string[] = []): Student => ({
  id: r.id as string,
  username: r.username as string,
  email: (r.email as string) ?? undefined,
  whatsapp: (r.whatsapp as string) ?? undefined,
  phone: (r.phone as string) ?? undefined,
  photoUrl: (r.photo_url as string) ?? undefined,
  cohortId: (r.cohort_id as string) ?? "",
  classIds,
  subjectIds,
  createdAt: r.created_at as string,
});

const mapClass = (r: Row): ClassItem => ({
  id: r.id as string,
  name: r.name as string,
  createdAt: r.created_at as string,
});

const mapSubject = (r: Row): SubjectItem => ({
  id: r.id as string,
  name: r.name as string,
  createdAt: r.created_at as string,
});

const mapNote = (r: Row): Note => ({
  id: r.id as string,
  title: r.title as string,
  fileUrl: r.file_url as string,
  fileType: r.file_type as string,
  fileName: r.file_name as string,
  createdAt: r.created_at as string,
});

const mapNoteAssignment = (r: Row): NoteAssignment => ({
  id: r.id as string,
  noteId: r.note_id as string,
  cohortId: r.cohort_id as string,
  classId: (r.class_id as string) ?? null,
  subjectId: (r.subject_id as string) ?? null,
  createdAt: r.created_at as string,
});

function mapQuestion(r: Row, correctIndex: number | undefined): Question {
  const base = {
    id: r.id as string,
    prompt: r.prompt as string,
    marks: r.marks as number,
    topic: r.topic as string,
    attachments: ((r.attachment_urls as string[]) ?? []).filter(Boolean),
    order: (r.sort_order as number) ?? 0,
  };
  if (r.type === "mcq") {
    // -1 means "withheld" — the student client has no key until results release.
    return { ...base, type: "mcq", options: (r.options as string[]) ?? [], correctIndex: correctIndex ?? -1 };
  }
  if (r.type === "text") {
    return {
      ...base,
      type: "text",
      maxLength: (r.max_length as number) ?? undefined,
      showCounter: (r.show_counter as boolean) ?? undefined,
    };
  }
  return { ...base, type: "photo" };
}

/**
 * Every answer column except the marker's pen strokes. The strokes are by far
 * the heaviest part of a paper (6 MB of the console's 7 MB in Nov 2026), so
 * the full load leaves them out and a paper's strokes are fetched when it is
 * opened (loadAnnotations). Keep in step with the answers table.
 */
const ANSWERS_LIGHT = "answers(id,submission_id,question_id,type,selected_index,text,photo_url,marks_awarded,is_correct,correct_index,feedback,created_at,photo_urls)";

const mapAnswer = (r: Row): Answer => {
  // photo_urls is the full set; photo_url stays the first image so any code
  // still reading the single URL (grading, results, evaluation) is unaffected.
  const urls = ((r.photo_urls as string[]) ?? []).filter(Boolean);
  const first = (r.photo_url as string) ?? undefined;
  return {
    questionId: r.question_id as string,
    type: r.type as Answer["type"],
    selectedIndex: (r.selected_index as number) ?? undefined,
    correctIndex: (r.correct_index as number) ?? undefined,
    text: (r.text as string) ?? undefined,
    photoDataUrl: first ?? urls[0],
    photoUrls: urls.length ? urls : first ? [first] : undefined,
    annotations: (r.annotations as Annotations) ?? undefined,
    marksAwarded: (r.marks_awarded as number) ?? undefined,
    feedback: (r.feedback as string) ?? undefined,
  };
};

const mapAssignment = (r: Row): Assignment => ({
  id: r.id as string,
  title: r.title as string,
  instructions: (r.instructions as string) ?? undefined,
  attachments: ((r.attachment_urls as string[]) ?? []).filter(Boolean),
  dueAt: r.due_at as string,
  cohortId: (r.cohort_id as string) ?? null,
  classId: (r.class_id as string) ?? null,
  subjectId: (r.subject_id as string) ?? null,
  createdAt: r.created_at as string,
});

const mapAssignmentSubmission = (r: Row): AssignmentSubmission => ({
  id: r.id as string,
  assignmentId: r.assignment_id as string,
  studentId: r.student_id as string,
  fileUrls: ((r.file_urls as string[]) ?? []).filter(Boolean),
  submittedAt: r.submitted_at as string,
  feedback: (r.feedback as string) ?? undefined,
  feedbackAt: (r.feedback_at as string) ?? undefined,
});

const mapReminderSent = (r: Row): ReminderSent => ({
  id: r.id as string,
  studentId: r.student_id as string,
  kind: r.kind as string,
  ref: r.ref as string,
  sentAt: r.sent_at as string,
});

const mapReport = (r: Row): ReportRecord => ({
  id: r.id as string,
  studentId: r.student_id as string,
  month: r.month as string,
  token: r.token as string,
  pdfUrl: r.pdf_url as string,
  teacherNote: (r.teacher_note as string) ?? undefined,
  createdAt: r.created_at as string,
  expiresAt: r.expires_at as string,
  sentAt: (r.sent_at as string) ?? undefined,
});

const mapAttendanceDay = (r: Row): AttendanceDay => ({
  id: r.id as string,
  studentId: r.student_id as string,
  classId: (r.class_id as string) ?? null,
  date: r.on_date as string,
  status: r.status as AttendanceStatus,
});

/** The feed plus any late-window rows it was missing, newest first. */
const withLate = (feed: Activity[], late: Activity[]) => {
  const have = new Set(feed.map((a) => a.id));
  const extra = late.filter((a) => !have.has(a.id));
  return extra.length ? [...feed, ...extra].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)) : feed;
};

const mapAttendanceMonth = (r: Row): AttendanceMonth => ({
  id: r.id as string,
  studentId: r.student_id as string,
  month: r.month as string,
  percent: Number(r.percent),
});

const mapActivity = (r: Row): Activity => ({
  id: r.id as string,
  type: r.type as ActivityType,
  title: r.title as string,
  description: (r.description as string) ?? undefined,
  studentId: (r.student_id as string) ?? undefined,
  testId: (r.test_id as string) ?? undefined,
  noteId: (r.note_id as string) ?? undefined,
  submissionId: (r.submission_id as string) ?? undefined,
  cohortId: (r.cohort_id as string) ?? null,
  classId: (r.class_id as string) ?? null,
  subjectId: (r.subject_id as string) ?? null,
  link: (r.link as string) ?? undefined,
  audience: r.audience as Activity["audience"],
  readBy: (r.read_by as string[]) ?? [],
  clearedBy: (r.cleared_by as string[]) ?? [],
  createdAt: r.created_at as string,
});

const mapSubmission = (r: Row): Submission => ({
  id: r.id as string,
  testId: r.test_id as string,
  studentId: r.student_id as string,
  status: r.status as Submission["status"],
  startedAt: r.started_at as string,
  submittedAt: (r.submitted_at as string) ?? undefined,
  autoSubmitted: (r.auto_submitted as boolean) ?? undefined,
  late: (r.late as boolean) ?? undefined,
  durationSeconds: (r.duration_seconds as number) ?? undefined,
  releasedAt: (r.released_at as string) ?? undefined,
  answers: ((r.answers as Row[]) ?? []).map(mapAnswer),
});

const mapAnnouncement = (r: Row): Announcement => ({
  id: r.id as string,
  body: r.body as string,
  pinned: r.pinned as boolean,
  cohortId: (r.cohort_id as string) ?? null,
  createdAt: r.created_at as string,
  dismissedBy: (r.dismissed_by as string[]) ?? [],
});

function mapBank(r: Row): QuestionBankItem {
  const base = {
    id: r.id as string,
    subject: r.subject as string,
    prompt: r.prompt as string,
    marks: r.marks as number,
    topic: r.topic as string,
    attachments: ((r.attachment_urls as string[]) ?? []).filter(Boolean),
  };
  if (r.type === "mcq") {
    return { ...base, type: "mcq", options: (r.options as string[]) ?? [], correctIndex: (r.correct_index as number) ?? 0 };
  }
  if (r.type === "text") {
    return {
      ...base,
      type: "text",
      maxLength: (r.max_length as number) ?? undefined,
      showCounter: (r.show_counter as boolean) ?? undefined,
    };
  }
  return { ...base, type: "photo" };
}

// Domain -> insert/update row shapes.
function questionToRow(testId: string, id: string, q: Omit<Question, "id" | "order">, order: number): Row {
  const v = q as QuestionInput;
  return {
    id,
    test_id: testId,
    type: v.type,
    prompt: v.prompt,
    marks: v.marks,
    topic: v.topic,
    options: v.type === "mcq" ? v.options : null,
    max_length: v.type === "text" ? v.maxLength ?? null : null,
    show_counter: v.type === "text" ? v.showCounter ?? null : null,
    attachment_urls: v.attachments ?? [],
    sort_order: order,
  };
}

function testPatchToRow(patch: Partial<Omit<Test, "id" | "createdAt" | "questions">>): Row {
  const row: Row = {};
  if (patch.title !== undefined) row.title = patch.title;
  if (patch.subject !== undefined) row.subject = patch.subject;
  if (patch.durationMinutes !== undefined) row.duration_minutes = patch.durationMinutes;
  if (patch.uploadMinutes !== undefined) row.upload_minutes = patch.uploadMinutes;
  if (patch.cohortId !== undefined) row.cohort_id = patch.cohortId;
  if (patch.classId !== undefined) row.class_id = patch.classId;
  if (patch.subjectId !== undefined) row.subject_id = patch.subjectId;
  if (patch.opensAt !== undefined) row.opens_at = patch.opensAt;
  if (patch.closesAt !== undefined) row.closes_at = patch.closesAt;
  if (patch.testCode !== undefined) row.test_code = patch.testCode;
  if (patch.status !== undefined) row.status = patch.status;
  return row;
}

/** What a staff sign-in reads of a student: no phone, WhatsApp or email. */
const STUDENT_FOR_STAFF = "id,username,photo_url,cohort_id,created_at";
/** Feed rows that say what a student opened or did on their own: never loaded for staff. */
const STAFF_NEVER: ActivityType[] = ["test_started", "notes_accessed", "notes_downloaded", "well_built"];
/** The same data with everything that is Hamza's alone taken out (see Store.setStaff). */
function forStaff(db: Database): Database {
  return {
    ...db,
    students: db.students.map((s) => ({ ...s, phone: undefined, whatsapp: undefined, email: undefined })),
    activities: db.activities.filter((a) => !STAFF_NEVER.includes(a.type)),
    reports: [],
    remindersSent: [],
  };
}

/** Feed rows hydrate reads in full: the live feed's 100 row trim never drops them. */
const ALWAYS_KEPT = new Set<string>(["test_reopened", "student_in_person", "student_subject_joined", "student_joined_class", "well_built"]);

/** What run() reads from a finished write. */
type WriteResult = { error: { message: string } | null };

/** Marking saves on this device: all in, some on their way, or one that keeps failing. */
export type SaveState = "saved" | "saving" | "failed";
/** What one answer's marking save carries: only the newest value of each part. */
type MarkingPart = { marks?: number | null; feedback?: string; strokes?: Record<string, Annotation[]>; order?: string[] };
/** One answer's marking not yet in the database (see Store.queue). */
type Outgoing = MarkingPart & {
  sub: string;
  q: string;
  /** The answer row doesn't exist yet (a question added after hand in): the first save creates it. */
  create?: Answer["type"];
  /** The values on their way right now. */
  flight?: MarkingPart;
  sending: boolean;
  tries: number;
  timer: ReturnType<typeof setTimeout> | null;
};

/**
 * addStudent made the sign in account, but its levels or subjects didn't
 * save. The student exists (with the password just set), so the screen still
 * shows the login, and says to open the student and save their levels again.
 */
export class StudentLinksError extends Error {
  constructor(public studentId: string) {
    super("Account made, but their level and subjects were not added. Send the login, then open the student and save their level and subjects again.");
    this.name = "StudentLinksError";
  }
}

// ---------------------------------------------------------------------------
class Store {
  private state: Database = EMPTY;
  private listeners = new Set<() => void>();
  ready = false;
  private report: (msg: string) => void = (m) => console.error("[store]", m);

  setErrorReporter(fn: (msg: string) => void) {
    this.report = fn;
  }

  /**
   * Writes still on their way to the database, and a count of all writes.
   * A refresh that started before a write must not land after it and put the
   * old value back (a mark or a toggle flicking back), so such a refresh is
   * thrown away and quietly re-run.
   */
  private pendingWrites = 0;
  private writeCount = 0;
  private staleSkips = 0;
  /**
   * Goes up on every sign-out. Anything still loading for the person who just
   * left checks it before touching the cache, so on a shared phone their rows
   * can never land in the next person's portal (or its saved copy).
   */
  private epoch = 0;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  getSnapshot = () => this.state;
  getReady = () => this.ready;

  private notify() {
    syncAsLevels(this.state.classes ?? [], this.state.students ?? []);
    this.listeners.forEach((l) => l());
  }
  /**
   * Change the data. Only the lists the change actually touches are copied
   * (on first use); every other list stays the very same object, so a mark or
   * a register tick no longer copies every paper and pen stroke in memory,
   * and screens that use only the untouched lists don't redraw.
   */
  private commit(mutator: (draft: Database) => void) {
    const base = this.state as unknown as Record<string, unknown>;
    const next = { ...base } as Record<string, unknown>;
    const copied = new Set<string>();
    const draft = new Proxy(next, {
      get(target, key, receiver) {
        if (typeof key === "string" && !copied.has(key) && Object.prototype.hasOwnProperty.call(base, key)) {
          copied.add(key);
          const v = base[key];
          if (v !== null && typeof v === "object") target[key] = structuredClone(v);
        }
        return Reflect.get(target, key, receiver);
      },
      set(target, key, value) {
        if (typeof key === "string") copied.add(key);
        target[key as string] = value;
        return true;
      },
      deleteProperty(target, key) {
        if (typeof key === "string") copied.add(key);
        return Reflect.deleteProperty(target, key);
      },
    });
    mutator(draft as unknown as Database);
    this.state = next as unknown as Database;
    this.notify();
    this.saveSoon();
  }

  /**
   * The same as commit, for a change inside one paper. Marking changes one
   * answer at a time: only that paper is copied, not every paper in memory on
   * each key press, and the other papers stay the same objects.
   */
  private commitPaper(id: string, change: (paper: Submission) => void) {
    const list = this.state.submissions;
    const i = list.findIndex((x) => x.id === id);
    if (i < 0) return;
    const paper = structuredClone(list[i]);
    change(paper);
    const submissions = list.slice();
    submissions[i] = paper;
    this.state = { ...this.state, submissions };
    this.notify();
    this.saveSoon();
  }

  // ---- On-device copy (lib/data/snapshot.ts) ---------------------------
  private owner: { userId: string; session: Snapshot["session"] } | null = null;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  /** Whose portal this is, so the saved copy is only ever shown to them. */
  setOwner(userId: string, session: Snapshot["session"]) {
    this.owner = { userId, session };
    this.saveSoon(1000);
  }
  /** Show the last saved copy straight away; the real load replaces it. */
  restore(snap: Snapshot) {
    this.state = this.staff ? forStaff(snap.db) : snap.db;
    this.ready = true;
    this.restored = true;
    this.notify();
  }
  /** True while the screen shows the saved copy and fresh data hasn't arrived. */
  restored = false;
  private saveSoon(ms = 5000) {
    if (DEMO || !this.owner || !this.ready) return;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      if (!this.owner) return;
      void writeSnapshot({ userId: this.owner.userId, session: this.owner.session, db: this.state });
    }, ms);
  }
  /** Fire-and-forget a Supabase write; surface failures through the reporter. */
  private run(p: PromiseLike<{ error: { message: string } | null }>, label: string) {
    this.pendingWrites++;
    this.writeCount++;
    Promise.resolve(p)
      .then(({ error }) => {
        if (error) this.failed(`${label}: ${error.message}`);
      })
      .catch((e) => this.failed(`${label}: ${String(e)}`))
      .finally(() => {
        this.pendingWrites--;
      });
  }
  /**
   * A save didn't reach the database. Say so, and on Hamza's side re-read
   * shortly after, so the screen goes back to what is really saved instead of
   * showing a mark or a tick that would vanish on the next visit.
   */
  private failed(msg: string) {
    this.report(msg);
    if (this.audience === "admin" && this.ready) this.softRefresh(3000);
  }
  /** A calm note rather than an error (shown in the info style). */
  private calm(msg: string) {
    this.report(`info: ${msg}`);
  }

  // ---- Marking saves (marks, comments, pen strokes) -------------------------
  /**
   * Each answer's unsent marking, newest value only. One save per answer is on
   * its way at a time, so "1" then "15" can never land the wrong way round. A
   * save that fails stays here and tries again quietly, and a re-read puts it
   * back on screen (withUnsent), so it never looks lost or looks saved when it
   * isn't. Only while the tab is open: an old mark is never replayed later.
   */
  private outbox = new Map<string, Outgoing>();
  private saveListeners = new Set<() => void>();
  private saveState: SaveState = "saved";
  private saveWaiters: Array<{ sub: string; done: (ok: boolean) => void }> = [];
  /** Strokes rubbed out on this device, per answer: a merge never brings them back. */
  private strokesGone = new Map<string, Set<string>>();
  /** When each answer's saved strokes were last read or written here. */
  private strokesSeenAt = new Map<string, number>();
  /** Tests already told about a late sitter this session (said once, not per paper). */
  private lateSaid = new Set<string>();
  /** When each answer's marking last reached the database from here: an older read must not undo it. */
  private savedAt = new Map<string, number>();
  /**
   * Papers whose release is waiting for their saves, each with its own ticket.
   * "Mark again" (or a hold) takes a paper out, and that waiting release then
   * never goes out; releasing again gives a new ticket, so only the newest goes.
   */
  private pendingRelease = new Map<string, number>();
  private releaseTicket = 0;
  /** A ticket for this release; `still(ticket)` is true while it may go out. */
  private holdForSaves(id: string) {
    const ticket = ++this.releaseTicket;
    this.pendingRelease.set(id, ticket);
    return {
      still: () => this.pendingRelease.get(id) === ticket,
      done: () => {
        if (this.pendingRelease.get(id) === ticket) this.pendingRelease.delete(id);
      },
    };
  }

  /** This answer was saved from here since `since`, or is still being saved: a read from then is older. */
  private fresherHere(key: string, since: number): boolean {
    return (this.savedAt.get(key) ?? 0) >= since || this.outbox.has(key);
  }

  /** True while any mark, comment or stroke is still on its way (sign out asks first). */
  pendingSaves(): boolean {
    return this.outbox.size > 0;
  }

  subscribeSaves = (fn: () => void) => {
    this.saveListeners.add(fn);
    return () => {
      this.saveListeners.delete(fn);
    };
  };
  getSaveState = () => this.saveState;

  private savesChanged() {
    const list = [...this.outbox.values()];
    // A paper waiting to be released goes once its saves are in, and is held if one keeps failing.
    this.saveWaiters = this.saveWaiters.filter((w) => {
      const mine = list.filter((o) => o.sub === w.sub);
      if (!mine.length) w.done(true);
      else if (mine.some((o) => o.tries >= 3 && !o.sending)) w.done(false);
      else return true;
      return false;
    });
    const next: SaveState = list.some((o) => o.tries >= 3) ? "failed" : list.length ? "saving" : "saved";
    if (next === this.saveState) return;
    this.saveState = next;
    this.saveListeners.forEach((l) => l());
  }

  /** Send everything still waiting now, instead of after its pause ("Try again"). */
  retrySaves(sub?: string) {
    for (const o of this.outbox.values()) {
      if (sub && o.sub !== sub) continue;
      // One more failure still counts as failed; a success clears it.
      o.tries = Math.min(o.tries, 2);
      if (o.sending) continue;
      if (o.timer) clearTimeout(o.timer);
      o.timer = null;
      void this.send(o);
    }
    this.savesChanged();
  }

  /** True once every marking save for this paper is in; false if one keeps failing. */
  private afterSaves(sub: string): Promise<boolean> {
    if (![...this.outbox.values()].some((o) => o.sub === sub)) return Promise.resolve(true);
    const wait = new Promise<boolean>((done) => this.saveWaiters.push({ sub, done }));
    this.retrySaves(sub);
    return wait;
  }

  private queue(sub: string, q: string, part: MarkingPart & { create?: Answer["type"] }, stroke?: { url: string; shapes: Annotation[] }) {
    const key = `${sub}|${q}`;
    let o = this.outbox.get(key);
    if (!o) {
      o = { sub, q, sending: false, tries: 0, timer: null };
      this.outbox.set(key, o);
    }
    if (part.create) o.create = part.create;
    if (part.marks !== undefined) o.marks = part.marks;
    if (part.feedback !== undefined) o.feedback = part.feedback;
    if (part.order) o.order = part.order;
    if (stroke) o.strokes = { ...o.strokes, [stroke.url]: stroke.shapes };
    // A fresh change goes now (or straight after the one already on its way).
    if (o.timer) clearTimeout(o.timer);
    o.timer = null;
    if (!o.sending) void this.send(o);
    this.savesChanged();
  }

  private async send(o: Outgoing) {
    const key = `${o.sub}|${o.q}`;
    const part: MarkingPart = { marks: o.marks, feedback: o.feedback, strokes: o.strokes, order: o.order };
    o.marks = undefined;
    o.feedback = undefined;
    o.strokes = undefined;
    o.order = undefined;
    if (part.marks === undefined && part.feedback === undefined && !part.strokes && !part.order) {
      if (this.outbox.get(key) === o) this.outbox.delete(key);
      this.savesChanged();
      return;
    }
    const epoch = this.epoch;
    o.sending = true;
    o.flight = part;
    this.pendingWrites++;
    this.writeCount++;
    let ok = false;
    try {
      ok = await this.write(o, part);
    } catch (e) {
      console.error("[store] marking save:", String(e));
    }
    this.pendingWrites--;
    o.sending = false;
    o.flight = undefined;
    if (epoch !== this.epoch) return; // signed out meanwhile: nothing goes to the next person
    // Newer values may have been queued while this one was on its way.
    const now: Outgoing = o;
    if (ok) {
      now.tries = 0;
      now.create = undefined;
      this.savedAt.set(key, Date.now());
    } else {
      // Back under anything newer, and again after a pause.
      if (now.marks === undefined) now.marks = part.marks;
      if (now.feedback === undefined) now.feedback = part.feedback;
      if (part.strokes) now.strokes = { ...part.strokes, ...now.strokes };
      if (!now.order && part.order) now.order = part.order;
      now.tries++;
      if (now.tries === 3) this.calm("A mark hasn't saved yet. It stays on screen and the portal keeps trying.");
    }
    const more = now.marks !== undefined || now.feedback !== undefined || !!now.strokes || !!now.order;
    if (!more) {
      if (this.outbox.get(key) === o) this.outbox.delete(key);
    } else if (ok) {
      void this.send(o);
    } else {
      o.timer = setTimeout(() => {
        o.timer = null;
        void this.send(o);
      }, [1500, 4000, 9000][o.tries - 1] ?? 20_000);
    }
    this.savesChanged();
  }

  /** One round of one answer's marking. True when the database took it. */
  private async write(o: Outgoing, part: MarkingPart): Promise<boolean> {
    const key = `${o.sub}|${o.q}`;
    const patch: Row = {};
    if (part.marks !== undefined) patch.marks_awarded = part.marks;
    if (part.feedback !== undefined) patch.feedback = part.feedback;
    // The student's pages in a new order (photo_url stays the first, as everywhere).
    if (part.order) {
      patch.photo_urls = part.order;
      patch.photo_url = part.order[0] ?? null;
    }
    let merged: Annotations | null = null;
    if (part.strokes) {
      merged = await this.mergeStrokes(o.sub, o.q, part.strokes);
      if (!merged) return false;
      patch.annotations = merged;
    }
    const sb = supabase();
    const { data, error } = o.create
      ? await sb.from("answers").upsert({ submission_id: o.sub, question_id: o.q, type: o.create, ...patch }, { onConflict: "submission_id,question_id" }).select("id")
      : await sb.from("answers").update(patch).eq("submission_id", o.sub).eq("question_id", o.q).select("id");
    if (error) {
      console.error("[store] marking save:", error.message);
      return false;
    }
    // No row changed (a sign-in that ran out, or a row the database won't let
    // this account touch): not saved, so it stays queued and is tried again.
    // The preview's stand-in database returns no rows for anything.
    if (!DEMO && !((data as Row[] | null) ?? []).length) {
      console.error("[store] marking save: no row was changed");
      return false;
    }
    if (merged) {
      this.strokesSeenAt.set(key, Date.now());
      // Strokes another device added now show here too (unless something newer is waiting).
      const was = this.state.submissions.find((s) => s.id === o.sub)?.answers.find((a) => a.questionId === o.q)?.annotations ?? {};
      const show: Annotations = { ...merged, ...o.strokes };
      for (const url of Object.keys(show)) if (!show[url].length) delete show[url];
      if (JSON.stringify(show) !== JSON.stringify(was)) {
        this.commit((d) => {
          const ans = d.submissions.find((s) => s.id === o.sub)?.answers.find((a) => a.questionId === o.q);
          if (ans) ans.annotations = show;
        });
      }
    }
    return true;
  }

  /**
   * This device's strokes for some pages, put together with what is saved.
   * Another device (or tab) may have marked the same answer since this one last
   * looked, so unless it read or wrote it moments ago it reads first, keeps
   * every stroke saved there, and only drops what was rubbed out here.
   */
  private async mergeStrokes(sub: string, q: string, mine: Record<string, Annotation[]>): Promise<Annotations | null> {
    const key = `${sub}|${q}`;
    let saved: Annotations = this.state.submissions.find((s) => s.id === sub)?.answers.find((a) => a.questionId === q)?.annotations ?? {};
    if (!DEMO && Date.now() - (this.strokesSeenAt.get(key) ?? 0) > 20_000) {
      const { data, error } = await supabase().from("answers").select("annotations").eq("submission_id", sub).eq("question_id", q).maybeSingle();
      if (error) {
        console.error("[store] reading strokes:", error.message);
        return null;
      }
      saved = ((data as Row | null)?.annotations as Annotations) ?? {};
    }
    const gone = this.strokesGone.get(key);
    const out: Annotations = { ...saved };
    for (const [url, list] of Object.entries(mine)) {
      const here = new Set(list.map((s) => s.id));
      const theirs = (saved[url] ?? []).filter((s) => !here.has(s.id) && !gone?.has(s.id));
      const all = [...list, ...theirs];
      if (all.length) out[url] = all;
      else delete out[url];
    }
    return out;
  }

  /** Marking not saved yet (or on its way) stays on screen over a re-read. */
  private withUnsent(subId: string, answers: Answer[]): Answer[] {
    let out = answers;
    for (const o of this.outbox.values()) {
      if (o.sub !== subId) continue;
      const p: MarkingPart = { ...o.flight };
      if (o.marks !== undefined) p.marks = o.marks;
      if (o.feedback !== undefined) p.feedback = o.feedback;
      if (o.strokes) p.strokes = { ...p.strokes, ...o.strokes };
      if (o.order) p.order = o.order;
      if (p.marks === undefined && p.feedback === undefined && !p.strokes && !p.order) continue;
      const i = out.findIndex((a) => a.questionId === o.q);
      if (i < 0 && !o.create) continue;
      const base: Answer = i >= 0 ? out[i] : { questionId: o.q, type: o.create! };
      const next: Answer = { ...base };
      if (p.marks !== undefined) next.marksAwarded = p.marks ?? undefined;
      if (p.feedback !== undefined) next.feedback = p.feedback;
      if (p.order) {
        next.photoUrls = p.order;
        next.photoDataUrl = p.order[0];
      }
      if (p.strokes) {
        const ann: Annotations = { ...base.annotations, ...p.strokes };
        for (const url of Object.keys(ann)) if (!ann[url].length) delete ann[url];
        next.annotations = ann;
      }
      out = i >= 0 ? out.map((a, j) => (j === i ? next : a)) : [...out, next];
    }
    return out;
  }

  /** Signing out: nothing waiting is sent for the next person. */
  private clearSaves() {
    this.outbox.forEach((o) => o.timer && clearTimeout(o.timer));
    this.outbox.clear();
    this.saveWaiters.forEach((w) => w.done(false));
    this.saveWaiters = [];
    this.strokesGone.clear();
    this.strokesSeenAt.clear();
    this.lateSaid.clear();
    this.savedAt.clear();
    this.pendingRelease.clear();
    this.savesChanged();
    this.unsavedQs.clear();
    this.questionSaveTicket.clear();
    this.unsentRows.clear();
    this.questionSavesChanged();
  }

  // ---- Question saves (adding, editing, importing questions) ----------------
  /**
   * Questions, or their right answers, that didn't reach the database. Like a
   * mark in the outbox, they stay on screen marked Not saved with Try again
   * (and Publish waits for them), instead of looking saved when they aren't.
   * A re-read keeps them on screen (withUnsavedQuestions). Only while the tab
   * is open.
   */
  private unsavedQs = new Map<string, { testId: string; question: Question; retry: () => Promise<boolean> }>();
  /** The newest save for each question: an older one finishing late never overrides it. */
  private questionSaveTicket = new Map<string, number>();
  /** New questions whose row has not reached the database yet. */
  private unsentRows = new Set<string>();
  private questionTickets = 0;
  private unsavedQIds: ReadonlySet<string> = new Set();
  private questionSaveListeners = new Set<() => void>();
  subscribeQuestionSaves = (fn: () => void) => {
    this.questionSaveListeners.add(fn);
    return () => {
      this.questionSaveListeners.delete(fn);
    };
  };
  /** Ids of questions that are not saved yet (a new Set only when it changes). */
  getUnsavedQuestions = () => this.unsavedQIds;
  private questionSavesChanged() {
    const next = new Set(this.unsavedQs.keys());
    if (next.size === this.unsavedQIds.size && [...next].every((x) => this.unsavedQIds.has(x))) return;
    this.unsavedQIds = next;
    this.questionSaveListeners.forEach((l) => l());
  }
  /** "Try again" on a question marked Not saved. True once it is saved. */
  retryQuestion(questionId: string): Promise<boolean> {
    const u = this.unsavedQs.get(questionId);
    return u ? u.retry() : Promise.resolve(true);
  }
  /**
   * Send one question's save. `send` returns an error message, or null once
   * everything is in; it is written so running it again after a failure is safe.
   */
  private sendQuestion(testId: string, questionId: string, send: () => Promise<string | null>, after?: () => void): Promise<boolean> {
    const ticket = ++this.questionTickets;
    this.questionSaveTicket.set(questionId, ticket);
    const attempt = async (): Promise<boolean> => {
      this.pendingWrites++;
      this.writeCount++;
      let problem: string | null;
      try {
        problem = await send();
      } catch (e) {
        problem = String(e);
      } finally {
        this.pendingWrites--;
      }
      // A newer save of this question (or a delete, or signing out) took over.
      if (this.questionSaveTicket.get(questionId) !== ticket) return !problem;
      if (problem) {
        this.report(problem);
        const question = this.state.tests.find((t) => t.id === testId)?.questions.find((q) => q.id === questionId);
        if (question) this.unsavedQs.set(questionId, { testId, question, retry: attempt });
      } else {
        this.unsavedQs.delete(questionId);
        this.questionSaveTicket.delete(questionId);
        after?.();
      }
      this.questionSavesChanged();
      return !problem;
    };
    return attempt();
  }
  /** Stop tracking a question's save (deleted, or its test deleted). */
  private forgetQuestionSave(questionId: string) {
    this.questionSaveTicket.delete(questionId);
    this.unsentRows.delete(questionId);
    this.unsavedQs.delete(questionId);
    this.questionSavesChanged();
  }
  /** A re-read keeps questions that are not saved yet on screen, as typed here. */
  private withUnsavedQuestions(tests: Test[]): Test[] {
    if (!this.unsavedQs.size) return tests;
    return tests.map((t) => {
      const mine = [...this.unsavedQs.values()].filter((u) => u.testId === t.id);
      if (!mine.length) return t;
      const questions = [...t.questions];
      for (const u of mine) {
        const i = questions.findIndex((q) => q.id === u.question.id);
        if (i >= 0) questions[i] = u.question;
        else questions.push(u.question);
      }
      return { ...t, questions: questions.sort((a, b) => a.order - b.order) };
    });
  }

  // ---- Lifecycle -------------------------------------------------------
  /**
   * Hydrate the cache from Supabase (scoped by RLS for the current session).
   *
   * `load()` is the first hydration (flips `ready`); `refresh()` re-runs the same
   * fetch against a live cache. Both funnel through here so there is exactly one
   * fetch definition. Every query is error-checked: a slice that fails KEEPS its
   * previous value instead of silently collapsing to [] (which used to make live
   * rows — notes especially — look as though they had vanished).
   */
  async load() {
    await this.hydrate(true);
  }

  /**
   * Re-read the database into the cache. Used when the app regains focus and
   * before a student opens a test, so writes made in another session (a teacher
   * editing an MCQ) are picked up. Coalesces concurrent calls.
   */
  async refresh(): Promise<void> {
    if (this.refreshing) return this.refreshing;
    const run: Promise<void> = this.hydrate(false).finally(() => {
      // Only clear our own: a sign-out in between may have started a new one.
      if (this.refreshing === run) this.refreshing = null;
    });
    this.refreshing = run;
    return run;
  }
  private refreshing: Promise<void> | null = null;

  /**
   * A refresh a moment later, merging a burst of live events (40 hand-ins at
   * the end of a test, three notes published in a row) into one round trip.
   */
  softRefresh(delayMs = 2500) {
    if (this.softTimer) return;
    // Students' phones spread out over 15 s, so one new test doesn't send 50 full reloads in the same second.
    const spread = this.audience === "student" ? Math.random() * 15_000 : 0;
    this.softTimer = setTimeout(() => {
      this.softTimer = null;
      void this.refresh();
    }, delayMs + spread);
  }
  private softTimer: ReturnType<typeof setTimeout> | null = null;

  /** Students never read the question bank, answer keys or reminder log: skip them. */
  setAudience(a: "admin" | "student") {
    this.audience = a;
  }
  private audience: "admin" | "student" = "admin";

  /**
   * A staff sign-in (anyone Hamza gave a console sign-in, not Hamza). Phone
   * numbers, emails, what students opened, parent reports and the reminder
   * log never reach this device, and the actions that are Hamza's alone stop
   * here, whatever a screen let through.
   */
  setStaff(on: boolean) {
    this.staff = on;
  }
  private staff = false;
  private ownerOnly(): boolean {
    if (!this.staff) return true;
    this.report("Only Hamza can do that.");
    return false;
  }
  /** One line in the staff log, at most once per `key` every 10 minutes (a marking run is one line, not forty). */
  private noted = new Map<string, number>();
  private note(key: string, what: string) {
    if (!this.staff || DEMO) return;
    const now = Date.now();
    if (now - (this.noted.get(key) ?? 0) < 600_000) return;
    this.noted.set(key, now);
    void supabase()
      .auth.getSession()
      .then(({ data }) => {
        const token = data.session?.access_token;
        if (!token) return;
        return fetch("/api/admin/staff", { method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ what }), keepalive: true });
      })
      .catch(() => {});
  }
  // The log names a student as the Roster does ("Amelia K"), not by their sign-in name.
  private nameOf = (studentId?: string) => {
    const u = this.state.students.find((x) => x.id === studentId)?.username;
    return u ? displayName(u) : "a student";
  };
  private titleOf = (testId?: string) => this.state.tests.find((x) => x.id === testId)?.title ?? "a test";

  /**
   * Pull one test and its questions straight from the database and merge them
   * into the cache. This is the guarantee that a student always sits the LATEST
   * version of a paper: option text, option order, marks and the question set
   * itself are re-read immediately before the runner builds its answer sheet.
   */
  async refreshTest(testId: string): Promise<void> {
    if (DEMO) return;
    const sb = supabase();
    const epoch = this.epoch;
    const [tst, keys] = await Promise.all([
      sb.from("tests").select("*, questions(*)").eq("id", testId).maybeSingle(),
      // Paged: one request returns at most 1,000 rows (admin-only; empty for students).
      allRows((a, b) => sb.from("question_keys").select("*").order("question_id").range(a, b)),
    ]);
    if (epoch !== this.epoch) return; // signed out meanwhile
    if (tst.error) {
      this.report(`refreshTest: ${tst.error.message}`);
      return;
    }
    const t = tst.data as Row | null;
    if (!t) return;

    const correctByQ = new Map<string, number>();
    for (const k of (keys.data as Row[]) ?? []) {
      correctByQ.set(k.question_id as string, k.correct_index as number);
    }

    const fresh: Test = {
      id: t.id as string,
      title: t.title as string,
      subject: t.subject as string,
      durationMinutes: t.duration_minutes as number,
      uploadMinutes: (t.upload_minutes as number) ?? 0,
      cohortId: (t.cohort_id as string) ?? null,
      classId: (t.class_id as string) ?? null,
      subjectId: (t.subject_id as string) ?? null,
      opensAt: t.opens_at as string,
      closesAt: t.closes_at as string,
      testCode: t.test_code as string,
      status: t.status as TestStatus,
      createdAt: t.created_at as string,
      questions: ((t.questions as Row[]) ?? [])
        .map((q) => mapQuestion(q, correctByQ.get(q.id as string)))
        .sort((a, b) => a.order - b.order),
    };

    this.commit((d) => {
      const idx = d.tests.findIndex((x) => x.id === testId);
      if (idx >= 0) d.tests[idx] = fresh;
      else d.tests.push(fresh);
    });
  }

  private async hydrate(initial: boolean) {
    if (DEMO) {
      // Preview-only: the sample data stands in for the database.
      // Loaded only here, so the sample students and tests never ship in the real portal.
      if (initial || !this.ready) {
        const { createSeed } = await import("@/lib/data/seed");
        this.state = this.staff ? forStaff(createSeed()) : createSeed();
      }
      this.ready = true;
      this.notify();
      return;
    }
    const sb = supabase();
    const epoch = this.epoch;
    const writesBefore = this.writeCount;
    // For a student these come back empty anyway (RLS) or are never shown on a
    // student screen (reports, reminders): don't spend a round trip or data.
    const empty = Promise.resolve({ data: [] as Row[], error: null });
    const staffOnly = <T,>(q: () => T) => (this.audience === "student" ? empty : q());
    const ownerRows = <T,>(q: () => T) => (this.audience === "student" || this.staff ? empty : q());
    // The admin's level list is its own request: start it now, alongside the rest.
    const levelsReady = this.readLevels([]);
    // Late windows (one student sits a missed test) live in the feed as
    // "test_reopened" rows. The feed below is capped at 100, so they are read
    // on their own too, all of them: a paper sat in a window must still show
    // "late window" (and its own time limit) weeks later, not a red "late".
    // The in-person tags (students taught physically) are read in full, as
    // Hamza-only rows; students can't read them, so theirs comes back empty.
    const quiet = (q: PromiseLike<{ data: unknown; error: unknown }>) =>
      Promise.resolve(q).then(
        (r) => (r.error ? [] : ((r.data as Row[]) ?? []).map(mapActivity)),
        () => [] as Activity[],
      );
    const lateReady = Promise.all([
      quiet(sb.from("activities").select("*").eq("type", "test_reopened")),
      this.audience === "student" ? Promise.resolve([] as Activity[]) : quiet(sb.from("activities").select("*").eq("type", "student_in_person")),
      // When each student started a subject or level they were added to later (see startedMs), read in full.
      this.audience === "student"
        ? Promise.resolve([] as Activity[])
        : quiet(sb.from("activities").select("*").eq("type", "student_subject_joined").not("student_id", "is", null)),
      // Level joins that say which level (older ones don't, and are left to the ordinary feed).
      this.audience === "student"
        ? Promise.resolve([] as Activity[])
        : quiet(sb.from("activities").select("*").eq("type", "student_joined_class").not("student_id", "is", null).not("class_id", "is", null)),
      // This week's "Well built" notes, so Today never offers to send one twice.
      this.audience === "student" || this.staff
        ? Promise.resolve([] as Activity[])
        : quiet(sb.from("activities").select("*").eq("type", "well_built").gte("created_at", new Date(Date.now() - 8 * 86_400_000).toISOString())),
    ]).then(([a, b, s, l, c]) => [...a, ...b, ...s, ...l, ...c]);
    const [coh, stu, tst, sub, ann, bnk, keys, cls, subj, cCls, cSubj, sCls, sSubj, nts, nAssigns, asg, asgSubs, attD, attM, rep, rem, acts] = await Promise.all([
      sb.from("cohorts").select("*").order("created_at"),
      // Staff: no phone numbers or emails are even asked for.
      allRows((a, b) => sb.from("students").select(this.staff ? STUDENT_FOR_STAFF : "*").order("created_at").order("id").range(a, b)),
      sb.from("tests").select("*, questions(*)").order("created_at"),
      allRows((a, b) => sb.from("submissions").select(`*, ${ANSWERS_LIGHT}`).order("id").range(a, b)),
      sb.from("announcements").select("*").order("created_at", { ascending: false }),
      staffOnly(() => sb.from("question_bank").select("*").order("created_at")),
      // Paged: one request returns at most 1,000 rows, and a missing key would read as no right answer.
      staffOnly(() => allRows((a, b) => sb.from("question_keys").select("*").order("question_id").range(a, b))), // admin-only: empty for students
      sb.from("classes").select("*").order("name"),
      sb.from("subjects").select("*").order("name"),
      sb.from("cohort_classes").select("*"),
      sb.from("cohort_subjects").select("*"),
      allRows((a, b) => sb.from("student_classes").select("*").order("student_id").order("class_id").range(a, b)),
      allRows((a, b) => sb.from("student_subjects").select("*").order("student_id").order("subject_id").range(a, b)),
      sb.from("notes").select("*").order("created_at", { ascending: false }),
      sb.from("note_assignments").select("*"),
      sb.from("assignments").select("*").order("due_at", { ascending: false }),
      allRows((a, b) => sb.from("assignment_submissions").select("*").order("id").range(a, b)),
      // Students see their own register on Progress (RLS returns only their rows).
      allRows((a, b) => sb.from("attendance_days").select("*").order("id").range(a, b)),
      allRows((a, b) => sb.from("attendance_months").select("*").order("id").range(a, b)),
      // Parent reports and the reminder log are Hamza's alone.
      ownerRows(() => allRows((a, b) => sb.from("reports").select("*").order("created_at", { ascending: false }).order("id").range(a, b))),
      ownerRows(() => allRows((a, b) => sb.from("reminders_sent").select("*").order("id").range(a, b))),
      // Feed is capped: the bell only ever shows recent history. Staff never get what students opened.
      this.staff
        ? sb.from("activities").select("*").not("type", "in", `(${STAFF_NEVER.join(",")})`).order("created_at", { ascending: false }).limit(100)
        : sb.from("activities").select("*").order("created_at", { ascending: false }).limit(100),
    ]);
    // Signed out while this was loading: these rows belong to the person who left.
    if (epoch !== this.epoch) return;

    // Every slice is checked — not just the first six. A query that fails is
    // reported and keeps its previously cached value (see `keep` below), so a
    // transient failure can never masquerade as "you have no notes/tests".
    const labelled: Array<[string, { error: { message: string } | null }]> = [
      ["cohorts", coh], ["students", stu], ["tests", tst], ["submissions", sub],
      ["announcements", ann], ["question_bank", bnk], ["question_keys", keys],
      ["classes", cls], ["subjects", subj], ["cohort_classes", cCls],
      ["cohort_subjects", cSubj], ["student_classes", sCls], ["student_subjects", sSubj],
      ["notes", nts], ["note_assignments", nAssigns], ["assignments", asg],
      ["assignment_submissions", asgSubs], ["attendance_days", attD],
      ["attendance_months", attM], ["reports", rep], ["reminders_sent", rem],
      ["activities", acts],
    ];
    const failed = labelled.filter(([, r]) => r.error);
    if (failed.length) {
      console.error("[store]", failed.map(([name, r]) => `${initial ? "load" : "refresh"} ${name}: ${r.error!.message}`).join("; "));
      // What's already on screen is kept, so a background refresh stays silent.
      // A first load that partly failed says so once, calmly, and tries again.
      if (initial || !this.ready) {
        this.report("Some of the portal didn't load. Check your internet; it will try again in a moment.");
        this.softRefresh(4000);
      }
    }

    // A save happened while this was loading: these rows may be older than it.
    // Try again a little later; during a long run of saves (marking), give up
    // after a few tries rather than re-reading everything over and over.
    if (!initial && this.ready && (this.writeCount !== writesBefore || this.pendingWrites > 0) && this.staleSkips < 3) {
      this.staleSkips++;
      this.softRefresh(8000);
      return;
    }
    this.staleSkips = 0;

    const prev = this.state;
    /** Use freshly fetched rows, or fall back to what we already had on error. */
    const keep = <T>(r: { error: unknown }, next: () => T[], previous: T[]): T[] =>
      r.error ? previous : next();

    // Correct-option lookup: admin gets it from question_keys; a student gets it
    // only from their own released answers (RLS withholds it otherwise).
    const correctByQ = new Map<string, number>();
    for (const k of (keys.data as Row[]) ?? []) correctByQ.set(k.question_id as string, k.correct_index as number);
    for (const s of (sub.data as Row[]) ?? []) {
      if (s.status !== "released") continue;
      for (const a of (s.answers as Row[]) ?? []) {
        if (a.type === "mcq" && a.correct_index != null) correctByQ.set(a.question_id as string, a.correct_index as number);
      }
    }

    const tests: Test[] = ((tst.data as Row[]) ?? []).map((t) => ({
      id: t.id as string,
      title: t.title as string,
      subject: t.subject as string,
      durationMinutes: t.duration_minutes as number,
      uploadMinutes: (t.upload_minutes as number) ?? 0,
      cohortId: (t.cohort_id as string) ?? null,
      classId: (t.class_id as string) ?? null,
      subjectId: (t.subject_id as string) ?? null,
      opensAt: t.opens_at as string,
      closesAt: t.closes_at as string,
      testCode: t.test_code as string,
      status: t.status as TestStatus,
      createdAt: t.created_at as string,
      questions: ((t.questions as Row[]) ?? [])
        .map((q) => mapQuestion(q, correctByQ.get(q.id as string)))
        .sort((a, b) => a.order - b.order),
    }));

    // Build class/subject id maps for cohorts and students.
    const cohortClassMap = new Map<string, string[]>();
    const cohortSubjectMap = new Map<string, string[]>();
    for (const r of (cCls.data as Row[]) ?? []) {
      const cid = r.cohort_id as string;
      if (!cohortClassMap.has(cid)) cohortClassMap.set(cid, []);
      cohortClassMap.get(cid)!.push(r.class_id as string);
    }
    for (const r of (cSubj.data as Row[]) ?? []) {
      const cid = r.cohort_id as string;
      if (!cohortSubjectMap.has(cid)) cohortSubjectMap.set(cid, []);
      cohortSubjectMap.get(cid)!.push(r.subject_id as string);
    }

    const studentClassMap = new Map<string, string[]>();
    const late = await lateReady;
    await levelsReady;
    await this.readLevels((stu.data as Row[]) ?? []);
    if (epoch !== this.epoch) return;
    const studentSubjectMap = new Map<string, string[]>();
    for (const r of (sCls.data as Row[]) ?? []) {
      const sid = r.student_id as string;
      if (!studentClassMap.has(sid)) studentClassMap.set(sid, []);
      studentClassMap.get(sid)!.push(r.class_id as string);
    }
    for (const r of (sSubj.data as Row[]) ?? []) {
      const sid = r.student_id as string;
      if (!studentSubjectMap.has(sid)) studentSubjectMap.set(sid, []);
      studentSubjectMap.get(sid)!.push(r.subject_id as string);
    }

    const fresh: Database = {
      activities: keep(acts, () => withLate(((acts.data as Row[]) ?? []).map(mapActivity), late), prev.activities),
      cohorts: keep(coh, () => ((coh.data as Row[]) ?? []).map((r) =>
        mapCohort(r, cohortClassMap.get(r.id as string) ?? [], cohortSubjectMap.get(r.id as string) ?? [])
      ), prev.cohorts),
      students: keep(stu, () => ((stu.data as Row[]) ?? []).map((r) => {
        const st = mapStudent(r, studentClassMap.get(r.id as string) ?? [], studentSubjectMap.get(r.id as string) ?? []);
        const lv = this.levelMap.get(st.id);
        if (lv && Object.keys(lv).length) st.levelSubjects = lv;
        return st;
      }), prev.students),
      tests: keep(tst, () => this.withUnsavedQuestions(tests), prev.tests),
      submissions: keep(sub, () => this.keepStrokes(((sub.data as Row[]) ?? []).map(mapSubmission), prev.submissions), prev.submissions),
      announcements: keep(ann, () => ((ann.data as Row[]) ?? []).map(mapAnnouncement), prev.announcements),
      bank: keep(bnk, () => ((bnk.data as Row[]) ?? []).map(mapBank), prev.bank),
      classes: keep(cls, () => ((cls.data as Row[]) ?? []).map(mapClass), prev.classes),
      subjects: keep(subj, () => ((subj.data as Row[]) ?? []).map(mapSubject), prev.subjects),
      assignments: keep(asg, () => ((asg.data as Row[]) ?? []).map(mapAssignment), prev.assignments),
      assignmentSubmissions: keep(asgSubs, () => ((asgSubs.data as Row[]) ?? []).map(mapAssignmentSubmission), prev.assignmentSubmissions),
      reports: keep(rep, () => ((rep.data as Row[]) ?? []).map(mapReport), prev.reports),
      remindersSent: keep(rem, () => ((rem.data as Row[]) ?? []).map(mapReminderSent), prev.remindersSent),
      attendanceDays: keep(attD, () => ((attD.data as Row[]) ?? []).map(mapAttendanceDay), prev.attendanceDays),
      attendanceMonths: keep(attM, () => ((attM.data as Row[]) ?? []).map(mapAttendanceMonth), prev.attendanceMonths),
      notes: keep(nts, () => ((nts.data as Row[]) ?? []).map(mapNote), prev.notes),
      noteAssignments: keep(nAssigns, () => ((nAssigns.data as Row[]) ?? []).map(mapNoteAssignment), prev.noteAssignments),
    };
    // Lists that came back exactly as they were stay the very same object, so
    // coming back to the tab with nothing new redraws nothing.
    const next = (this.staff ? forStaff(fresh) : fresh) as unknown as Record<string, unknown>;
    const had = prev as unknown as Record<string, unknown>;
    for (const k of Object.keys(next)) next[k] = keepSame(had[k], next[k]);
    const nothingNew = this.ready && !this.restored && Object.keys(next).every((k) => next[k] === had[k]);
    if (!nothingNew) this.state = next as unknown as Database;
    this.ready = true;
    this.restored = false;
    if (!nothingNew) this.notify();
    this.saveSoon(1500);
  }

  reset() {
    this.state = EMPTY;
    this.ready = false;
    this.restored = false;
    this.owner = null;
    this.staff = false;
    this.noted.clear();
    this.epoch++;
    this.strokesLoaded.clear();
    this.clearSaves();
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    // Nothing queued for the person who left may run for the next one.
    if (this.softTimer) clearTimeout(this.softTimer);
    this.softTimer = null;
    if (this.notesTimer) clearTimeout(this.notesTimer);
    this.notesTimer = null;
    this.refreshing = null;
    this.staleSkips = 0;
    this.levelMap = new Map();
    this.levelsRead = false;
    // A shared phone must not keep the last student's portal.
    if (!DEMO) void clearSnapshot();
    // Signing out must not leave a live socket streaming the previous user's
    // rows into the next session's cache.
    this.closeChannels();
    this.notify();
  }

  // ---- Realtime channel sharing ----------------------------------------
  /**
   * Hand every caller the SAME realtime channel, reference-counted.
   *
   * supabase-js returns the existing channel when a topic is already open
   * (RealtimeClient.channel()), and a channel throws "cannot add
   * 'postgres_changes' callbacks ... after subscribe()" if you register a
   * listener on it once it has joined. So a second subscriber — the bell is
   * mounted in the layout, and /notifications mounts a second consumer —
   * crashed the page. Callbacks are now registered exactly once, before
   * subscribe(), and later subscribers just bump the refcount.
   */
  private channels = new Map<string, ChannelEntry>();

  private shareChannel(name: string, register: (channel: RealtimeChannel) => void): () => void {
    const sb = supabase();
    let entry = this.channels.get(name);

    if (entry) {
      // Reuse: a pending teardown means the last subscriber left moments ago.
      if (entry.teardown) {
        clearTimeout(entry.teardown);
        entry.teardown = null;
      }
    } else {
      const channel = sb.channel(name);
      register(channel);   // every .on() BEFORE the join
      channel.subscribe();
      entry = { channel, refs: 0, teardown: null };
      this.channels.set(name, entry);
    }

    entry.refs++;
    let released = false;

    return () => {
      // React runs an effect's cleanup once, but a double-invoked cleanup would
      // otherwise drive the refcount negative and close a live channel.
      if (released) return;
      released = true;

      const e = this.channels.get(name);
      if (!e) return;
      e.refs--;
      if (e.refs > 0) return;

      // Don't close on the spot. StrictMode remounts, and route changes swap one
      // subscriber for another in the same tick; removeChannel() is async, so a
      // synchronous re-subscribe would be handed back this same joined channel
      // and blow up on register(). The grace window lets the next mount reuse it.
      e.teardown = setTimeout(() => {
        if (e.refs > 0) return;          // someone re-subscribed; keep it open
        this.channels.delete(name);
        void sb.removeChannel(e.channel);
      }, CHANNEL_TEARDOWN_MS);
    };
  }

  private closeChannels() {
    const sb = supabase();
    for (const entry of this.channels.values()) {
      if (entry.teardown) clearTimeout(entry.teardown);
      void sb.removeChannel(entry.channel);
    }
    this.channels.clear();
  }

  // ---- Cohorts ---------------------------------------------------------
  addCohort(name: string, color: CohortColor) {
    if (!this.ownerOnly()) throw new Error("Only Hamza can do that.");
    const id = genId();
    const createdAt = new Date().toISOString();
    this.commit((d) => d.cohorts.push({ id, name, color, classIds: [], subjectIds: [], createdAt, active: true }));
    const saved = Promise.resolve(supabase().from("cohorts").insert({ id, name, color, created_at: createdAt }));
    this.cohortSaves.set(id, saved.then(() => undefined, () => undefined));
    this.run(saved, `Cohort "${name}" didn't save`);
    return id;
  }
  /** A new cohort's own row save, so its levels and subjects wait for it (they point at it). */
  private cohortSaves = new Map<string, Promise<void>>();
  updateCohort(id: string, patch: Partial<Pick<Cohort, "name" | "color">>) {
    if (!this.ownerOnly()) return;
    this.commit((d) => {
      const c = d.cohorts.find((x) => x.id === id);
      if (c) Object.assign(c, patch);
    });
    this.run(supabase().from("cohorts").update(patch).eq("id", id), `Cohort "${this.cohortName(id) ?? "?"}" didn't save`);
  }
  deleteCohort(id: string, reassignToId: string) {
    if (!this.ownerOnly()) return;
    this.commit((d) => {
      d.students.forEach((s) => { if (s.cohortId === id) s.cohortId = reassignToId; });
      d.tests.forEach((t) => { if (t.cohortId === id) t.cohortId = reassignToId; });
      d.announcements.forEach((a) => { if (a.cohortId === id) a.cohortId = reassignToId; });
      d.cohorts = d.cohorts.filter((c) => c.id !== id);
    });
    const sb = supabase();
    // One step at a time, and delete only once everything has moved: a delete
    // racing ahead would orphan tests (shown to everyone) and wipe assignments,
    // hand-ins and note links along with the cohort.
    void (async () => {
      for (const table of ["students", "tests", "announcements", "assignments", "note_assignments", "activities"]) {
        const { error } = await sb.from(table).update({ cohort_id: reassignToId }).eq("cohort_id", id);
        // A table without a cohort column is fine to skip; anything else stops the delete.
        if (error && !/column .* does not exist/i.test(error.message)) {
          this.report(`deleteCohort/${table}: ${error.message}`);
          return;
        }
      }
      const { error } = await sb.from("cohorts").delete().eq("id", id);
      if (error) this.report(`deleteCohort: ${error.message}`);
      await this.refresh();
    })();
  }

  /** Resolves true once saved. New levels are added before old ones are removed, so a failure never leaves the cohort with none. */
  async setCohortClasses(cohortId: string, classIds: string[]): Promise<boolean> {
    if (!this.ownerOnly()) return false;
    const before = this.state.cohorts.find((x) => x.id === cohortId);
    const old = before?.classIds ?? [];
    const name = before?.name ?? "the cohort";
    this.commit((d) => {
      const c = d.cohorts.find((x) => x.id === cohortId);
      if (c) c.classIds = classIds;
    });
    const sb = supabase();
    await this.cohortSaves.get(cohortId);
    const added = classIds.filter((x) => !old.includes(x));
    const removed = old.filter((x) => !classIds.includes(x));
    // What the database really holds so far: shown again if a step fails, so "save again" sees the change.
    let saved = old;
    try {
      if (added.length) {
        const { error } = await sb.from("cohort_classes").insert(added.map((cid) => ({ cohort_id: cohortId, class_id: cid })));
        if (error) throw new Error(error.message);
        saved = [...old, ...added];
      }
      if (removed.length) {
        const { error } = await sb.from("cohort_classes").delete().eq("cohort_id", cohortId).in("class_id", removed);
        if (error) throw new Error(error.message);
      }
      return true;
    } catch (e) {
      this.commit((d) => {
        const c = d.cohorts.find((x) => x.id === cohortId);
        if (c) c.classIds = saved;
      });
      this.failed(`${name}: its levels didn't save (${e instanceof Error ? e.message : "unknown error"})`);
      return false;
    }
  }
  /** Resolves true once saved; new subjects are added before old ones are removed. */
  async setCohortSubjects(cohortId: string, subjectIds: string[]): Promise<boolean> {
    if (!this.ownerOnly()) return false;
    const before = this.state.cohorts.find((x) => x.id === cohortId);
    const old = before?.subjectIds ?? [];
    const name = before?.name ?? "the cohort";
    this.commit((d) => {
      const c = d.cohorts.find((x) => x.id === cohortId);
      if (c) c.subjectIds = subjectIds;
    });
    const sb = supabase();
    await this.cohortSaves.get(cohortId);
    const added = subjectIds.filter((x) => !old.includes(x));
    const removed = old.filter((x) => !subjectIds.includes(x));
    // What the database really holds so far: shown again if a step fails, so "save again" sees the change.
    let saved = old;
    try {
      if (added.length) {
        const { error } = await sb.from("cohort_subjects").insert(added.map((sid) => ({ cohort_id: cohortId, subject_id: sid })));
        if (error) throw new Error(error.message);
        saved = [...old, ...added];
      }
      if (removed.length) {
        const { error } = await sb.from("cohort_subjects").delete().eq("cohort_id", cohortId).in("subject_id", removed);
        if (error) throw new Error(error.message);
      }
      return true;
    } catch (e) {
      this.commit((d) => {
        const c = d.cohorts.find((x) => x.id === cohortId);
        if (c) c.subjectIds = saved;
      });
      this.failed(`${name}: its subjects didn't save (${e instanceof Error ? e.message : "unknown error"})`);
      return false;
    }
  }

  // ---- Classes & Subjects (global catalogue) ---------------------------
  addClass(name: string): string {
    if (!this.ownerOnly()) throw new Error("Only Hamza can do that.");
    const id = genId();
    const createdAt = new Date().toISOString();
    this.commit((d) => d.classes.push({ id, name, createdAt }));
    this.run(supabase().from("classes").insert({ id, name, created_at: createdAt }), "addClass");
    return id;
  }
  updateClass(id: string, name: string) {
    if (!this.ownerOnly()) return;
    this.commit((d) => {
      const c = d.classes.find((x) => x.id === id);
      if (c) c.name = name;
    });
    this.run(supabase().from("classes").update({ name }).eq("id", id), "updateClass");
  }
  deleteClass(id: string) {
    if (!this.ownerOnly()) return;
    this.commit((d) => {
      d.classes = d.classes.filter((c) => c.id !== id);
      d.cohorts.forEach((c) => { c.classIds = c.classIds.filter((ci) => ci !== id); });
      d.students.forEach((s) => { s.classIds = s.classIds.filter((ci) => ci !== id); });
      d.noteAssignments = d.noteAssignments.filter((na) => na.classId !== id);
    });
    this.run(supabase().from("classes").delete().eq("id", id), "deleteClass");
  }
  /**
   * What the database removes along with a level or subject that the screen
   * doesn't hold: its Meet links, recording links, join records and feed
   * entries (all deleted with it). Read only, for the remove warning. A count
   * that can't be read comes back null.
   */
  async removalCounts(kind: "class" | "subject", id: string): Promise<{ meetLinks: number | null; recordings: number | null; joins: number | null; feed: number | null }> {
    const col = kind === "class" ? "class_id" : "subject_id";
    const sb = supabase();
    const count = async (table: string, notNull?: string): Promise<number | null> => {
      try {
        let q = sb.from(table).select("*", { count: "exact", head: true }).eq(col, id);
        if (notNull) q = q.not(notNull, "is", null);
        const { count: n, error } = await q;
        return error ? null : (n ?? 0);
      } catch {
        return null;
      }
    };
    const [meetLinks, recordings, joins, feed] = await Promise.all([
      count("class_links", "meet_url"),
      count("class_links", "recording_url"),
      count("class_joins"),
      count("activities"),
    ]);
    return { meetLinks, recordings, joins, feed };
  }
  addSubject(name: string): string {
    if (!this.ownerOnly()) throw new Error("Only Hamza can do that.");
    const id = genId();
    const createdAt = new Date().toISOString();
    this.commit((d) => d.subjects.push({ id, name, createdAt }));
    this.run(supabase().from("subjects").insert({ id, name, created_at: createdAt }), "addSubject");
    return id;
  }
  updateSubject(id: string, name: string) {
    if (!this.ownerOnly()) return;
    this.commit((d) => {
      const s = d.subjects.find((x) => x.id === id);
      if (s) s.name = name;
    });
    this.run(supabase().from("subjects").update({ name }).eq("id", id), "updateSubject");
  }
  deleteSubject(id: string) {
    if (!this.ownerOnly()) return;
    this.commit((d) => {
      d.subjects = d.subjects.filter((s) => s.id !== id);
      d.cohorts.forEach((c) => { c.subjectIds = c.subjectIds.filter((si) => si !== id); });
      d.students.forEach((s) => { s.subjectIds = s.subjectIds.filter((si) => si !== id); });
      d.noteAssignments = d.noteAssignments.filter((na) => na.subjectId !== id);
    });
    this.run(supabase().from("subjects").delete().eq("id", id), "deleteSubject");
  }

  // ---- Student class/subject enrolment ---------------------------------
  setStudentClasses(studentId: string, classIds: string[]) {
    if (!this.ownerOnly()) return;
    const before = this.state.students.find((x) => x.id === studentId)?.classIds ?? [];
    const student = this.state.students.find((x) => x.id === studentId);
    const nameOf = (id: string) => this.state.classes.find((c) => c.id === id)?.name ?? "a class";

    const who = student?.username ?? "A student";
    for (const id of classIds.filter((c) => !before.includes(c))) {
      // Carries the level, so tests and homework set for it before today are not theirs (see startedMs).
      this.noteStarted({
        type: "student_joined_class",
        title: `${who} joined ${nameOf(id)}`,
        description: this.cohortName(student?.cohortId),
        studentId,
        classId: id,
        // A brand new student's first level is covered by the day their account was made.
        local: before.length > 0,
      });
    }
    for (const id of before.filter((c) => !classIds.includes(c))) {
      this.logActivity({
        type: "student_left_class",
        title: `${who} left ${nameOf(id)}`,
        description: this.cohortName(student?.cohortId),
        studentId,
        link: `/admin/roster/${studentId}`,
      });
    }

    this.commit((d) => {
      const s = d.students.find((x) => x.id === studentId);
      if (s) s.classIds = classIds;
    });
    return this.syncLinks("student_classes", "class_id", studentId, before, classIds, (ids) =>
      this.commit((d) => {
        const s = d.students.find((x) => x.id === studentId);
        if (s) s.classIds = ids;
      }),
    );
  }

  /**
   * Saves a student's levels or subjects: adds the new ones first, then removes
   * the dropped ones, so a failure halfway never leaves them with none. On an
   * error the screen goes back to what was saved, and Hamza is told in plain words.
   */
  private async syncLinks(table: "student_classes" | "student_subjects", col: "class_id" | "subject_id", studentId: string, before: string[], after: string[], undo: (ids: string[]) => void) {
    if (DEMO) return;
    const sb = supabase();
    const add = after.filter((x) => !before.includes(x));
    const drop = before.filter((x) => !after.includes(x));
    const what = table === "student_classes" ? "level" : "subjects";
    const who = this.state.students.find((x) => x.id === studentId)?.username ?? "this student";
    this.pendingWrites++;
    try {
      if (add.length) {
        const { error } = await sb.from(table).upsert(add.map((id) => ({ student_id: studentId, [col]: id })), { onConflict: `student_id,${col}`, ignoreDuplicates: true });
        if (error) throw error;
      }
      if (drop.length) {
        const { error } = await sb.from(table).delete().eq("student_id", studentId).in(col, drop);
        if (error) throw error;
      }
    } catch {
      undo(before);
      this.report(`Couldn't save ${who}'s ${what}. Try again.`);
      throw new Error(`Couldn't save ${who}'s ${what}.`);
    } finally {
      this.pendingWrites--;
    }
  }
  /**
   * A note that a student started a level or subject today, kept here at once
   * (when `local`) and in the activity list. Tests, homework and reminders for
   * that level or subject from before this moment do not count for them.
   */
  private noteStarted(input: { type: "student_joined_class" | "student_subject_joined"; title: string; description?: string; studentId: string; classId?: string; subjectId?: string; cohortId?: string; local: boolean }) {
    const row: Activity = {
      id: genId(),
      type: input.type,
      title: input.title,
      description: input.description,
      studentId: input.studentId,
      cohortId: input.cohortId ?? null,
      classId: input.classId ?? null,
      subjectId: input.subjectId ?? null,
      link: `/admin/roster/${input.studentId}`,
      audience: "admin",
      readBy: [],
      clearedBy: [],
      createdAt: new Date().toISOString(),
    };
    if (input.local) {
      this.commit((d) => {
        d.activities = [row, ...d.activities];
      });
    }
    if (DEMO) return;
    this.run(
      supabase().from("activities").insert({
        id: row.id,
        type: row.type,
        title: row.title,
        description: row.description ?? null,
        student_id: input.studentId,
        cohort_id: row.cohortId,
        class_id: row.classId,
        subject_id: row.subjectId,
        link: row.link,
        audience: "admin",
      }),
      "noteStarted",
    );
  }
  setStudentSubjects(studentId: string, subjectIds: string[]) {
    if (!this.ownerOnly()) return;
    const before = this.state.students.find((x) => x.id === studentId)?.subjectIds ?? [];
    // A subject added to a student already in the portal: their work in it starts now.
    // (A new student's first subjects are covered by the day their account was made.)
    if (before.length) {
      const st = this.state.students.find((x) => x.id === studentId);
      for (const id of subjectIds.filter((x) => !before.includes(x))) {
        this.noteStarted({
          type: "student_subject_joined",
          title: `${st?.username ?? "A student"} started ${this.state.subjects.find((x) => x.id === id)?.name ?? "a subject"}`,
          description: this.cohortName(st?.cohortId),
          studentId,
          subjectId: id,
          local: true,
        });
      }
    }
    this.commit((d) => {
      const s = d.students.find((x) => x.id === studentId);
      if (s) s.subjectIds = subjectIds;
    });
    return this.syncLinks("student_subjects", "subject_id", studentId, before, subjectIds, (ids) =>
      this.commit((d) => {
        const s = d.students.find((x) => x.id === studentId);
        if (s) s.subjectIds = ids;
      }),
    );
  }

  // ---- Students (privileged: via the admin-users edge function) --------
  usernameTaken(username: string, exceptId?: string): boolean {
    return this.state.students.some(
      (s) => s.username.toLowerCase() === username.trim().toLowerCase() && s.id !== exceptId,
    );
  }
  /**
   * Plain profile columns — numbers and photo. Phone numbers are stored in
   * E.164 (a CHECK constraint enforces it); the provisioning edge function owns
   * auth and the core row, these are admin-only writes straight to the table.
   */
  setStudentProfile(id: string, patch: { whatsapp?: string; phone?: string; photoUrl?: string }) {
    if (!this.ownerOnly()) return;
    const row: Row = {};
    if (patch.whatsapp !== undefined) row.whatsapp = patch.whatsapp.trim() || null;
    if (patch.phone !== undefined) row.phone = patch.phone.trim() || null;
    if (patch.photoUrl !== undefined) row.photo_url = patch.photoUrl.trim() || null;
    if (!Object.keys(row).length) return;

    this.commit((d) => {
      const s = d.students.find((x) => x.id === id);
      if (!s) return;
      if (patch.whatsapp !== undefined) s.whatsapp = patch.whatsapp.trim() || undefined;
      if (patch.phone !== undefined) s.phone = patch.phone.trim() || undefined;
      if (patch.photoUrl !== undefined) s.photoUrl = patch.photoUrl.trim() || undefined;
    });
    this.run(supabase().from("students").update(row).eq("id", id), "setStudentProfile");
  }

  /**
   * Call the privileged provisioning function, with the real reason on failure.
   *
   * `functions.invoke` reports every non-2xx as the same opaque "non-2xx status
   * code" and keeps the body on `error.context`, so an ordinary problem — a
   * duplicate username, a short password — used to surface as gibberish. The
   * gateway also rejects the call outright (401, before any of our code runs)
   * once the admin's token has lapsed, which is why creating a student could
   * fail for no visible reason.
   */
  private async callAdminUsers(label: string, body: Record<string, unknown>): Promise<Row> {
    const sb = supabase();
    // Refreshes the access token if it is stale; without a session the edge
    // gateway answers 401 and the function never runs.
    const { data: sess } = await sb.auth.getSession();
    if (!sess.session) throw new Error("Your admin session has expired. Sign in again.");

    const { data, error } = await sb.functions.invoke("admin-users", { body });
    let detail: string | null = null;
    if (error) {
      detail = error.message;
      const res = (error as { context?: Response }).context;
      if (res && typeof res.json === "function") {
        const parsed = (await res.json().catch(() => null)) as { error?: string } | null;
        if (parsed?.error) detail = parsed.error;
        if (res.status === 401 || res.status === 403) {
          detail = "Your admin session has expired. Sign in again.";
        }
      }
    } else if ((data as Row)?.error) {
      detail = String((data as Row).error);
    }
    if (detail) {
      this.report(`${label}: ${detail}`);
      throw new Error(detail);
    }
    return data as Row;
  }

  /** Creates the student and returns their new id. */
  async addStudent(input: Omit<Student, "id" | "createdAt">): Promise<string> {
    if (!this.ownerOnly()) throw new Error("Only Hamza can do that.");
    if (DEMO) {
      // Preview only: no real sign-in account, just the roster row.
      const { tempPassword: _pw, ...rest } = input;
      void _pw;
      const id = genId();
      this.commit((d) => d.students.push({ ...rest, id, createdAt: new Date().toISOString() }));
      return id;
    }
    const data = await this.callAdminUsers("addStudent", {
      action: "create",
      username: input.username,
      email: input.email,
      cohortId: input.cohortId,
      password: input.tempPassword,
    });
    // Starts with none: the two saves below add the levels and subjects (and show them as they land).
    const student = mapStudent(data.student as Row, [], []);
    student.whatsapp = input.whatsapp;
    student.phone = input.phone;
    student.photoUrl = input.photoUrl;
    this.commit((d) => d.students.push(student));
    this.setStudentProfile(student.id, {
      whatsapp: input.whatsapp ?? "",
      phone: input.phone ?? "",
      photoUrl: input.photoUrl ?? "",
    });
    // The account exists now. If its levels or subjects don't save, say so in
    // a way the screen can tell apart, so the new password is still shown.
    try {
      if (input.classIds.length) await this.setStudentClasses(student.id, input.classIds);
      if (input.subjectIds.length) await this.setStudentSubjects(student.id, input.subjectIds);
      if (input.levelSubjects && Object.keys(input.levelSubjects).length) await this.setStudentLevels(student.id, input.levelSubjects);
    } catch {
      throw new StudentLinksError(student.id);
    }
    return student.id;
  }

  /**
   * Subjects per level, for a student taking two levels (see lib/levels.ts).
   * Saved on their sign-in account by the server. If that can't be saved, they
   * still get every subject at every level they take, as before.
   */
  async setStudentLevels(studentId: string, levels: LevelSubjects) {
    if (!this.ownerOnly()) throw new Error("Only Hamza can do that.");
    const clean = Object.fromEntries(Object.entries(levels).filter(([, ids]) => ids.length));
    this.commit((d) => {
      const st = d.students.find((x) => x.id === studentId);
      if (st) st.levelSubjects = Object.keys(clean).length ? clean : undefined;
    });
    this.levelsSaveFailed = false;
    if (DEMO) return;
    const { data } = await supabase().auth.getSession();
    const res = await fetch("/api/admin/levels", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token ?? ""}` },
      body: JSON.stringify({ studentId, levels: clean }),
    }).catch(() => null);
    // Never throws: the student is already saved, and the screen asks to try again instead.
    this.levelsSaveFailed = !res?.ok;
    if (res?.ok) this.levelMap.set(studentId, clean);
  }
  /** The last per-level save didn't reach the server (the roster says so after saving). */
  levelsSaveFailed = false;
  /** Subjects per level by student id, as last read from the server (admin) or the student's own account. */
  private levelMap = new Map<string, LevelSubjects>();
  private levelsRead = false;
  private async readLevels(studentRows: Row[]): Promise<void> {
    if (DEMO) return;
    const epoch = this.epoch;
    try {
      const sb = supabase();
      // The session's copy is enough (no extra request); a change reaches a student within the hour.
      const { data: sess } = await sb.auth.getSession();
      const user = sess.session?.user;
      if (!user || epoch !== this.epoch) return;
      const meta = user.app_metadata as { role?: string; levels?: unknown } | undefined;
      if (meta?.role === "admin") {
        // Hamza: everyone's, once per visit (and kept current by his own saves).
        if (this.levelsRead) return;
        const res = await fetch("/api/admin/levels", { headers: { Authorization: `Bearer ${sess.session?.access_token ?? ""}` } });
        if (!res.ok) return;
        const all = (await res.json()) as Record<string, unknown>;
        if (epoch !== this.epoch) return;
        this.levelMap = new Map(Object.entries(all).map(([k, v]) => [k, cleanLevels(v)]));
        this.levelsRead = true;
      } else {
        // A student: their own, from their account.
        const mine = studentRows.find((r) => r.user_id === user.id);
        if (mine) this.levelMap.set(mine.id as string, cleanLevels(meta?.levels));
      }
    } catch {
      // Not reachable: everyone keeps all their subjects at each level.
    }
  }
  /**
   * Saves a student. The sign in details (username, cohort, a new password) go
   * to the server first; only once that worked does the screen change, so a
   * failed rename never looks saved. Levels and subjects follow, each safely.
   */
  async updateStudent(id: string, patch: Partial<Omit<Student, "id" | "createdAt">>): Promise<Row> {
    if (!this.ownerOnly()) throw new Error("Only Hamza can do that.");
    const s = this.state.students.find((x) => x.id === id);
    const done = DEMO
      ? ({} as Row)
      : await this.callAdminUsers("updateStudent", {
          action: "update",
          studentId: id,
          username: patch.username ?? s?.username,
          email: patch.email,
          cohortId: patch.cohortId ?? s?.cohortId,
          password: patch.tempPassword || undefined,
        });
    // Moved into another cohort: that cohort's earlier tests and homework are not theirs.
    if (s && patch.cohortId && patch.cohortId !== s.cohortId) {
      this.noteStarted({
        type: "student_subject_joined",
        title: `${s.username} moved to ${this.cohortName(patch.cohortId) ?? "another cohort"}`,
        studentId: id,
        cohortId: patch.cohortId,
        local: true,
      });
    }
    this.commit((d) => {
      const st = d.students.find((x) => x.id === id);
      // Only the fields passed in change (a password reset must not blank the numbers).
      if (st) Object.assign(st, {
        username: patch.username ?? st.username,
        // An empty value means removed (the roster sends "" for an emptied box).
        email: "email" in patch ? patch.email || undefined : st.email,
        whatsapp: "whatsapp" in patch ? patch.whatsapp || undefined : st.whatsapp,
        phone: "phone" in patch ? patch.phone || undefined : st.phone,
        photoUrl: "photoUrl" in patch ? patch.photoUrl || undefined : st.photoUrl,
        cohortId: patch.cohortId ?? st.cohortId,
      });
    });
    this.setStudentProfile(id, {
      ...(patch.whatsapp !== undefined ? { whatsapp: patch.whatsapp } : {}),
      ...(patch.phone !== undefined ? { phone: patch.phone } : {}),
      ...(patch.photoUrl !== undefined ? { photoUrl: patch.photoUrl } : {}),
    });
    if (patch.classIds !== undefined) await this.setStudentClasses(id, patch.classIds);
    if (patch.subjectIds !== undefined) await this.setStudentSubjects(id, patch.subjectIds);
    if (patch.levelSubjects !== undefined) await this.setStudentLevels(id, patch.levelSubjects);
    return done;
  }
  /** Deletes the student and their sign in; resolves once the server has done it (throws if not). */
  async deleteStudent(id: string) {
    if (!this.ownerOnly()) throw new Error("Only Hamza can do that.");
    if (DEMO) {
      this.commit((d) => {
        d.students = d.students.filter((s) => s.id !== id);
        d.submissions = d.submissions.filter((s) => s.studentId !== id);
      });
      return;
    }
    await this.callAdminUsers("deleteStudent", { action: "delete", studentId: id });
    this.commit((d) => {
      d.students = d.students.filter((s) => s.id !== id);
      d.submissions = d.submissions.filter((s) => s.studentId !== id);
    });
  }

  // ---- Tests + questions ----------------------------------------------
  /** Each new test's row write, so questions added straight away can wait for it (questions.test_id is a foreign key). */
  private testSaves = new Map<string, Promise<void>>();
  /** Tests this tab has already announced as new (claimed before the feed row comes back). */
  private announcedTests = new Set<string>();
  /** Resolves once a test made with addTest is in the database (at once in demo, or for older tests). */
  testSaved(id: string): Promise<void> {
    return this.testSaves.get(id) ?? Promise.resolve();
  }
  addTest(input: Omit<Test, "id" | "createdAt" | "questions"> & { questions?: Question[] }): string {
    this.note(`newtest:${input.title}`, `made the test "${input.title}"`);
    const id = genId();
    const createdAt = new Date().toISOString();
    this.commit((d) =>
      d.tests.push({ ...input, id, questions: input.questions ?? [], createdAt }),
    );
    // activities.test_id has a FK to tests(id), so the feed entry MUST NOT be
    // written until the test row has committed. Firing both in the same tick
    // races them over two HTTP requests, and when the activity lands first the
    // insert fails with activities_test_id_fkey — which is what surfaced as an
    // error the moment "+ New Test" was clicked. Sequence the two writes, the
    // same way addQuestion sequences its question_keys insert.
    const saved = (async () => {
      const { error } = await supabase().from("tests").insert({
        id,
        title: input.title,
        subject: input.subject,
        duration_minutes: input.durationMinutes,
        upload_minutes: input.uploadMinutes,
        cohort_id: input.cohortId,
        class_id: input.classId,
        subject_id: input.subjectId,
        opens_at: input.opensAt,
        closes_at: input.closesAt,
        test_code: input.testCode,
        status: input.status,
        created_at: createdAt,
      });
      if (error) {
        // Roll the optimistic row back: a test that never reached the database
        // must not linger in the UI, and logging against it would be the very
        // FK violation this ordering exists to prevent.
        this.commit((d) => { d.tests = d.tests.filter((t) => t.id !== id); });
        this.report(`addTest: ${error.message}`);
        return;
      }
      // Creating the row announces NOTHING. "+ New test" makes an empty shell
      // called "Untitled test" with no questions; announcing here is what sent
      // students "New test: 'Untitled test'". The announcement waits until the
      // test is actually ready — named, with questions (see announceTestCreated).
    })();
    this.testSaves.set(id, saved);
    return id;
  }

  /**
   * A copy of a test to edit: every question, picture and correct answer, as a hidden draft
   * ("<title> (copy)", opening now for a week, its own code). Saved in order (the test, then
   * its questions, then the MCQ answers), so a copy can never end up half made.
   */
  async duplicateTest(testId: string): Promise<string> {
    this.note(`copytest:${testId}`, `made a copy of the test "${this.titleOf(testId)}"`);
    const src = this.state.tests.find((t) => t.id === testId);
    if (!src) throw new Error("That test isn't here any more.");
    const id = genId();
    const now = Date.now();
    const createdAt = new Date(now).toISOString();
    const copy: Test = {
      ...src,
      id,
      title: `${src.title} (copy)`,
      status: "draft",
      testCode: `NEW-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      opensAt: createdAt,
      closesAt: new Date(now + 7 * 86_400_000).toISOString(),
      createdAt,
      questions: src.questions.toSorted((a, b) => a.order - b.order).map((q, i) => ({ ...q, id: genId(), order: i })),
    };
    this.commit((d) => d.tests.push(copy));
    if (DEMO) return id;
    const sb = supabase();
    const undo = () => this.commit((d) => { d.tests = d.tests.filter((t) => t.id !== id); });
    const { error } = await sb.from("tests").insert({
      id,
      title: copy.title,
      subject: copy.subject,
      duration_minutes: copy.durationMinutes,
      upload_minutes: copy.uploadMinutes,
      cohort_id: copy.cohortId,
      class_id: copy.classId,
      subject_id: copy.subjectId,
      opens_at: copy.opensAt,
      closes_at: copy.closesAt,
      test_code: copy.testCode,
      status: copy.status,
      created_at: createdAt,
    });
    if (error) {
      undo();
      this.report(`duplicateTest: ${error.message}`);
      throw new Error("The copy didn't save. Try again.");
    }
    if (copy.questions.length) {
      const { error: qErr } = await sb.from("questions").insert(copy.questions.map((q) => questionToRow(id, q.id, q, q.order)));
      if (qErr) {
        this.report(`duplicateTest/questions: ${qErr.message}`);
        await sb.from("tests").delete().eq("id", id);
        undo();
        throw new Error("The copy didn't save its questions. Try again.");
      }
      const keys = copy.questions.flatMap((q) => (q.type === "mcq" ? [{ question_id: q.id, correct_index: q.correctIndex }] : []));
      if (keys.length) {
        const { error: kErr } = await sb.from("question_keys").insert(keys);
        if (kErr) {
          this.report(`duplicateTest/keys: ${kErr.message}`);
          throw new Error("Copied, but the multiple-choice answers didn't save. Open the copy and set them again.");
        }
      }
    }
    return id;
  }

  /**
   * File the "test created" notifications, once. Called only when a test is
   * genuinely live (created non-draft, or a draft published), and guarded so
   * that saving repeatedly — or unpublishing and republishing — cannot file it
   * twice for the same test.
   */
  private announceTestCreated(testId: string) {
    const t = this.state.tests.find((x) => x.id === testId);
    if (!t || !this.testIsReady(t)) return;
    // The feed rows below come back only through realtime, a moment later, so
    // the feed check alone let two saves finishing close together (Publish
    // saves the details and the status as two writes) both announce. The set
    // is claimed synchronously, so this tab files it once; the stable row ids
    // below stop a second tab or a retry from adding a copy in the database.
    const alreadyAnnounced =
      this.announcedTests.has(testId) ||
      this.state.activities.some((a) => a.type === "test_created" && a.testId === testId);
    if (alreadyAnnounced) return;
    this.announcedTests.add(testId);

    this.logActivity({
      id: stableActivityId("test_created:admin", testId, t.cohortId),
      type: "test_created",
      title: `Test created: "${t.title}"`,
      description: [t.subject, this.cohortName(t.cohortId)].filter(Boolean).join(" • "),
      testId,
      link: `/admin/tests/${testId}`,
    });
    this.announceTest(testId, "test_created");
  }

  /**
   * A test worth telling anyone about: published, named, and with questions.
   * Announcing before this point is how "New test: 'Untitled test'" went out.
   */
  private testIsReady(t: Test): boolean {
    const title = t.title.trim();
    return t.status !== "draft" && title.length > 0 && title.toLowerCase() !== "untitled test" && t.questions.length > 0;
  }

  /**
   * Fields a student would actually care about. Editing questions, the code or
   * the subject label repeatedly is normal authoring, and must not each send a
   * notification.
   */
  private static readonly ANNOUNCED_FIELDS = ["title", "opensAt", "closesAt", "status", "durationMinutes"] as const;

  /** True when an identical notice for this test went out in the last 10 min. */
  private announcedRecently(testId: string, type: ActivityType): boolean {
    const cutoff = Date.now() - 10 * 60_000;
    return this.state.activities.some(
      (a) => a.type === type && a.testId === testId && +new Date(a.createdAt) >= cutoff,
    );
  }

  /** Cohort name for notification copy; undefined when open to every cohort. */
  private cohortName(cohortId: string | null | undefined): string | undefined {
    if (!cohortId) return undefined;
    return this.state.cohorts.find((c) => c.id === cohortId)?.name;
  }
  updateTest(id: string, patch: Partial<Omit<Test, "id" | "createdAt" | "questions">>) {
    this.note(`test:${id}:${patch.status ?? ""}`, patch.status ? `set the test "${this.titleOf(id)}" to ${patch.status}` : `edited the test "${this.titleOf(id)}"`);
    const before = this.state.tests.find((x) => x.id === id);
    const wasVisible = !!before && before.status !== "draft";
    // Snapshot for rollback: an update that never reached the database must not
    // leave the UI — or a notification — claiming it did.
    const snapshot = before ? { ...before } : null;
    this.commit((d) => {
      const t = d.tests.find((x) => x.id === id);
      if (t) Object.assign(t, patch);
    });

    // Announce only AFTER the update commits. Firing the notification alongside
    // the write would tell a cohort a test had changed even when the write
    // failed, and would race the row it describes.
    void (async () => {
      const { error } = await supabase().from("tests").update(testPatchToRow(patch)).eq("id", id);
      if (error) {
        if (snapshot) {
          this.commit((d) => {
            const t = d.tests.find((x) => x.id === id);
            if (t) Object.assign(t, snapshot);
          });
        }
        this.report(`updateTest: ${error.message}`);
        return;   // no notification on a failed save
      }
      this.announceTestSaved(id, patch, wasVisible);
    })();
  }

  /**
   * Notifications for a test that has just been saved successfully. Split out so
   * the write path above reads as write-then-announce, and so nothing can call
   * it without the update having committed first.
   */
  private announceTestSaved(
    id: string,
    patch: Partial<Omit<Test, "id" | "createdAt" | "questions">>,
    wasVisible: boolean,
  ) {
    const updated = this.state.tests.find((t) => t.id === id);
    const isVisible = !!updated && updated.status !== "draft";

    // A draft is the teacher's private working copy — every edit to it, autosave
    // or otherwise, announces nothing to anyone.
    if (!isVisible || !updated) return;

    const announcedBefore = this.state.activities.some(
      (a) => a.type === "test_created" && a.testId === id,
    );
    if (!announcedBefore) {
      // First save that leaves the test ready (named, with questions) is the
      // moment it becomes real — that is where "Test created" is filed, once.
      this.announceTestCreated(id);
      return;
    }

    // An already-announced test changed. Only fields a student would care
    // about count, and not twice in ten minutes: saving four times while
    // tidying wording used to send four alerts.
    const material = Store.ANNOUNCED_FIELDS.some((f) => patch[f] !== undefined);
    if (!material || !wasVisible || this.announcedRecently(id, "test_updated")) return;

    this.logActivity({
      type: "test_updated",
      title: patch.status
        ? `"${updated.title}" marked ${patch.status}`
        : `Test updated: "${updated.title}"`,
      description: [updated.subject, this.cohortName(updated.cohortId)].filter(Boolean).join(" • "),
      testId: id,
      link: `/admin/tests/${id}`,
    });
    this.announceTest(id, "test_updated");
  }
  /**
   * Broadcast a test to the cohort/class/subject it is scoped to. The row
   * carries only testId — the card renders live schedule, status and countdown
   * from the test itself, so nothing here can go stale.
   */
  private announceTest(testId: string, type: "test_created" | "test_updated") {
    const t = this.state.tests.find((x) => x.id === testId);
    if (!t) return;
    this.logActivity({
      // One "New test" row per test and cohort, ever: a repeat insert is ignored.
      id: type === "test_created" ? stableActivityId("test_created:student", testId, t.cohortId) : undefined,
      type,
      title: type === "test_created" ? `New test: "${t.title}"` : `Test updated: "${t.title}"`,
      // The card below the title renders the full schedule from the test itself.
      description: [t.subject, this.cohortName(t.cohortId)].filter(Boolean).join(" • "),
      testId,
      cohortId: t.cohortId,
      classId: t.classId,
      subjectId: t.subjectId,
      // The test's own route, so the notification carries a real destination.
      // Where "Open Test" actually lands is resolved at CLICK time against the
      // test's state then (see resolveActivityLink) — a route baked in today is
      // wrong tomorrow, once the test opens, is sat, or closes.
      link: `/test/${testId}`,
      audience: "student",
    });
  }
  setTestStatus(id: string, status: TestStatus) {
    this.updateTest(id, { status });
  }
  /**
   * Deletes the test with its papers. The test leaves the screen only once the
   * server has done it, so a failed delete never looks done. Resolves false if
   * it didn't go through (the test stays in the list).
   */
  async deleteTest(id: string): Promise<boolean> {
    if (!this.ownerOnly()) return false;
    const test = this.state.tests.find((t) => t.id === id);
    const title = test?.title;
    const wasVisible = !!test && test.status !== "draft";
    this.pendingWrites++;
    this.writeCount++;
    try {
      const { error } = await supabase().from("tests").delete().eq("id", id);
      if (error) {
        console.error("[store] deleteTest:", error.message);
        return false;
      }
    } catch (e) {
      console.error("[store] deleteTest:", String(e));
      return false;
    } finally {
      this.pendingWrites--;
    }
    this.commit((d) => {
      d.tests = d.tests.filter((t) => t.id !== id);
      d.submissions = d.submissions.filter((s) => s.testId !== id);
    });
    for (const [qid, u] of this.unsavedQs) if (u.testId === id) this.forgetQuestionSave(qid);
    // No testId on either row: the FK would cascade the entry away with the
    // test itself, and the notification has to outlive what it reports.
    this.logActivity({
      type: "test_deleted",
      title: `Test deleted: "${title ?? "Untitled"}"`,
      description: [test?.subject, this.cohortName(test?.cohortId)].filter(Boolean).join(" • "),
    });
    // Only tell the cohort about a test they could actually see.
    if (wasVisible) {
      this.logActivity({
        type: "test_deleted",
        title: `Test cancelled: "${title ?? "Untitled"}"`,
        description: [test.subject, this.cohortName(test.cohortId)].filter(Boolean).join(" • "),
        cohortId: test.cohortId,
        classId: test.classId,
        subjectId: test.subjectId,
        audience: "student",
      });
    }
    return true;
  }
  /** `bank: false` skips the bank copy (past paper questions: the papers are the bank). */
  addQuestion(testId: string, q: Omit<Question, "id" | "order">, opts?: { bank?: boolean }) {
    this.note(`test:${testId}`, `edited the test "${this.titleOf(testId)}"`);
    const id = genId();
    let order = 0;
    this.commit((d) => {
      const t = d.tests.find((x) => x.id === testId);
      if (t) {
        order = t.questions.length;
        t.questions.push({ ...q, id, order } as Question);
      }
    });
    const sb = supabase();
    const v = q as QuestionInput;
    // The key has a FK to questions(id), so it MUST be inserted after the
    // question row commits — otherwise a concurrent insert can lose the key and
    // the MCQ grades as wrong. Sequence the two writes.
    // A failure keeps the question on screen marked Not saved; Try again
    // carries on from the step that failed.
    let rowSaved = false;
    let keySaved = false;
    this.unsentRows.add(id);
    void this.sendQuestion(testId, id, async () => {
      if (!rowSaved && this.unsentRows.has(id)) {
        const { error: qErr } = await sb.from("questions").insert(questionToRow(testId, id, q, order));
        if (qErr) return `addQuestion: ${qErr.message}`;
        this.unsentRows.delete(id);
      }
      rowSaved = true;
      if (v.type === "mcq" && !keySaved) {
        const { error: kErr } = await sb.from("question_keys").upsert({ question_id: id, correct_index: v.correctIndex });
        if (kErr) return `addQuestion/key: ${kErr.message}`;
        keySaved = true;
      }
      return null;
    });
    if (opts?.bank !== false) this.mirrorToBank(testId, q);
  }
  /** Every question authored on a test is kept in the bank for reuse. */
  private mirrorToBank(testId: string, q: Omit<Question, "id" | "order">) {
    const test = this.state.tests.find((x) => x.id === testId);
    if (!test) return;
    const key = q.prompt.trim().toLowerCase();
    if (!key) return;
    const exists = this.state.bank.some(
      (b) => b.subject === test.subject && b.prompt.trim().toLowerCase() === key,
    );
    if (exists) return;
    this.addBankItem({ ...q, subject: test.subject } as Omit<QuestionBankItem, "id">);
  }
  updateQuestion(testId: string, questionId: string, q: Omit<Question, "id" | "order">) {
    this.note(`test:${testId}`, `edited the test "${this.titleOf(testId)}"`);
    let order = 0;
    this.commit((d) => {
      const t = d.tests.find((x) => x.id === testId);
      const idx = t?.questions.findIndex((x) => x.id === questionId) ?? -1;
      if (t && idx >= 0) {
        order = t.questions[idx].order;
        t.questions[idx] = { ...q, id: questionId, order } as Question;
      }
    });
    const sb = supabase();
    const v = q as QuestionInput;
    const { id: _id, test_id: _t, sort_order: _o, ...fields } = questionToRow(testId, questionId, q, order);
    void _id; void _t; void _o;
    // A failure keeps the edit on screen marked Not saved; Try again sends it all again (safe to repeat).
    void this.sendQuestion(
      testId,
      questionId,
      async () => {
        // Edited before it was ever saved: write the whole question (an update would change nothing).
        const fresh = this.unsentRows.has(questionId);
        const { error: qErr } = fresh
          ? await sb.from("questions").upsert(questionToRow(testId, questionId, q, order))
          : await sb.from("questions").update(fields).eq("id", questionId);
        if (qErr) return `updateQuestion: ${qErr.message}`;
        if (fresh) this.unsentRows.delete(questionId);
        if (v.type === "mcq") {
          const { error: kErr } = await sb
            .from("question_keys")
            .upsert({ question_id: questionId, correct_index: v.correctIndex });
          if (kErr) return `updateQuestion/key: ${kErr.message}`;
        } else {
          const { error: kErr } = await sb.from("question_keys").delete().eq("question_id", questionId);
          if (kErr) return `updateQuestion/key-clear: ${kErr.message}`;
        }
        return null;
      },
      // The database has just re-marked this question's MCQ answers.
      () => void this.refreshTestPapers(testId),
    );
  }
  /**
   * Re-read the handed-in papers of one test. The database re-marks MCQ
   * answers when a question's key, marks or type change (and drops answers of
   * a deleted question), but the cached answers keep their old marks, so the
   * totals on screen would stay wrong until the next full load.
   */
  private async refreshTestPapers(testId: string): Promise<void> {
    if (DEMO) return;
    const epoch = this.epoch;
    const writesBefore = this.writeCount;
    const res = await allRows((a, b) =>
      supabase().from("submissions").select(`*, ${ANSWERS_LIGHT}`).eq("test_id", testId).order("id").range(a, b),
    );
    if (epoch !== this.epoch) return; // signed out meanwhile
    if (res.error) return this.softRefresh();
    // A mark was saved meanwhile: these rows may be older than it. The full
    // re-read has its own guard for that.
    if (this.writeCount !== writesBefore || this.pendingWrites > 0) return this.softRefresh(8000);
    this.commit((d) => {
      const fresh = this.keepStrokes(((res.data as Row[]) ?? []).map(mapSubmission), d.submissions);
      d.submissions = [...d.submissions.filter((s) => s.testId !== testId), ...fresh];
    });
  }

  // ---- Pen strokes, fetched per paper ------------------------------------
  /** Papers whose strokes are in the cache (the full load leaves them out). */
  private strokesLoaded = new Set<string>();
  private strokesLoading = new Map<string, Promise<boolean>>();
  /**
   * A re-read without strokes keeps the strokes already fetched for a paper,
   * and marking still being saved stays on top of what the re-read found.
   */
  private keepStrokes(fresh: Submission[], prev: Submission[]): Submission[] {
    // Answers saved from here in the last 30 s keep what is on screen: a full
    // re-read that started before such a save landed can be older than it.
    const since = Date.now() - 30_000;
    const recent = new Set([...this.savedAt].filter(([, at]) => at >= since).map(([k]) => k));
    if (!this.strokesLoaded.size && !this.outbox.size && !recent.size) return fresh;
    const recentSubs = new Set([...recent].map((k) => k.split("|")[0]));
    const before = new Map(prev.filter((s) => this.strokesLoaded.has(s.id) || recentSubs.has(s.id)).map((s) => [s.id, s]));
    const unsent = new Set([...this.outbox.values()].map((o) => o.sub));
    return fresh.map((s) => {
      const old = before.get(s.id);
      if (!old && !unsent.has(s.id)) return s;
      let answers = s.answers;
      if (old) {
        const was = new Map(old.answers.map((a) => [a.questionId, a]));
        const strokes = this.strokesLoaded.has(s.id);
        answers = answers.map((a) => {
          const o = was.get(a.questionId);
          if (!o) return a;
          if (recent.has(`${s.id}|${a.questionId}`)) return { ...a, marksAwarded: o.marksAwarded, feedback: o.feedback, annotations: o.annotations };
          return strokes && o.annotations ? { ...a, annotations: o.annotations } : a;
        });
      }
      if (unsent.has(s.id)) answers = this.withUnsent(s.id, answers);
      return { ...s, answers };
    });
  }
  /** True once this paper's strokes are here (always in the preview). */
  strokesReady(submissionId: string): boolean {
    return DEMO || this.strokesLoaded.has(submissionId);
  }
  /**
   * Fetch one paper's pen strokes (opening it to mark, or a student opening
   * their result). Resolves true when they are in the cache. Until then
   * nothing may save strokes for it: a save writes the answer's whole set.
   * `fresh` reads them again even if this tab has them (opening a paper to
   * mark): another device may have marked it since. The old copy stays on
   * screen meanwhile, so nothing waits.
   */
  loadAnnotations(submissionId: string, fresh = false): Promise<boolean> {
    if (DEMO || (!fresh && this.strokesReady(submissionId))) return Promise.resolve(true);
    const going = this.strokesLoading.get(submissionId);
    if (going) return going;
    const epoch = this.epoch;
    const job = (async () => {
      const started = Date.now();
      const { data, error } = await supabase().from("answers").select("question_id,annotations").eq("submission_id", submissionId);
      if (error || epoch !== this.epoch) return false;
      // Only counts once the paper itself is here (opened from a link before
      // the full load): strokes with nowhere to go would be dropped, and the
      // next stroke would then save over them. The page asks again when it lands.
      if (!this.state.submissions.some((x) => x.id === submissionId)) return false;
      const by = new Map(((data as Row[]) ?? []).map((r) => [r.question_id as string, (r.annotations as Annotations) ?? undefined]));
      // An answer saved from here while this read was on its way (or still
      // being saved) keeps what is on screen: this read may be older than it.
      for (const q of [...by.keys()]) if (this.fresherHere(`${submissionId}|${q}`, started)) by.delete(q);
      const now = Date.now();
      for (const q of by.keys()) this.strokesSeenAt.set(`${submissionId}|${q}`, now);
      this.strokesLoaded.add(submissionId);
      this.commit((d) => {
        const sub = d.submissions.find((x) => x.id === submissionId);
        if (!sub) return;
        for (const a of sub.answers) if (by.has(a.questionId)) a.annotations = by.get(a.questionId);
        sub.answers = this.withUnsent(submissionId, sub.answers);
      });
      return true;
    })().finally(() => this.strokesLoading.delete(submissionId));
    this.strokesLoading.set(submissionId, job);
    return job;
  }
  deleteQuestion(testId: string, questionId: string) {
    this.note(`test:${testId}`, `edited the test "${this.titleOf(testId)}"`);
    this.forgetQuestionSave(questionId);
    this.commit((d) => {
      const t = d.tests.find((x) => x.id === testId);
      if (t) t.questions = t.questions.filter((q) => q.id !== questionId).map((q, i) => ({ ...q, order: i }));
    });
    // question_keys row cascades on delete. Resolved once: a query is sent again on every `.then`.
    const del = Promise.resolve(supabase().from("questions").delete().eq("id", questionId));
    this.run(del, "deleteQuestion");
    this.persistReorder(testId);
    // Totals change with the question gone; re-read once the order saves have had a moment.
    void del.then(({ error }) => {
      if (!error) setTimeout(() => void this.refreshTestPapers(testId), 1500);
    }, () => {});
  }
  reorderQuestions(testId: string, orderedIds: string[]) {
    this.note(`test:${testId}`, `edited the test "${this.titleOf(testId)}"`);
    const was =
      this.reorderWait.get(testId)?.was ??
      new Map((this.state.tests.find((x) => x.id === testId)?.questions ?? []).map((q) => [q.id, q.order]));
    this.commit((d) => {
      const t = d.tests.find((x) => x.id === testId);
      if (!t) return;
      t.questions = orderedIds
        .map((qid, i) => {
          const q = t.questions.find((x) => x.id === qid);
          return q ? { ...q, order: i } : null;
        })
        .filter((q): q is Question => q !== null);
    });
    // Quick taps on the arrows: wait for the last one, then save only the
    // questions whose place changed, in one go (one save per question per tap
    // could arrive out of order and leave students a different order).
    const wait = this.reorderWait.get(testId);
    if (wait) clearTimeout(wait.timer);
    const timer = setTimeout(() => {
      this.reorderWait.delete(testId);
      this.persistReorder(testId, was);
    }, 400);
    this.reorderWait.set(testId, { timer, was });
  }
  /** Reorders waiting to be saved, per test: the timer and each question's place before the first tap. */
  private reorderWait = new Map<string, { timer: ReturnType<typeof setTimeout>; was: Map<string, number> }>();
  private persistReorder(testId: string, was?: Map<string, number>) {
    const t = this.state.tests.find((x) => x.id === testId);
    if (!t) return;
    const sb = supabase();
    t.questions.forEach((q) => {
      if (was && was.get(q.id) === q.order) return;
      this.run(sb.from("questions").update({ sort_order: q.order }).eq("id", q.id), "reorderQuestions");
    });
  }
  importBankItems(testId: string, bankIds: string[]) {
    this.note(`test:${testId}`, `edited the test "${this.titleOf(testId)}"`);
    const sb = supabase();
    const pending: { id: string; rest: Omit<Question, "id" | "order">; order: number; correctIndex?: number }[] = [];
    this.commit((d) => {
      const t = d.tests.find((x) => x.id === testId);
      if (!t) return;
      bankIds.forEach((bid) => {
        const item = d.bank.find((b) => b.id === bid);
        if (!item) return;
        const id = genId();
        const order = t.questions.length;
        const { subject: _s, id: _i, ...rest } = item;
        void _s; void _i;
        t.questions.push({ ...rest, id, order } as Question);
        pending.push({
          id,
          rest: rest as Omit<Question, "id" | "order">,
          order,
          correctIndex: item.type === "mcq" ? item.correctIndex : undefined,
        });
      });
    });
    // Persist each question, then its key (FK ordering — see addQuestion).
    // One after another, as before. A failure keeps that question on screen marked Not saved.
    for (const p of pending) this.unsentRows.add(p.id);
    void (async () => {
      for (const p of pending) {
        let rowSaved = false;
        let keySaved = false;
        await this.sendQuestion(testId, p.id, async () => {
          if (!rowSaved && this.unsentRows.has(p.id)) {
            const { error: qErr } = await sb.from("questions").insert(questionToRow(testId, p.id, p.rest, p.order));
            if (qErr) return `importBank: ${qErr.message}`;
            this.unsentRows.delete(p.id);
          }
          rowSaved = true;
          if (p.correctIndex !== undefined && !keySaved) {
            const { error: kErr } = await sb.from("question_keys").upsert({ question_id: p.id, correct_index: p.correctIndex });
            if (kErr) return `importBank/key: ${kErr.message}`;
            keySaved = true;
          }
          return null;
        });
      }
    })();
  }

  // ---- Submissions -----------------------------------------------------
  /**
   * Records the official start time on the server (the first one, if the test
   * is reopened). Returns null when there is none (demo, admin preview, or the
   * test isn't open); the runner then falls back to its own clock.
   */
  /** The official start time if this student already began the test, else null. Never starts one. */
  async getTestAttempt(testId: string): Promise<string | null> {
    if (DEMO) return null;
    const { data, error } = await supabase().from("test_attempts").select("started_at").eq("test_id", testId).maybeSingle();
    if (error || !data) return null;
    return (data as Row).started_at as string;
  }
  /** The official start time, or null. `retry` is true only for a network blip worth retrying. */
  async startTestAttempt(testId: string): Promise<string | null> {
    if (DEMO) return new Date().toISOString();
    const { data, error } = await supabase().rpc("start_test_attempt", { p_test_id: testId });
    if (error && /fetch|network|timeout/i.test(error.message)) throw new Error("network");
    if (error || !data) return null;
    return data as string;
  }
  async submitTest(input: {
    testId: string;
    studentId: string;
    answers: Answer[];
    startedAt: string;
    autoSubmitted: boolean;
    durationSeconds: number;
    /** The same id on every retry, so a reply lost on a weak signal never looks like another device's paper. */
    id?: string;
  }): Promise<string> {
    // Saved on the server first, in one call (submission + every answer, or
    // nothing), then shown. On failure this throws: the runner keeps the draft
    // and offers a retry, so a bad connection never loses the work.
    const rows = input.answers.map((a) => {
      // Keep photo_url populated with the first image so existing grading /
      // results / evaluation paths are untouched; photo_urls carries the rest.
      const urls = a.photoUrls?.filter(Boolean) ?? (a.photoDataUrl ? [a.photoDataUrl] : []);
      return {
        question_id: a.questionId,
        type: a.type,
        selected_index: a.selectedIndex ?? null,
        text: a.text ?? null,
        photo_url: urls[0] ?? a.photoDataUrl ?? null,
        photo_urls: urls,
      };
    });
    const sb = supabase();
    const newId = input.id ?? genId();
    let { data, error } = await sb.rpc("submit_test", {
      p_id: newId,
      p_test_id: input.testId,
      p_auto: input.autoSubmitted,
      p_answers: rows,
    });
    // Until migration 20261020010000 is applied the function doesn't exist
    // (PGRST202): fall back to the old two-step save, still failing loudly.
    if (error?.code === "PGRST202") {
      const sub = await sb.from("submissions").insert({
        id: newId,
        test_id: input.testId,
        student_id: input.studentId,
        status: "submitted",
        started_at: input.startedAt,
        submitted_at: new Date().toISOString(),
        auto_submitted: input.autoSubmitted,
        duration_seconds: input.durationSeconds,
      });
      error = sub.error;
      if (!error && rows.length) {
        error = (await sb.from("answers").insert(rows.map((r) => ({ ...r, submission_id: newId })))).error;
      }
      data = error ? null : newId;
    }
    if (error) {
      this.report(`submitTest: ${error.message}`);
      throw new Error(error.message);
    }
    const id = (data as string | null) ?? newId;
    const submittedAt = new Date().toISOString();
    this.commit((d) => {
      d.submissions = d.submissions.filter(
        (s) => !(s.testId === input.testId && s.studentId === input.studentId),
      );
      d.submissions.push({
        id,
        testId: input.testId,
        studentId: input.studentId,
        answers: input.answers,
        status: "submitted",
        startedAt: input.startedAt,
        submittedAt,
        autoSubmitted: input.autoSubmitted,
        durationSeconds: input.durationSeconds,
      });
    });

    const test = this.state.tests.find((t) => t.id === input.testId);
    const student = this.state.students.find((s) => s.id === input.studentId);
    const who = student?.username ?? "A student";
    const what = test?.title ? `"${test.title}"` : "a test";
    this.logActivity({
      type: input.autoSubmitted ? "test_completed" : "test_submitted",
      title: input.autoSubmitted
        ? `${who} ran out of time on ${what}`
        : `${who} submitted ${what}`,
      description: [test?.subject, this.cohortName(test?.cohortId)].filter(Boolean).join(" • "),
      studentId: input.studentId,
      testId: input.testId,
      submissionId: id,
      link: `/admin/grading/${id}`,
    });
    return id;
  }
  /**
   * `marksAwarded: undefined` edits feedback only (it does NOT score a zero);
   * `null` takes the mark away, back to "not marked yet". Saved through the
   * marking queue: in order, retried quietly, kept on screen until it lands.
   */
  gradeAnswer(submissionId: string, questionId: string, marksAwarded: number | null | undefined, feedback?: string) {
    {
      const paper = this.state.submissions.find((x) => x.id === submissionId);
      this.note(`mark:${submissionId}`, `marked ${this.nameOf(paper?.studentId)}'s paper for "${this.titleOf(paper?.testId)}"`);
    }
    // A question added after this paper was handed in has no answer row yet:
    // create it, so the mark saves and the paper can still be released.
    const sub = this.state.submissions.find((s) => s.id === submissionId);
    const question = sub && !sub.answers.some((a) => a.questionId === questionId)
      ? this.state.tests.find((t) => t.id === sub.testId)?.questions.find((q) => q.id === questionId)
      : undefined;
    if (question) {
      this.commitPaper(submissionId, (paper) => {
        paper.answers.push({ questionId, type: question.type, marksAwarded: marksAwarded ?? undefined, feedback });
      });
      this.queue(submissionId, questionId, { create: question.type, marks: marksAwarded, feedback });
      return;
    }
    this.commitPaper(submissionId, (paper) => {
      const ans = paper.answers.find((a) => a.questionId === questionId);
      if (ans) {
        if (marksAwarded !== undefined) ans.marksAwarded = marksAwarded ?? undefined;
        if (feedback !== undefined) ans.feedback = feedback;
      }
    });
    this.queue(submissionId, questionId, { marks: marksAwarded, feedback });
    // Results never go out from here: a half-typed mark ("1" on the way to
    // "15") must not reach the student. Release is always a deliberate click
    // (Release & next, or Ctrl/Cmd + Enter) on the marking page.
  }
  /**
   * Grader markup for one image of a photo answer. Saved as you draw, through
   * the marking queue. `erased`: strokes rubbed out here since the last call,
   * so merging with another device's strokes never brings them back.
   */
  saveAnnotations(submissionId: string, questionId: string, imageUrl: string, shapes: Annotation[], erased: string[] = []) {
    // The save writes the answer's whole set of strokes: never before the saved ones are here.
    if (!this.strokesReady(submissionId)) {
      this.report("saveAnnotations: strokes not loaded yet");
      return;
    }
    const sub = this.state.submissions.find((s) => s.id === submissionId);
    if (!sub?.answers.some((a) => a.questionId === questionId)) return;
    const key = `${submissionId}|${questionId}`;
    if (erased.length || this.strokesGone.has(key)) {
      const gone = this.strokesGone.get(key) ?? new Set<string>();
      erased.forEach((id) => gone.add(id));
      // Undo brought one back: it is wanted again.
      shapes.forEach((s) => gone.delete(s.id));
      this.strokesGone.set(key, gone);
    }
    this.commitPaper(submissionId, (paper) => {
      const ans = paper.answers.find((a) => a.questionId === questionId);
      if (!ans) return;
      const next: Annotations = { ...ans.annotations, [imageUrl]: shapes };
      if (!shapes.length) delete next[imageUrl];
      ans.annotations = next;
    });
    this.queue(submissionId, questionId, {}, { url: imageUrl, shapes });
  }
  /**
   * A photo answer's pages in a new order (the marker fixing a student's
   * shuffled photos). Only the same pictures, reordered: never adds or drops one.
   * Markings are kept per picture, so they move with it.
   */
  reorderAnswerPhotos(submissionId: string, questionId: string, urls: string[]) {
    const ans = this.state.submissions.find((s) => s.id === submissionId)?.answers.find((a) => a.questionId === questionId);
    const was = ans?.photoUrls ?? (ans?.photoDataUrl ? [ans.photoDataUrl] : []);
    if (!ans || urls.length !== was.length || [...urls].sort().join("\n") !== [...was].sort().join("\n")) return;
    if (urls.every((u, i) => u === was[i])) return;
    this.commit((d) => {
      const a = d.submissions.find((s) => s.id === submissionId)?.answers.find((x) => x.questionId === questionId);
      if (!a) return;
      a.photoUrls = urls;
      a.photoDataUrl = urls[0];
    });
    this.queue(submissionId, questionId, { order: urls });
  }
  /**
   * Results show the right answers, so none goes out while the test is still
   * open: a student who finished early could pass them on. Returns false (and
   * says why) when it's too soon.
   */
  private stillOpen(testId: string | undefined): boolean {
    const t = testId ? this.state.tests.find((x) => x.id === testId) : undefined;
    if (!t) return false;
    const now = Date.now();
    const at = (iso: string) => new Date(iso).toLocaleString("en-GB", { timeZone: "Asia/Karachi", weekday: "short", hour: "numeric", minute: "2-digit", hour12: true });
    if (now < +new Date(t.closesAt)) {
      this.report(`"${t.title}" is still open until ${at(t.closesAt)}. Release results after it closes, so nobody still sitting it sees the answers.`);
      return true;
    }
    // Reopened for one student: everyone else's results may go out (one late
    // sitter used to hold back the whole class). Said once per test, calmly,
    // because a result shows the right answers.
    const late = lateWindows(this.state)
      .filter((e) => e.testId === t.id && +new Date(e.until) > now && !this.state.submissions.some((s) => s.testId === t.id && s.studentId === e.studentId))
      .sort((a, b) => +new Date(b.until) - +new Date(a.until))[0];
    if (!late || this.lateSaid.has(t.id)) return false;
    this.lateSaid.add(t.id);
    const st = this.state.students.find((x) => x.id === late.studentId);
    this.calm(`${st ? st.username.charAt(0).toUpperCase() + st.username.slice(1) : "A student"} is still sitting "${t.title}" until ${at(late.until)}. Results you release now can reach them before they finish.`);
    return false;
  }

  // ---- "Well built" (Hamza praises a strong Groundwork week) --------------
  /**
   * Sends one student a short note from Hamza. It lands in their notification
   * bell (an activity addressed to them alone) and opens Groundwork. Shown on
   * this screen straight away; if saving fails it comes off again and throws.
   */
  async sendWellBuilt(studentId: string, note: string): Promise<void> {
    if (!this.ownerOnly()) throw new Error("Only Hamza can do that.");
    const row: Activity = {
      id: genId(),
      type: "well_built",
      title: "Well built",
      description: note.trim(),
      studentId,
      link: "/groundwork",
      audience: "student",
      readBy: [],
      clearedBy: [],
      createdAt: new Date().toISOString(),
    };
    this.commit((d) => {
      d.activities = [row, ...d.activities];
    });
    if (DEMO) return;
    const { error } = await supabase().from("activities").insert({
      id: row.id,
      type: row.type,
      title: row.title,
      description: row.description,
      student_id: studentId,
      link: row.link,
      audience: "student",
    });
    if (error) {
      this.commit((d) => {
        d.activities = d.activities.filter((a) => a.id !== row.id);
      });
      throw new Error("Couldn't send it. Check your internet and try again.");
    }
  }

  // ---- Late windows (one student sits a missed test) --------------------
  /**
   * Opens a closed test again for one student only, for `hours` from now.
   * Everyone else still sees it closed. Opening again replaces the old window.
   */
  reopenForStudent(testId: string, studentId: string, hours: number): string {
    this.note(`late:${testId}:${studentId}`, `opened a late window for ${this.nameOf(studentId)} on "${this.titleOf(testId)}"`);
    const until = new Date(Date.now() + hours * 3_600_000).toISOString();
    const t = this.state.tests.find((x) => x.id === testId);
    const when = new Date(until).toLocaleString("en-GB", { timeZone: "Asia/Karachi", weekday: "short", hour: "numeric", minute: "2-digit", hour12: true });
    const row: Activity = {
      id: genId(),
      type: "test_reopened",
      title: `${t?.title ?? "Your test"} is open for you`,
      description: `I've opened it again just for you, until ${when}. Your ${t ? `${t.durationMinutes} minutes start` : "time starts"} when you press Begin.`,
      studentId,
      testId,
      link: `/test/${testId}#until=${until}`,
      audience: "student",
      readBy: [],
      clearedBy: [],
      createdAt: new Date().toISOString(),
    };
    const sameWindow = (a: Activity) => a.type === "test_reopened" && a.testId === testId && a.studentId === studentId;
    this.commit((d) => {
      d.activities = [row, ...d.activities.filter((a) => !sameWindow(a))];
    });
    // One window per student per test: clear the old one, then add the new.
    const sb = supabase();
    this.run(
      Promise.resolve(sb.from("activities").delete().eq("type", "test_reopened").eq("test_id", testId).eq("student_id", studentId)).then(() =>
        sb.from("activities").insert({
          id: row.id,
          type: row.type,
          title: row.title,
          description: row.description,
          student_id: studentId,
          test_id: testId,
          link: row.link,
          audience: "student",
        }),
      ),
      "Couldn't open the test for them",
    );
    return until;
  }
  /**
   * Tags a student as taught in person, or removes the tag. A Hamza-only row
   * in the activities table (see lib/in-person.ts); students never see it.
   */
  setInPerson(studentId: string, on: boolean) {
    if (!this.ownerOnly()) return;
    const isTag = (a: Activity) => a.type === "student_in_person" && a.studentId === studentId;
    const has = this.state.activities.some(isTag);
    if (on === has) return;
    const sb = supabase();
    if (on) {
      const st = this.state.students.find((x) => x.id === studentId);
      const row: Activity = {
        id: genId(),
        type: "student_in_person",
        title: `${st?.username ?? "Student"} is taught in person`,
        studentId,
        audience: "admin",
        readBy: [],
        clearedBy: [],
        createdAt: new Date().toISOString(),
      };
      this.commit((d) => {
        d.activities = [row, ...d.activities];
      });
      this.run(
        sb.from("activities").insert({ id: row.id, type: row.type, title: row.title, student_id: studentId, audience: "admin" }),
        "Couldn't tag them as in person",
      );
    } else {
      this.commit((d) => {
        d.activities = d.activities.filter((a) => !isTag(a));
      });
      this.run(sb.from("activities").delete().eq("type", "student_in_person").eq("student_id", studentId), "Couldn't remove the in-person tag");
    }
  }
  /** Ends a student's late window now. */
  endReopen(testId: string, studentId: string) {
    this.commit((d) => {
      d.activities = d.activities.filter((a) => !(a.type === "test_reopened" && a.testId === testId && a.studentId === studentId));
    });
    this.run(
      supabase().from("activities").delete().eq("type", "test_reopened").eq("test_id", testId).eq("student_id", studentId),
      "Couldn't close their window",
    );
  }
  releaseSubmission(submissionId: string): boolean {
    const releasedAt = new Date().toISOString();
    const sub = this.state.submissions.find((s) => s.id === submissionId);
    if (this.stillOpen(sub?.testId)) return false;
    // Already out (a second tap): the student was told once; don't tell them again.
    if (sub?.status === "released") return true;
    this.note(`release:${submissionId}`, `released ${this.nameOf(sub?.studentId)}'s result for "${this.titleOf(sub?.testId)}"`);
    this.commit((d) => {
      const s = d.submissions.find((x) => x.id === submissionId);
      if (s) { s.status = "released"; s.releasedAt = releasedAt; }
    });
    const tell = () => {
      if (sub) {
        // Addressed to the student: their result is now visible.
        this.announceResult(sub.studentId, sub.testId, submissionId);
      }
      this.queueResultPush(submissionId);
    };
    // The release itself waits for this paper's marks, comments and strokes to
    // be saved: a result must never go out with a mark that didn't arrive.
    // "Mark again" while it waits takes it out of pendingRelease, and then it
    // never goes out.
    const ticket = this.holdForSaves(submissionId);
    if (DEMO) {
      this.run(
        this.afterSaves(submissionId).then((ok): PromiseLike<WriteResult> | WriteResult => {
          if (!ticket.still()) return { error: null };
          ticket.done();
          return ok ? supabase().from("submissions").update({ status: "released", released_at: releasedAt }).eq("id", submissionId) : this.holdRelease([submissionId]);
        }),
        "releaseSubmission",
      );
      tell();
      return true;
    }
    // Only a paper this call actually released tells the student: another tab
    // (or the auto-release timer) may have released it a moment ago.
    this.run(
      this.afterSaves(submissionId).then((ok): PromiseLike<WriteResult> | WriteResult => {
        if (!ticket.still()) return { error: null };
        if (!ok) return this.holdRelease([submissionId]);
        ticket.done();
        return Promise.resolve(
          supabase()
            .from("submissions")
            .update({ status: "released", released_at: releasedAt })
            .eq("id", submissionId)
            .neq("status", "released")
            .select("id"),
        ).then(async (r): Promise<WriteResult> => {
          if (r.error) return r;
          if (((r.data as Row[] | null) ?? []).length) {
            tell();
            return r;
          }
          // Nothing changed: fine if another tab already released it, but if
          // the database refused (a sign-in that ran out) it is not out.
          const now = await supabase().from("submissions").select("status").eq("id", submissionId).maybeSingle();
          if (!now.error && (now.data as Row | null)?.status === "released") return r;
          return this.holdRelease([submissionId], "refused");
        });
      }),
      "releaseSubmission",
    );
    return true;
  }
  /**
   * A mark on these papers never saved, so they were not released: back to
   * "to mark" on screen, with one plain line. Returns a no-error result for run().
   */
  private holdRelease(ids: string[], why: "unsaved" | "refused" = "unsaved"): WriteResult {
    ids.forEach((id) => this.pendingRelease.delete(id));
    // Signed out meanwhile: nothing of theirs is on screen to put back.
    if (!this.state.submissions.some((s) => ids.includes(s.id))) return { error: null };
    this.commit((d) => {
      for (const s of d.submissions) {
        if (ids.includes(s.id) && s.status === "released") {
          s.status = "submitted";
          s.releasedAt = undefined;
        }
      }
    });
    const first = this.state.submissions.find((s) => s.id === ids[0]);
    const who = ids.length === 1 ? `${this.nameOf(first?.studentId).replace(/^./, (c) => c.toUpperCase())}'s result was` : `${ids.length} results were`;
    this.report(
      why === "unsaved"
        ? `${who} not released because a mark has not saved yet. Release again once the page says Saved.`
        : `${who} not released: the portal could not save the release. Reload the page and release again.`,
    );
    return { error: null };
  }
  // Phone notification for released results. Batched for a moment so
  // "Release all" sends one notification per student, not one per paper.
  private pushQueue: string[] = [];
  private pushTimer: ReturnType<typeof setTimeout> | null = null;
  private queueResultPush(id: string) {
    if (DEMO) return;
    this.pushQueue.push(id);
    if (this.pushTimer) return;
    this.pushTimer = setTimeout(async () => {
      const ids = this.pushQueue.splice(0);
      this.pushTimer = null;
      try {
        const { data } = await supabase().auth.getSession();
        const token = data.session?.access_token;
        if (!token) return;
        await fetch("/api/notify/released", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ ids }),
        });
      } catch {
        // Not critical: the 15-minute reminder run sends any result not yet notified.
      }
    }, 2000);
  }
  bulkReleaseForTest(testId: string): boolean {
    if (this.stillOpen(testId)) return false;
    const releasedAt = new Date().toISOString();
    // Captured before the commit flips them to "released" — afterwards there is
    // no way to tell which submissions this call actually released.
    // Only fully marked papers: an unmarked written answer must never go out as a zero.
    const test = this.state.tests.find((t) => t.id === testId);
    const released = test ? this.state.submissions.filter((s) => s.testId === testId && s.status === "submitted" && isFullyGraded(test, s)) : [];
    if (released.length) this.note(`releaseAll:${testId}`, `released ${released.length} result${released.length === 1 ? "" : "s"} for "${this.titleOf(testId)}"`);
    const ids = new Set(released.map((s) => s.id));
    this.commit((d) => {
      d.submissions
        .filter((s) => ids.has(s.id))
        .forEach((s) => { s.status = "released"; s.releasedAt = releasedAt; });
    });
    // Waits for those papers' marking saves, like a single release, and then
    // releases exactly those papers (by id): one handed in meanwhile, still
    // unmarked, is not swept up with them. "Mark again" on one leaves it out.
    const tickets = released.map((s) => ({ s, ticket: this.holdForSaves(s.id) }));
    this.run(
      Promise.all(released.map((s) => this.afterSaves(s.id))).then((oks): PromiseLike<WriteResult> | WriteResult => {
        const still = tickets.filter((t) => t.ticket.still());
        if (!still.length) return { error: null };
        if (!oks.every(Boolean)) return this.holdRelease(still.map((t) => t.s.id));
        still.forEach((t) => t.ticket.done());
        return Promise.resolve(
          supabase()
            .from("submissions")
            .update({ status: "released", released_at: releasedAt })
            .in("id", still.map((t) => t.s.id))
            .eq("status", "submitted")
            .select("id"),
        ).then((r): WriteResult => {
          if (r.error) return r;
          const out = new Set(((r.data as Row[] | null) ?? []).map((x) => x.id as string));
          for (const { s } of still) {
            if (!out.has(s.id)) continue;
            // A result is personal, so this is addressed per student rather than
            // broadcast to the cohort: students who did not sit the test get nothing.
            this.announceResult(s.studentId, testId, s.id);
            // Phone notification too (batched into one per student, quiet rules apply).
            this.queueResultPush(s.id);
          }
          return r;
        });
      }),
      "bulkReleaseForTest",
    );
    return true;
  }
  /** Tell one student their result for a test is now available. */
  private announceResult(studentId: string, testId: string, submissionId: string) {
    const test = this.state.tests.find((t) => t.id === testId);
    this.logActivity({
      type: "result_released",
      title: `Your result for "${test?.title ?? "your test"}" is ready`,
      description: test?.subject,
      studentId,
      testId,
      submissionId,
      link: `/results/${testId}`,
      audience: "student",
    });
  }
  unreleaseSubmission(submissionId: string) {
    {
      const paper = this.state.submissions.find((x) => x.id === submissionId);
      this.note(`unrelease:${submissionId}`, `took back ${this.nameOf(paper?.studentId)}'s result for "${this.titleOf(paper?.testId)}" to mark again`);
    }
    // A release still waiting for this paper's saves must not go out after this.
    this.pendingRelease.delete(submissionId);
    this.commit((d) => {
      const sub = d.submissions.find((s) => s.id === submissionId);
      if (sub) { sub.status = "submitted"; sub.releasedAt = undefined; }
    });
    this.run(
      supabase().from("submissions").update({ status: "submitted", released_at: null }).eq("id", submissionId),
      "unreleaseSubmission",
    );
  }
  deleteSubmission(submissionId: string) {
    if (!this.ownerOnly()) return;
    const gone = this.state.submissions.find((s) => s.id === submissionId);
    this.commit((d) => { d.submissions = d.submissions.filter((s) => s.id !== submissionId); });
    this.run(supabase().from("submissions").delete().eq("id", submissionId), "deleteSubmission");
    // If they sit it again, their old start time and saved copy no longer count (a fresh clock, see lib/sitting.ts).
    if (gone && !DEMO) void import("@/lib/sitting").then((m) => m.resetSitting(gone.testId, gone.studentId));
  }

  // ---- Announcements ---------------------------------------------------
  /** Phones reached, "morning" when it waits for 8 am (posted at night), or null when it couldn't go out. */
  async addAnnouncement(input: Omit<Announcement, "id" | "createdAt" | "dismissedBy">, toPhones = false): Promise<number | "morning" | null> {
    this.note(`ann:${input.body.slice(0, 40)}`, `posted an announcement: "${input.body.slice(0, 80)}"`);
    const id = genId();
    const createdAt = new Date().toISOString();
    this.commit((d) => d.announcements.unshift({ ...input, id, createdAt, dismissedBy: [] }));
    if (DEMO) return toPhones ? 0 : null;
    // Students are told only once it's really saved; if it fails, it comes off the screen again.
    const { error } = await supabase().from("announcements").insert({
      id,
      body: input.body,
      pinned: input.pinned,
      cohort_id: input.cohortId,
      created_at: createdAt,
      dismissed_by: [],
    });
    if (error) {
      this.commit((d) => {
        d.announcements = d.announcements.filter((a) => a.id !== id);
      });
      throw new Error("Couldn't post the announcement. Try again.");
    }
    // Same cohort scoping the announcement itself uses (null = every cohort),
    // so the notification reaches exactly its readers.
    this.logActivity({
      type: "announcement_posted",
      title: "New announcement",
      description: input.body,
      cohortId: input.cohortId,
      link: "/dashboard",
      audience: "student",
    });
    if (!toPhones) return null;
    try {
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token;
      if (!token) return null;
      const res = await fetch("/api/notify/announcement", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ id, cohortId: input.cohortId, text: input.body }),
      });
      // A refused or failed send is "couldn't go out", not "no phones to notify".
      if (!res.ok) return null;
      const out = (await res.json()) as { sent?: number; held?: boolean };
      return out.held ? "morning" : (out.sent ?? 0);
    } catch {
      return null;
    }
  }
  /**
   * A message to chosen students only (a list Hamza ticked, or online only, or
   * in person only): it lands in each one's notifications, as a note from
   * Hamza, and optionally on their phones. Not a pinned notice on Home.
   * Returns phones reached, "night" (didn't buzz), or null (couldn't go out).
   */
  async messageStudents(studentIds: string[], text: string, toPhones = false): Promise<number | "night" | null> {
    const ids = [...new Set(studentIds)];
    if (!ids.length) return null;
    const ref = genId();
    this.note(`msg:${text.slice(0, 40)}`, `sent a message to ${ids.length} ${ids.length === 1 ? "student" : "students"}: "${text.slice(0, 80)}"`);
    const createdAt = new Date().toISOString();
    const rows = ids.map((studentId) => ({ id: genId(), studentId }));
    this.commit((d) => {
      d.activities.unshift(
        ...rows.map((r) => ({ id: r.id, type: "announcement_posted" as const, title: "A note from Hamza", description: text, studentId: r.studentId, link: "/notifications", audience: "student" as const, readBy: [], clearedBy: [], createdAt })),
      );
    });
    if (DEMO) return toPhones ? 0 : null;
    const { error } = await supabase()
      .from("activities")
      .insert(rows.map((r) => ({ id: r.id, type: "announcement_posted", title: "A note from Hamza", description: text, student_id: r.studentId, link: "/notifications", audience: "student", created_at: createdAt })));
    if (error) {
      const gone = new Set(rows.map((r) => r.id));
      this.commit((d) => {
        d.activities = d.activities.filter((a) => !gone.has(a.id));
      });
      throw new Error("Couldn't send the message. Try again.");
    }
    if (!toPhones) return null;
    try {
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token;
      if (!token) return null;
      const res = await fetch("/api/notify/announcement", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ id: ref, text, studentIds: ids }),
      });
      if (!res.ok) return null;
      const out = (await res.json()) as { sent?: number; quiet?: boolean };
      return out.quiet ? "night" : (out.sent ?? 0);
    } catch {
      return null;
    }
  }
  updateAnnouncement(id: string, patch: Partial<Pick<Announcement, "body" | "pinned" | "cohortId">>) {
    this.note(`annedit:${id}`, "edited an announcement");
    this.commit((d) => {
      const a = d.announcements.find((x) => x.id === id);
      if (a) Object.assign(a, patch);
    });
    const row: Row = {};
    if (patch.body !== undefined) row.body = patch.body;
    if (patch.pinned !== undefined) row.pinned = patch.pinned;
    if (patch.cohortId !== undefined) row.cohort_id = patch.cohortId;
    this.run(supabase().from("announcements").update(row).eq("id", id), "updateAnnouncement");
  }
  deleteAnnouncement(id: string) {
    this.note(`anndel:${id}`, "deleted an announcement");
    this.commit((d) => { d.announcements = d.announcements.filter((a) => a.id !== id); });
    this.run(supabase().from("announcements").delete().eq("id", id), "deleteAnnouncement");
  }
  dismissAnnouncement(id: string, studentId: string) {
    this.commit((d) => {
      const a = d.announcements.find((x) => x.id === id);
      if (a && !a.dismissedBy.includes(studentId)) a.dismissedBy.push(studentId);
    });
    // Students can't UPDATE announcements directly — go through the RPC.
    this.run(supabase().rpc("dismiss_announcement", { p_id: id }), "dismissAnnouncement");
  }

  /**
   * Switch a cohort on or off. Off means its students cannot use the portal
   * (the database resolves them to nobody) and it disappears from filters and
   * analytics. Nothing is deleted and it can be switched back on.
   */
  setCohortActive(id: string, active: boolean) {
    if (!this.ownerOnly()) return;
    this.commit((d) => {
      const c = d.cohorts.find((x) => x.id === id);
      if (c) c.active = active;
    });
    this.run(supabase().from("cohorts").update({ active }).eq("id", id), "setCohortActive");
  }

  // ---- Reminders --------------------------------------------------------
  /**
   * Record that a reminder has been dealt with. The panel derives what is due
   * and subtracts these, so the same parent is never chased twice for the same
   * test, absence or report.
   */
  markReminderSent(studentId: string, kind: string, ref: string) {
    if (!this.ownerOnly()) return;
    const id = genId();
    const sentAt = new Date().toISOString();
    this.commit((d) => {
      // Logged again: the server's upsert moves sent_at, so the copy here does too.
      const had = d.remindersSent.find((r) => r.studentId === studentId && r.kind === kind && r.ref === ref);
      if (had) had.sentAt = sentAt;
      else d.remindersSent.push({ id, studentId, kind, ref, sentAt });
    });
    this.run(
      supabase().from("reminders_sent").upsert(
        { id, student_id: studentId, kind, ref, sent_at: sentAt },
        { onConflict: "student_id,kind,ref" },
      ),
      "markReminderSent",
    );
  }
  /** Undo one log row (a message logged by mistake, a skip, a mute). Matched on its unique key, not the id. */
  unmarkReminderSent(studentId: string, kind: string, ref: string) {
    if (!this.ownerOnly()) return;
    this.commit((d) => {
      d.remindersSent = d.remindersSent.filter((r) => !(r.studentId === studentId && r.kind === kind && r.ref === ref));
    });
    this.run(supabase().from("reminders_sent").delete().eq("student_id", studentId).eq("kind", kind).eq("ref", ref), "unmarkReminderSent");
  }

  // ---- Monthly reports --------------------------------------------------
  /**
   * Record a generated report and hand back its private link.
   *
   * One row per student per month. A link still in date is kept and gets 7
   * days from now, with the new PDF behind it, so a message already in a
   * parent's chat keeps opening. Only a finished link gets a new token.
   * `markReportSent` then restarts the 7 days from the actual send.
   */
  async saveReport(input: {
    studentId: string;
    month: string;
    pdfUrl: string;
    teacherNote?: string;
  }): Promise<ReportRecord> {
    if (!this.ownerOnly()) throw new Error("Only Hamza can do that.");
    const existing = this.state.reports.find(
      (r) => r.studentId === input.studentId && r.month === input.month,
    );
    // A link already out for this month keeps working: building the report
    // again (a second Send, a restarted run, a Skip after the chat opened) puts
    // the new PDF behind the SAME link while it is in date, so the message a
    // parent already holds never goes dead (Hamza, 2026-12-01: many parents saw
    // "This link isn't working"). Asked of the database, not this device's
    // copy, which can be behind. Only a finished link gets a new token.
    const { data: saved } = await supabase()
      .from("reports")
      .select("id, token, expires_at")
      .eq("student_id", input.studentId)
      .eq("month", input.month)
      .maybeSingle();
    const kept = saved as { id: string; token: string; expires_at: string } | null;
    const id = kept?.id ?? existing?.id ?? genId();
    const token = kept && isReportLinkLive(kept.expires_at) ? kept.token : reportToken();

    const { data, error } = await supabase()
      .from("reports")
      .upsert(
        {
          id,
          student_id: input.studentId,
          month: input.month,
          token,
          pdf_url: input.pdfUrl,
          teacher_note: input.teacherNote ?? null,
          expires_at: reportLinkExpiry(),
        },
        { onConflict: "student_id,month" },
      )
      .select()
      .single();
    if (error) {
      this.report(`saveReport: ${error.message}`);
      throw new Error(error.message);
    }

    const row = mapReport(data as Row);
    this.commit((d) => {
      const idx = d.reports.findIndex((r) => r.id === row.id);
      if (idx >= 0) d.reports[idx] = row;
      else d.reports.unshift(row);
    });
    return row;
  }

  /**
   * Stamp a report as sent, so the reminders panel stops asking for it, and
   * start its link's 7 days from this moment (the Send or "Sent, next" press).
   */
  markReportSent(reportId: string) {
    if (!this.ownerOnly()) return;
    const now = Date.now();
    const sentAt = new Date(now).toISOString();
    const expiresAt = reportLinkExpiry(now);
    this.commit((d) => {
      const r = d.reports.find((x) => x.id === reportId);
      if (r) {
        r.sentAt = sentAt;
        r.expiresAt = expiresAt;
      }
    });
    this.run(supabase().from("reports").update({ sent_at: sentAt, expires_at: expiresAt }).eq("id", reportId), "markReportSent");
  }

  /**
   * "Send a fresh link" for a report already made: same PDF and note, 7 days
   * from now. A link still in date is kept, so the message a parent already
   * holds keeps opening; only a finished link gets a new token. Awaited, so
   * the link only goes out once it really works.
   */
  async freshReportLink(reportId: string): Promise<ReportRecord> {
    if (!this.ownerOnly()) throw new Error("Only Hamza can do that.");
    const now = Date.now();
    const { data: saved } = await supabase().from("reports").select("token, expires_at").eq("id", reportId).maybeSingle();
    const kept = saved as { token: string; expires_at: string } | null;
    const token = kept && isReportLinkLive(kept.expires_at, now) ? kept.token : reportToken();
    const { data, error } = await supabase()
      .from("reports")
      .update({ token, sent_at: new Date(now).toISOString(), expires_at: reportLinkExpiry(now) })
      .eq("id", reportId)
      .select()
      .single();
    if (error) {
      this.report(`freshReportLink: ${error.message}`);
      throw new Error("Could not make a fresh link. Try again.");
    }
    const row = mapReport(data as Row);
    this.commit((d) => {
      const idx = d.reports.findIndex((r) => r.id === row.id);
      if (idx >= 0) d.reports[idx] = row;
    });
    return row;
  }

  // ---- Attendance -------------------------------------------------------
  /**
   * Mark one student for one day. Everyone starts present, so this is only
   * called for the names the teacher actually taps.
   */
  setAttendance(studentId: string, classId: string | null, date: string, status: AttendanceStatus) {
    this.note(`attendance:${classId}:${date}`, `marked attendance for ${date}`);
    const existing = this.state.attendanceDays.find(
      (a) => a.studentId === studentId && a.classId === classId && a.date === date,
    );
    const id = existing?.id ?? genId();
    this.commit((d) => {
      const idx = d.attendanceDays.findIndex((a) => a.id === id);
      const row: AttendanceDay = { id, studentId, classId, date, status };
      if (idx >= 0) d.attendanceDays[idx] = row;
      else d.attendanceDays.push(row);
    });
    const saved = Promise.resolve(
      supabase().from("attendance_days").upsert(
        { id, student_id: studentId, class_id: classId, on_date: date, status },
        { onConflict: "student_id,class_id,on_date" },
      ),
    );
    this.markSaves.set(id, saved);
    this.run(saved, "setAttendance");
  }

  /** The latest save of each mark tapped here, so taking one off waits for it and can't be overtaken. */
  private markSaves = new Map<string, Promise<unknown>>();

  /**
   * Take one mark off again: that student is back to not marked for the day.
   * Returns an undo that puts the same mark back, unless they were marked by
   * hand since (then it says false and leaves the newer mark alone).
   */
  clearAttendance(id: string): () => boolean {
    const row = this.state.attendanceDays.find((a) => a.id === id);
    if (!row) return () => false;
    this.note(`attendance:${row.classId}:${row.date}`, `took off an attendance mark for ${row.date}`);
    this.commit((d) => {
      d.attendanceDays = d.attendanceDays.filter((a) => a.id !== id);
    });
    const gone = (this.markSaves.get(id) ?? Promise.resolve())
      .catch(() => undefined)
      .then(() => supabase().from("attendance_days").delete().eq("id", id));
    this.run(gone, "clearAttendance");
    return () => {
      if (this.state.attendanceDays.some((a) => a.studentId === row.studentId && a.date === row.date && a.classId === row.classId)) return false;
      this.commit((d) => {
        d.attendanceDays.push(row);
      });
      const back = gone
        .catch(() => undefined)
        .then(() =>
          supabase().from("attendance_days").upsert(
            { id, student_id: row.studentId, class_id: row.classId, on_date: row.date, status: row.status },
            { onConflict: "student_id,class_id,on_date" },
          ),
        );
      this.markSaves.set(id, back);
      this.run(back, "undoClearAttendance");
      return true;
    };
  }

  /**
   * "Mark the rest": one save for every student listed (all unmarked that day).
   * Returns an undo that removes exactly the marks this made, after the save
   * has landed, leaving any of them changed by hand since. The undo returns how
   * many it put back.
   */
  markAttendanceMany(studentIds: string[], classId: string | null, date: string, status: AttendanceStatus): () => number {
    const rows: AttendanceDay[] = studentIds.map((studentId) => ({ id: genId(), studentId, classId, date, status }));
    if (!rows.length) return () => 0;
    this.commit((d) => {
      d.attendanceDays.push(...rows);
    });
    // Promise.resolve runs the request once, so the undo can wait for it.
    const saved = Promise.resolve(
      supabase()
        .from("attendance_days")
        .upsert(
          rows.map((r) => ({ id: r.id, student_id: r.studentId, class_id: classId, on_date: date, status })),
          { onConflict: "student_id,class_id,on_date" },
        ),
    );
    this.run(saved, "markAttendanceMany");
    return () => {
      const made = new Set(rows.map((r) => r.id));
      const ids = this.state.attendanceDays.filter((a) => made.has(a.id) && a.status === status).map((a) => a.id);
      if (!ids.length) return 0;
      const gone = new Set(ids);
      this.commit((d) => {
        d.attendanceDays = d.attendanceDays.filter((a) => !gone.has(a.id));
      });
      for (let i = 0; i < ids.length; i += 150) {
        const part = ids.slice(i, i + 150);
        this.run(
          saved.then(() => supabase().from("attendance_days").delete().in("id", part).eq("status", status)),
          "undoAttendance",
        );
      }
      return ids.length;
    };
  }

  /**
   * A class day that never took place: every register mark for that level and
   * date goes, so nobody is counted present or absent for it. Returns how many.
   */
  clearAttendanceDay(classId: string, date: string): number {
    const ids = this.state.attendanceDays.filter((a) => a.classId === classId && a.date === date).map((a) => a.id);
    if (!ids.length) return 0;
    const gone = new Set(ids);
    this.commit((d) => {
      d.attendanceDays = d.attendanceDays.filter((a) => !gone.has(a.id));
    });
    for (let i = 0; i < ids.length; i += 150) {
      this.run(supabase().from("attendance_days").delete().in("id", ids.slice(i, i + 150)), "clearAttendanceDay");
    }
    return ids.length;
  }

  /** The month's percentage, typed by hand or accepted from the daily register. */
  setMonthlyAttendance(studentId: string, month: string, percent: number) {
    this.note(`attmonth:${month}`, `set monthly attendance for ${month}`);
    const clamped = Math.max(0, Math.min(100, Math.round(percent * 10) / 10));
    const existing = this.state.attendanceMonths.find(
      (a) => a.studentId === studentId && a.month === month,
    );
    const id = existing?.id ?? genId();
    this.commit((d) => {
      const idx = d.attendanceMonths.findIndex((a) => a.id === id);
      const row: AttendanceMonth = { id, studentId, month, percent: clamped };
      if (idx >= 0) d.attendanceMonths[idx] = row;
      else d.attendanceMonths.push(row);
    });
    this.run(
      supabase().from("attendance_months").upsert(
        { id, student_id: studentId, month, percent: clamped },
        { onConflict: "student_id,month" },
      ),
      "setMonthlyAttendance",
    );
  }

  // ---- Weekly assignments ----------------------------------------------
  addAssignment(input: Omit<Assignment, "id" | "createdAt">) {
    if (!this.ownerOnly()) throw new Error("Only Hamza can do that.");
    const id = genId();
    const createdAt = new Date().toISOString();
    this.commit((d) => d.assignments.unshift({ ...input, id, createdAt }));
    this.run(
      supabase().from("assignments").insert({
        id,
        title: input.title,
        instructions: input.instructions ?? null,
        attachment_urls: input.attachments,
        due_at: input.dueAt,
        cohort_id: input.cohortId,
        class_id: input.classId,
        subject_id: input.subjectId,
      }),
      "addAssignment",
    );
    return id;
  }
  updateAssignment(id: string, patch: Omit<Assignment, "id" | "createdAt">) {
    if (!this.ownerOnly()) return;
    this.commit((d) => {
      const idx = d.assignments.findIndex((a) => a.id === id);
      if (idx >= 0) d.assignments[idx] = { ...d.assignments[idx], ...patch };
    });
    this.run(
      supabase().from("assignments").update({
        title: patch.title,
        instructions: patch.instructions ?? null,
        attachment_urls: patch.attachments,
        due_at: patch.dueAt,
        cohort_id: patch.cohortId,
        class_id: patch.classId,
        subject_id: patch.subjectId,
      }).eq("id", id),
      "updateAssignment",
    );
  }
  /**
   * The homework form's save. Unlike addAssignment and updateAssignment it
   * waits for the database, so the form only says "saved" once it really is.
   * If the save fails, the list goes back to what is saved and this throws,
   * so the form can stay open with everything typed still in it.
   */
  async saveAssignment(id: string | null, input: Omit<Assignment, "id" | "createdAt">): Promise<string> {
    // Staff with the Homework switch set and edit homework too (the page itself is closed to the rest). Deleting stays Hamza's.
    const row = {
      title: input.title,
      instructions: input.instructions ?? null,
      attachment_urls: input.attachments,
      due_at: input.dueAt,
      cohort_id: input.cohortId,
      class_id: input.classId,
      subject_id: input.subjectId,
    };
    const newId = id ?? genId();
    const before = id ? this.state.assignments.find((a) => a.id === id) : undefined;
    if (id) {
      this.commit((d) => {
        const idx = d.assignments.findIndex((a) => a.id === id);
        if (idx >= 0) d.assignments[idx] = { ...d.assignments[idx], ...input };
      });
    } else {
      const createdAt = new Date().toISOString();
      this.commit((d) => d.assignments.unshift({ ...input, id: newId, createdAt }));
    }
    this.pendingWrites++;
    this.writeCount++;
    let problem: string | null = null;
    try {
      const sb = supabase().from("assignments");
      const { error } = id ? await sb.update(row).eq("id", id) : await sb.insert({ id: newId, ...row });
      if (error) problem = error.message;
    } catch (e) {
      problem = String(e);
    } finally {
      this.pendingWrites--;
    }
    if (problem) {
      console.error("[store]", `${id ? "updateAssignment" : "addAssignment"}: ${problem}`);
      this.commit((d) => {
        if (!id) d.assignments = d.assignments.filter((a) => a.id !== newId);
        else if (before) {
          const idx = d.assignments.findIndex((a) => a.id === id);
          if (idx >= 0) d.assignments[idx] = before;
        }
      });
      throw new Error("Not saved. Check your internet and try again.");
    }
    return newId;
  }
  deleteAssignment(id: string) {
    if (!this.ownerOnly()) return;
    this.commit((d) => {
      d.assignments = d.assignments.filter((a) => a.id !== id);
      d.assignmentSubmissions = d.assignmentSubmissions.filter((s) => s.assignmentId !== id);
    });
    this.run(supabase().from("assignments").delete().eq("id", id), "deleteAssignment");
  }
  /** Hand in (or replace) a student's files for one assignment. Throws if not saved. */
  async submitAssignment(assignmentId: string, studentId: string, fileUrls: string[]): Promise<void> {
    const existing = this.state.assignmentSubmissions.find(
      (s) => s.assignmentId === assignmentId && s.studentId === studentId,
    );
    const id = existing?.id ?? genId();
    // Adding or removing a page after an on-time hand-in keeps the on-time
    // time, so the homework doesn't flip to "Handed in late".
    const due = this.state.assignments.find((a) => a.id === assignmentId)?.dueAt;
    const keepTime = existing && due && +new Date(existing.submittedAt) <= +new Date(due);
    const submittedAt = keepTime ? existing.submittedAt : new Date().toISOString();
    this.commit((d) => {
      const idx = d.assignmentSubmissions.findIndex((s) => s.id === id);
      const row = { ...(existing ?? { id, assignmentId, studentId }), fileUrls, submittedAt } as AssignmentSubmission;
      if (idx >= 0) d.assignmentSubmissions[idx] = row;
      else d.assignmentSubmissions.push(row);
    });
    // One row per student per assignment (unique constraint), so re-handing in
    // replaces the files instead of stacking duplicates.
    const { error } = await supabase().from("assignment_submissions").upsert(
      { id, assignment_id: assignmentId, student_id: studentId, file_urls: fileUrls, submitted_at: submittedAt },
      { onConflict: "assignment_id,student_id" },
    );
    if (error) {
      // Undo the optimistic row so the badge doesn't claim it was handed in.
      this.commit((d) => {
        d.assignmentSubmissions = d.assignmentSubmissions.filter((s) => s.id !== id);
        if (existing) d.assignmentSubmissions.push(existing);
      });
      console.error("[store] submitAssignment:", error.message);
      throw new Error("Not handed in. Check your internet and try again.");
    }
    // Hamza's bell: who handed in what (re-handing in says so).
    const assignment = this.state.assignments.find((a) => a.id === assignmentId);
    const who = this.state.students.find((s) => s.id === studentId)?.username ?? "A student";
    this.logActivity({
      type: "test_submitted",
      title: `${who} ${existing ? "re-handed in" : "handed in"} "${assignment?.title ?? "an assignment"}"`,
      description: this.state.subjects.find((x) => x.id === assignment?.subjectId)?.name,
      studentId,
      link: "/admin/assignments",
    });
  }
  /** Teacher's reply. Assignments carry no marks — feedback is the whole grade. Throws if not saved (the student is only told once it is). */
  async setAssignmentFeedback(submissionId: string, feedback: string): Promise<void> {
    const feedbackAt = new Date().toISOString();
    const before = this.state.assignmentSubmissions.find((x) => x.id === submissionId);
    const prev = before ? { feedback: before.feedback, feedbackAt: before.feedbackAt } : null;
    // The student's bell goes out only the first time a reply is given, not on every later edit.
    const firstReply = !!before && !before.feedback?.trim() && !!feedback.trim();
    this.commit((d) => {
      const s = d.assignmentSubmissions.find((x) => x.id === submissionId);
      if (s) { s.feedback = feedback; s.feedbackAt = feedbackAt; }
    });
    this.pendingWrites++;
    this.writeCount++;
    let problem: string | null = null;
    try {
      const { error } = await supabase().from("assignment_submissions").update({ feedback, feedback_at: feedbackAt }).eq("id", submissionId);
      if (error) problem = error.message;
    } catch (e) {
      problem = String(e);
    } finally {
      this.pendingWrites--;
    }
    if (problem) {
      console.error("[store]", `setAssignmentFeedback: ${problem}`);
      this.commit((d) => {
        const s = d.assignmentSubmissions.find((x) => x.id === submissionId);
        if (s && prev) { s.feedback = prev.feedback; s.feedbackAt = prev.feedbackAt; }
      });
      throw new Error("Not sent. Check your internet and try again.");
    }
    if (before && firstReply) {
      // The student's bell: Hamza replied (the reply itself is on Assignments).
      const assignment = this.state.assignments.find((a) => a.id === before.assignmentId);
      this.logActivity({
        type: "submission_reviewed",
        title: assignment?.title ? `I replied on your homework "${assignment.title}"` : "I replied on your homework",
        description: this.state.subjects.find((x) => x.id === assignment?.subjectId)?.name,
        studentId: before.studentId,
        // Straight to that homework (its card opens even inside Done).
        link: `/assignments#a-${before.assignmentId}`,
        audience: "student",
      });
    }
  }

  // ---- Question bank ---------------------------------------------------
  addBankItem(item: Omit<QuestionBankItem, "id">) {
    this.note("bank", "changed the question bank");
    const id = genId();
    this.commit((d) => d.bank.push({ ...item, id } as QuestionBankItem));
    this.run(supabase().from("question_bank").insert(bankToRow(id, item)), "addBankItem");
  }
  updateBankItem(id: string, item: Omit<QuestionBankItem, "id">) {
    this.note("bank", "changed the question bank");
    this.commit((d) => {
      const idx = d.bank.findIndex((b) => b.id === id);
      if (idx >= 0) d.bank[idx] = { ...item, id } as QuestionBankItem;
    });
    const { id: _id, ...fields } = bankToRow(id, item);
    void _id;
    this.run(supabase().from("question_bank").update(fields).eq("id", id), "updateBankItem");
  }
  deleteBankItem(id: string) {
    this.note("bank", "changed the question bank");
    this.commit((d) => { d.bank = d.bank.filter((b) => b.id !== id); });
    this.run(supabase().from("question_bank").delete().eq("id", id), "deleteBankItem");
  }

  // ---- Notes -----------------------------------------------------------
  /**
   * Throws on failure. The optimistic row is rolled back first, so a note that
   * never reached the database can't linger in the UI looking uploaded and then
   * "disappear" on the next reload — the caller shows the real error instead.
   */
  async addNote(title: string, fileUrl: string, fileType: string, fileName: string): Promise<string> {
    if (!this.ownerOnly()) throw new Error("Only Hamza can do that.");
    const id = genId();
    const createdAt = new Date().toISOString();
    this.commit((d) => d.notes.unshift({ id, title, fileUrl, fileType, fileName, createdAt }));
    const { error } = await supabase().from("notes").insert({
      id, title, file_url: fileUrl, file_type: fileType, file_name: fileName, created_at: createdAt,
    });
    if (error) {
      this.commit((d) => { d.notes = d.notes.filter((n) => n.id !== id); });
      this.report(`addNote: ${error.message}`);
      throw new Error(`Could not save the note: ${error.message}`);
    }
    this.logActivity({
      type: "notes_uploaded",
      title: `Notes uploaded: "${title}"`,
      description: "Not visible to students until it is assigned.",
      noteId: id,
      link: "/admin/notes",
    });
    return id;
  }
  /**
   * Clear out a finished cohort's notes: notes shared only with this cohort are
   * deleted; notes also shared with other cohorts just stop going to this one.
   * Returns how many were deleted and how many were only unlinked.
   */
  cohortNotes(cohortId: string) {
    const mine = this.state.noteAssignments.filter((na) => na.cohortId === cohortId);
    const noteIds = [...new Set(mine.map((na) => na.noteId))];
    const onlyHere = noteIds.filter((id) => this.state.noteAssignments.every((na) => na.noteId !== id || na.cohortId === cohortId));
    return { onlyHere, shared: noteIds.filter((id) => !onlyHere.includes(id)), links: mine };
  }
  clearCohortNotes(cohortId: string): { deleted: number; unlinked: number } {
    const { onlyHere, shared, links } = this.cohortNotes(cohortId);
    for (const id of onlyHere) this.deleteNote(id);
    const linkIds = links.filter((na) => shared.includes(na.noteId)).map((na) => na.id);
    if (linkIds.length) {
      this.commit((d) => {
        d.noteAssignments = d.noteAssignments.filter((na) => !linkIds.includes(na.id));
      });
      this.run(supabase().from("note_assignments").delete().in("id", linkIds), "clearCohortNotes");
    }
    return { deleted: onlyHere.length, unlinked: shared.length };
  }
  deleteNote(id: string) {
    if (!this.ownerOnly()) return;
    const title = this.state.notes.find((n) => n.id === id)?.title;
    this.commit((d) => {
      d.notes = d.notes.filter((n) => n.id !== id);
      d.noteAssignments = d.noteAssignments.filter((na) => na.noteId !== id);
    });
    if (DEMO) {
      this.logActivity({ type: "notes_deleted", title: `Notes deleted: "${title ?? "Untitled"}"` });
      return;
    }
    // A delete the database refuses (sign-in expired, a rule) comes back with
    // no error and no rows: that is a failure too, so it is said, and the
    // screen re-reads instead of showing a note gone that is still there.
    this.run(
      Promise.resolve(supabase().from("notes").delete().eq("id", id).select("id")).then((r) => {
        if (r.error) return r;
        if (!((r.data as Row[] | null) ?? []).length) return { error: { message: "nothing was deleted" } };
        // No noteId: the FK would cascade this entry away with the note itself.
        this.logActivity({ type: "notes_deleted", title: `Notes deleted: "${title ?? "Untitled"}"` });
        return r;
      }),
      "deleteNote",
    );
  }
  /** Rename a note, or hide/show it for students (a marker on its file type). Throws on failure. */
  async updateNote(id: string, patch: { title?: string; fileType?: string }): Promise<void> {
    if (!this.ownerOnly()) throw new Error("Only Hamza can do that.");
    const before = this.state.notes.find((n) => n.id === id);
    if (!before) return;
    this.commit((d) => {
      d.notes = d.notes.map((n) => (n.id === id ? { ...n, ...patch } : n));
    });
    if (DEMO) return;
    const row: Record<string, string> = {};
    if (patch.title !== undefined) row.title = patch.title;
    if (patch.fileType !== undefined) row.file_type = patch.fileType;
    const { error } = await supabase().from("notes").update(row).eq("id", id);
    if (error) {
      this.commit((d) => {
        d.notes = d.notes.map((n) => (n.id === id ? before : n));
      });
      this.report(`updateNote: ${error.message}`);
      throw new Error(`Could not save the change: ${error.message}`);
    }
  }
  /** Rolls the optimistic row back if the insert fails, so an assignment can
   *  never appear attached to a note without existing in the database. */
  async addNoteAssignment(noteId: string, cohortId: string, classId: string | null, subjectId: string | null): Promise<void> {
    if (!this.ownerOnly()) throw new Error("Only Hamza can do that.");
    const id = genId();
    const createdAt = new Date().toISOString();
    this.commit((d) => d.noteAssignments.push({ id, noteId, cohortId, classId, subjectId, createdAt }));
    const { error } = await supabase()
      .from("note_assignments")
      .insert({ id, note_id: noteId, cohort_id: cohortId, class_id: classId, subject_id: subjectId, created_at: createdAt });
    if (error) {
      this.commit((d) => { d.noteAssignments = d.noteAssignments.filter((na) => na.id !== id); });
      this.report(`addNoteAssignment: ${error.message}`);
      throw new Error(`Could not assign the note: ${error.message}`);
    }
    const note = this.state.notes.find((n) => n.id === noteId);
    const subjectName = this.state.subjects.find((s) => s.id === subjectId)?.name;
    const scope = [this.cohortName(cohortId), this.state.classes.find((c) => c.id === classId)?.name, subjectName]
      .filter(Boolean)
      .join(" › ");
    this.logActivity({
      type: "notes_assigned",
      title: `Notes assigned: "${note?.title ?? "Untitled"}"`,
      description: scope,
      noteId,
      link: "/admin/notes",
    });
    // A hidden note can't be opened, so a "New notes" notice would lead nowhere.
    if (note && /;\s*ht-hidden\b/i.test(note.fileType)) return;
    // Reaches exactly the students the assignment itself grants access to: the
    // broadcast columns carry the same cohort/class/subject triple the note RLS
    // is checked against.
    this.logActivity({
      type: "notes_assigned",
      title: `New notes: "${note?.title ?? "Untitled"}"`,
      description: subjectName,
      noteId,
      cohortId,
      classId,
      subjectId,
      link: "/notes",
      audience: "student",
    });
  }
  deleteNoteAssignment(id: string) {
    if (!this.ownerOnly()) return;
    this.commit((d) => { d.noteAssignments = d.noteAssignments.filter((na) => na.id !== id); });
    this.run(supabase().from("note_assignments").delete().eq("id", id), "deleteNoteAssignment");
  }

  // ---- Recent activity -------------------------------------------------
  /**
   * Append an entry to the activity feed.
   *
   * Deliberately best-effort: a feed write must never break the action that
   * produced it (a failed log should not fail a test submission), so errors are
   * reported and swallowed. RLS still guarantees a student can only log against
   * themselves. The row arrives back through realtime, so we do not commit
   * optimistically here — that would double up the entry for the actor.
   */
  logActivity(input: {
    /**
     * A fixed row id (see stableActivityId) makes the write idempotent: a
     * second insert with the same id is ignored by the primary key instead of
     * adding a copy. Omitted, the database picks a fresh id as before.
     */
    id?: string;
    type: ActivityType;
    title: string;
    description?: string;
    studentId?: string;
    testId?: string;
    noteId?: string;
    submissionId?: string;
    /**
     * Broadcast target, honoured only when studentId is absent. Null (or
     * omitted) means "every cohort/class/subject", matching Test's semantics.
     */
    cohortId?: string | null;
    classId?: string | null;
    subjectId?: string | null;
    link?: string;
    audience?: Activity["audience"];
  }) {
    const row = {
      ...(input.id ? { id: input.id } : {}),
      type: input.type,
      title: input.title,
      description: input.description ?? null,
      student_id: input.studentId ?? null,
      test_id: input.testId ?? null,
      note_id: input.noteId ?? null,
      submission_id: input.submissionId ?? null,
      cohort_id: input.cohortId ?? null,
      class_id: input.classId ?? null,
      subject_id: input.subjectId ?? null,
      link: input.link ?? null,
      audience: input.audience ?? "admin",
    };
    const table = supabase().from("activities");
    this.run(
      // With a fixed id, "insert unless that row is already there": the primary
      // key turns a double click, a retry or a second tab into a no-op.
      input.id ? table.upsert(row, { onConflict: "id", ignoreDuplicates: true }) : table.insert(row),
      "logActivity",
    );
  }

  /** Mark entries read for the current user (server-side; no UPDATE grant). */
  markActivitiesRead(ids: string[], userId: string) {
    if (!ids.length) return;
    this.commit((d) => {
      d.activities.forEach((a) => {
        if (ids.includes(a.id) && !a.readBy.includes(userId)) a.readBy.push(userId);
      });
    });
    this.run(supabase().rpc("mark_activities_read", { p_ids: ids }), "markActivitiesRead");
  }

  /**
   * Clear entries from THIS user's feed. Not a delete: the row is shared with
   * everyone else the notification was addressed to, so the caller's uid is
   * appended to cleared_by and the selectors filter it out for them alone.
   */
  clearActivities(ids: string[], userId: string) {
    if (!ids.length) return;
    this.commit((d) => {
      d.activities.forEach((a) => {
        if (ids.includes(a.id) && !a.clearedBy.includes(userId)) a.clearedBy.push(userId);
      });
    });
    this.run(supabase().rpc("clear_activities", { p_ids: ids }), "clearActivities");
  }

  /**
   * Clear the caller's whole feed. p_ids null lets the RPC sweep every row RLS
   * shows them server-side, so anything beyond the cached 100 goes too.
   */
  clearAllActivities(userId: string) {
    this.commit((d) => {
      d.activities.forEach((a) => {
        if (!a.clearedBy.includes(userId)) a.clearedBy.push(userId);
      });
    });
    this.run(supabase().rpc("clear_activities", { p_ids: null }), "clearAllActivities");
  }

  /**
   * Every notice row "Tidy doubled notices" looks at, read in full (the feed
   * cache holds only the newest 100). Hamza's own read under RLS: admins see
   * every row. Null when the read failed.
   */
  private async noticeRows(): Promise<NoticeRow[] | null> {
    if (DEMO) {
      return this.state.activities
        .filter((a) => (TIDY_TYPES as readonly string[]).includes(a.type))
        .map((a) => ({ id: a.id, type: a.type, title: a.title, testId: a.testId ?? null, cohortId: a.cohortId ?? null, studentId: a.studentId ?? null, audience: a.audience, createdAt: a.createdAt }));
    }
    const sb = supabase();
    const { data, error } = await allRows((a, b) =>
      sb
        .from("activities")
        .select("id,type,title,test_id,cohort_id,student_id,audience,created_at")
        .in("type", [...TIDY_TYPES])
        .order("created_at")
        .order("id")
        .range(a, b),
    );
    if (error || !data) return null;
    return data.map((r) => ({
      id: r.id as string,
      type: r.type as string,
      title: r.title as string,
      testId: (r.test_id as string) ?? null,
      cohortId: (r.cohort_id as string) ?? null,
      studentId: (r.student_id as string) ?? null,
      audience: r.audience as string,
      createdAt: r.created_at as string,
    }));
  }

  /** Look only: the doubled notices and their extra copies. Nothing is removed. */
  async loadDoubledNotices(): Promise<DoubledNotice[] | null> {
    if (this.staff) return null;
    const rows = await this.noticeRows();
    return rows ? findDoubledNotices(rows) : null;
  }

  /**
   * Remove extra copies of doubled notices, owner only. Takes the ids the
   * screen showed, re reads the rows and removes only ids that are still an
   * extra copy now: the oldest copy of each notice always stays, whatever the
   * list says. Read and cleared marks live on the row itself, so they go with a
   * removed copy; nothing else stores an activity id (phone notices are logged
   * by test, not by notice row).
   *
   * Hamza's own delete under the table's existing admin delete rule, the same
   * way the in person tag and reopen rows are removed. `removed` holds the ids
   * the database confirmed; `stopped` means it failed part way.
   */
  async removeDoubledNotices(ids: string[]): Promise<{ removed: string[]; stopped?: boolean } | { error: string }> {
    if (!this.ownerOnly()) return { error: "Only Hamza can do that." };
    if (!Array.isArray(ids)) return { error: "Nothing was removed." };
    if (ids.length > TIDY_MAX) return { error: `At most ${TIDY_MAX} at a time. Nothing was removed.` };
    // Live rows have uuid ids; anything else is dropped before it reaches the database.
    const asked = [...new Set(ids.filter((id) => typeof id === "string" && (DEMO ? /^[\w-]{1,64}$/.test(id) : isUuid(id))))];
    if (!asked.length) return { removed: [] };
    const rows = await this.noticeRows();
    if (!rows) return { error: "Couldn't check the notices. Nothing was removed." };
    const safe = stillExtra(rows, asked);
    if (!safe.length) return { removed: [] };
    const gone: string[] = [];
    let stopped = false;
    if (DEMO) gone.push(...safe);
    else {
      const sb = supabase();
      // A short id list per request keeps each address well under the size limit.
      for (let i = 0; i < safe.length; i += 100) {
        const { data, error } = await sb
          .from("activities")
          .delete()
          .in("id", safe.slice(i, i + 100))
          .in("type", [...TIDY_TYPES])
          .select("id");
        if (error) {
          stopped = true;
          break;
        }
        gone.push(...((data as Row[] | null) ?? []).map((r) => r.id as string));
      }
    }
    this.dropActivities(gone);
    if (stopped && !gone.length) return { error: "Couldn't remove them. Nothing was removed." };
    return stopped ? { removed: gone, stopped } : { removed: gone };
  }

  private dropActivities(ids: string[]) {
    if (!ids.length) return;
    const drop = new Set(ids);
    this.commit((d) => {
      d.activities = d.activities.filter((a) => !drop.has(a.id));
    });
  }

  /**
   * Live-stream new activities into the cache. One channel for the whole app;
   * RLS decides what each session actually receives. Push, not poll.
   */
  subscribeToActivities(): () => void {
    return this.shareChannel("activities-feed", (channel) => {
      channel.on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "activities" },
        (payload) => {
          const row = payload.new as Row;
          // Staff never get what students opened, live or saved.
          if (this.staff && STAFF_NEVER.includes(row.type as ActivityType)) return;
          let added = false;
          this.commit((d) => {
            if (d.activities.some((a) => a.id === row.id)) return; // idempotent
            d.activities.unshift(mapActivity(row));
            // The feed stays at 100, but never at the cost of the rows read in
            // full at load: a running late window (Release would stop holding
            // for it) or the in person and joining tags.
            if (d.activities.length > 100) {
              let n = 0;
              d.activities = d.activities.filter((a) => ALWAYS_KEPT.has(a.type) || ++n <= 100);
            }
            added = true;
          });
          // The notification arrives before the thing it is ABOUT. A hand-in
          // pushes its activity to staff instantly, but the submission row is
          // not in this session's cache, so the card would render blank until
          // the next refresh. Pull the referenced row in; refresh() coalesces,
          // so a burst of submissions costs one round trip.
          if (added && this.referencesUncachedRow(row)) this.softRefresh();
          // A released or reviewed paper already sits in the cache as
          // "pending": re-read just that one so the result shows at once.
          else if (added && (row.type === "result_released" || row.type === "submission_reviewed") && row.submission_id) {
            void this.refreshSubmission(row.submission_id as string);
          }
        },
      );
    });
  }

  /**
   * A published note re-reads just the notes and who can see them, not the
   * whole portal (a class of phones used to reload everything at once).
   */
  private notesTimer: ReturnType<typeof setTimeout> | null = null;
  private refreshNotesSoon() {
    if (this.notesTimer || DEMO) return;
    const spread = this.audience === "student" ? Math.random() * 10_000 : 0;
    this.notesTimer = setTimeout(async () => {
      this.notesTimer = null;
      const sb = supabase();
      const epoch = this.epoch;
      const [nts, na] = await Promise.all([
        sb.from("notes").select("*").order("created_at", { ascending: false }),
        sb.from("note_assignments").select("*"),
      ]);
      if (epoch !== this.epoch) return; // signed out meanwhile
      if (nts.error || na.error) return this.softRefresh();
      this.commit((d) => {
        d.notes = ((nts.data as Row[]) ?? []).map(mapNote);
        d.noteAssignments = ((na.data as Row[]) ?? []).map(mapNoteAssignment);
      });
    }, 1500 + spread);
  }

  /** Re-read one paper (with its answers) and swap it into the cache. */
  async refreshSubmission(id: string): Promise<void> {
    if (DEMO) return;
    const epoch = this.epoch;
    const writesBefore = this.writeCount;
    const started = Date.now();
    const { data, error } = await supabase().from("submissions").select("*, answers(*)").eq("id", id).maybeSingle();
    if (error || !data || epoch !== this.epoch) return;
    // A mark on this paper was saved from here while this read was on its way:
    // the read may be older than it, so it is not swapped in (as hydrate does).
    if (this.writeCount !== writesBefore || [...this.savedAt.keys()].some((k) => k.startsWith(`${id}|`) && this.fresherHere(k, started))) {
      this.softRefresh(8000);
      return;
    }
    const read = mapSubmission(data as Row);
    // Marking still being saved here stays on top of what was read.
    const fresh = this.outbox.size ? { ...read, answers: this.withUnsent(id, read.answers) } : read;
    this.strokesLoaded.add(id);
    // A student learns the right MCQ options only from their released answers.
    const correct = new Map<string, number>();
    if ((data as Row).status === "released") {
      for (const a of ((data as Row).answers as Row[]) ?? []) {
        if (a.type === "mcq" && a.correct_index != null) correct.set(a.question_id as string, a.correct_index as number);
      }
    }
    this.commit((d) => {
      const i = d.submissions.findIndex((x) => x.id === id);
      if (i >= 0) d.submissions[i] = fresh;
      else d.submissions.push(fresh);
      if (!correct.size) return;
      for (const t of d.tests) {
        if (t.id !== fresh.testId) continue;
        for (const q of t.questions) {
          const c = correct.get(q.id);
          if (q.type === "mcq" && c != null) q.correctIndex = c;
        }
      }
    });
  }

  /** True when an incoming activity points at something we have not cached. */
  private referencesUncachedRow(row: Row): boolean {
    const submissionId = row.submission_id as string | null;
    const testId = row.test_id as string | null;
    const noteId = row.note_id as string | null;
    return (
      (!!submissionId && !this.state.submissions.some((s) => s.id === submissionId)) ||
      (!!testId && !this.state.tests.some((t) => t.id === testId)) ||
      (!!noteId && !this.state.notes.some((n) => n.id === noteId))
    );
  }

  /**
   * Live-stream note publishing into the cache.
   *
   * A note only becomes visible to a student when an ASSIGNMENT lands, and that
   * assignment can grant access to a note the client has never fetched — so
   * there is nothing useful to merge from the payload. Re-hydrate instead and
   * let RLS decide what comes back; refresh() coalesces, so a teacher adding
   * three assignments in a row costs one round trip, not three.
   */
  subscribeToNotes(): () => void {
    return this.shareChannel("notes-feed", (channel) => {
      const reload = () => this.refreshNotesSoon();
      channel.on("postgres_changes", { event: "*", schema: "public", table: "notes" }, reload);
      channel.on("postgres_changes", { event: "*", schema: "public", table: "note_assignments" }, reload);
    });
  }
}

function bankToRow(id: string, item: Omit<QuestionBankItem, "id">): Row {
  const v = item as BankInput;
  return {
    id,
    subject: v.subject,
    type: v.type,
    prompt: v.prompt,
    marks: v.marks,
    topic: v.topic,
    attachment_urls: v.attachments ?? [],
    options: v.type === "mcq" ? v.options : null,
    max_length: v.type === "text" ? v.maxLength ?? null : null,
    show_counter: v.type === "text" ? v.showCounter ?? null : null,
    correct_index: v.type === "mcq" ? v.correctIndex : null,
  };
}

/** Short, unguessable string for a report's public link. */
function reportToken(): string {
  // 16 characters from a 56-letter alphabet (about 93 bits). Rejection
  // sampling keeps every letter equally likely.
  const alphabet = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  while (out.length < 16) {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    for (const b of bytes) if (b < 224 && out.length < 16) out += alphabet[b % 56];
  }
  return out;
}

// Module-level singleton (client only).
let storeSingleton: Store | null = null;
export function getStore(): Store {
  if (!storeSingleton) storeSingleton = new Store();
  return storeSingleton;
}

/** Reactive snapshot of the whole database. */
export function useDatabase(): Database {
  const store = getStore();
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}

/** Whether the cache has finished its initial Supabase hydration. */
export function useDataReady(): boolean {
  const store = getStore();
  return useSyncExternalStore(store.subscribe, store.getReady, () => false);
}

/** The action surface (stable singleton). */
export function useStore(): Store {
  return getStore();
}
