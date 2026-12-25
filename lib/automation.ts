import type { SupabaseClient } from "@supabase/supabase-js";
import { LEVEL_LABEL, addDays, at, liveSlotsOn, pkDate, setSchedule, slotsOn } from "@/lib/timetable";
import { adminUser, loadSchedule, saveAdminMeta } from "@/lib/schedule-server";
import { accessToken, googleReady } from "@/lib/google";
import { allRows, levelSubjectsByStudent, type Rows } from "@/lib/push-server";
import { isTestAccount } from "@/lib/display-name";
import { pausedStudentIds } from "@/lib/paused-server";
import { LATE_MINUTES } from "@/lib/subject-attendance";

/**
 * Hands-off jobs run by the 15-minute timer (no AI, no paid services):
 *
 *  - Auto-absent: after a level's last class of the day, anyone in that level
 *    who didn't tap Join and has no mark for the day is marked absent, also
 *    when nobody joined at all (Hamza, 28 Nov 2026: an empty class is
 *    everyone absent). A class that didn't happen is cancelled or marked
 *    "not held" on Classes, which leaves it out and clears its marks.
 *    Nobody added to the portal after that day's first class started is
 *    marked. Hamza can change any mark in Attendance afterwards.
 *  - Auto-late: a Join tapped more than LATE_MINUTES after the class started
 *    turns that day's automatic "present" into "late". A mark Hamza set by
 *    hand is never changed.
 *  - Auto-release (on unless Hamza turns it off): once a multiple-choice-only
 *    test closes, its handed-in papers are released (they mark themselves),
 *    and the usual "result is out" notification follows.
 *  - Health: the timer records that it ran, so Today can warn when it stops,
 *    when Google needs reconnecting, or when a class has no link or recording.
 *
 * Settings live on Hamza's admin account (server-only), like the timetable.
 */
export interface AutomationSettings {
  autoAbsent: boolean;
  autoRelease: boolean;
}
export const DEFAULT_AUTOMATION: AutomationSettings = { autoAbsent: true, autoRelease: true };

interface AutomationMeta extends Partial<AutomationSettings> {
  /** When the 15-minute timer last ran. */
  cronAt?: string;
  /** Why the last try to switch on automatic recording failed (cleared once it works). */
  recordIssue?: string | null;
}

/**
 * Throws when Hamza's account can't be read. A failed read must never pass as
 * "nothing saved": that is the defaults (everything on), so the timer would
 * mark absences or release results Hamza had switched off.
 */
export async function loadAutomation(sb: SupabaseClient): Promise<AutomationSettings & { cronAt?: string; recordIssue?: string | null }> {
  const u = await adminUser(sb);
  const m = ((u?.app_metadata as { automation?: AutomationMeta } | undefined)?.automation ?? {}) as AutomationMeta;
  return { ...DEFAULT_AUTOMATION, ...pick(m), cronAt: m.cronAt, recordIssue: m.recordIssue ?? null };
}

const pick = (m: Partial<AutomationSettings>): Partial<AutomationSettings> => {
  const out: Partial<AutomationSettings> = {};
  if (typeof m.autoAbsent === "boolean") out.autoAbsent = m.autoAbsent;
  if (typeof m.autoRelease === "boolean") out.autoRelease = m.autoRelease;
  return out;
};

/**
 * Refuses (throws) when the current settings can't be read, instead of
 * writing the patch over an empty base: the timer's heartbeat would otherwise
 * wipe Hamza's switches back to the defaults.
 */
export async function saveAutomation(sb: SupabaseClient, callerId: string | null, patch: Partial<AutomationSettings> & { cronAt?: string; recordIssue?: string | null }) {
  const u = await adminUser(sb);
  const current = ((u?.app_metadata as { automation?: AutomationMeta } | undefined)?.automation ?? {}) as AutomationMeta;
  const next: AutomationMeta = {
    ...current,
    ...pick(patch),
    ...(patch.cronAt ? { cronAt: patch.cronAt } : {}),
    ...("recordIssue" in patch ? { recordIssue: patch.recordIssue ?? null } : {}),
  };
  await saveAdminMeta(sb, callerId, { automation: next });
  return next;
}

async function catalogue(sb: SupabaseClient) {
  const [{ data: classes }, { data: subjects }] = await Promise.all([
    sb.from("classes").select("id,name,created_at"),
    sb.from("subjects").select("id,name,created_at"),
  ]);
  return {
    classes: (classes ?? []).map((c) => ({ id: c.id as string, name: c.name as string, createdAt: c.created_at as string })),
    subjects: (subjects ?? []).map((s) => ({ id: s.id as string, name: s.name as string, createdAt: s.created_at as string })),
  };
}

/**
 * Students who sit a class: their own level and subjects, else their
 * cohort's (same rule as the portal), and only while their cohort is on.
 * `subjectIds` empty means any subject of that level.
 */
export async function studentsIn(sb: SupabaseClient, classId: string, subjectIds: string[], opts: { skipInPerson?: boolean; addedBy?: number } = {}): Promise<string[]> {
  return (await classRoll(sb, opts))(classId, subjectIds, opts.addedBy);
}

/** The same, read once for several classes: ask it for each class. */
export async function classRoll(sb: SupabaseClient, opts: { skipInPerson?: boolean } = {}): Promise<(classId: string, subjectIds: string[], addedBy?: number) => string[]> {
  // Paged (one plain read stops at 1,000 rows), and a failed read stops the job
  // instead of quietly working from half a list.
  const reads = await Promise.all([
    allRows((a, b) => sb.from("students").select("id,cohort_id,username,created_at").order("id").range(a, b)),
    allRows((a, b) => sb.from("cohorts").select("id,active").order("id").range(a, b)),
    allRows((a, b) => sb.from("student_classes").select("student_id,class_id").order("student_id").order("class_id").range(a, b)),
    allRows((a, b) => sb.from("student_subjects").select("student_id,subject_id").order("student_id").order("subject_id").range(a, b)),
    allRows((a, b) => sb.from("cohort_classes").select("cohort_id,class_id").order("cohort_id").order("class_id").range(a, b)),
    allRows((a, b) => sb.from("cohort_subjects").select("cohort_id,subject_id").order("cohort_id").order("subject_id").range(a, b)),
  ]);
  must(reads, "students");
  const [{ data: students }, { data: cohorts }, { data: sc }, { data: ss }, { data: cc }, { data: cs }] = reads;
  const group = (rows: Array<Record<string, string>> | null, k: string, v: string) => {
    const m = new Map<string, Set<string>>();
    for (const r of rows ?? []) m.set(r[k], (m.get(r[k]) ?? new Set()).add(r[v]));
    return m;
  };
  const off = new Set((cohorts ?? []).filter((c) => c.active === false).map((c) => c.id as string));
  // For the register: students taught in person have none (lib/in-person.ts).
  const inPerson = new Set<string>();
  if (opts.skipInPerson) {
    const tags = must([await allRows((a, b) => sb.from("activities").select("id,student_id").eq("type", "student_in_person").order("id").range(a, b))], "in person")[0].data;
    for (const t of (tags as Array<{ student_id: string | null }> | null) ?? []) if (t.student_id) inPerson.add(t.student_id);
  }
  const levels = await levelSubjectsByStudent(sb);
  const ownC = group(sc, "student_id", "class_id");
  const ownS = group(ss, "student_id", "subject_id");
  const cohC = group(cc, "cohort_id", "class_id");
  const cohS = group(cs, "cohort_id", "subject_id");
  return (classId, subjectIds, addedBy) => (students ?? [])
    .filter((s) => !(s.cohort_id && off.has(s.cohort_id)) && !inPerson.has(s.id as string))
    // Nor does Hamza's own test account: auto-absent never marks it.
    .filter((s) => !(opts.skipInPerson && isTestAccount({ username: s.username as string })))
    // `addedBy`: only students already on the portal by then (auto-absent never marks a class from before they joined).
    .filter((s) => addedBy === undefined || !(+new Date(s.created_at as string) > addedBy))
    .filter((s) => {
      const classes = ownC.get(s.id)?.size ? ownC.get(s.id)! : (cohC.get(s.cohort_id ?? "") ?? new Set<string>());
      if (!classes.has(classId)) return false;
      const atLevel = levels.get(s.id)?.[classId];
      const subjects = atLevel?.length ? new Set(atLevel) : ownS.get(s.id)?.size ? ownS.get(s.id)! : (cohS.get(s.cohort_id ?? "") ?? new Set<string>());
      return !subjectIds.length || !subjects.size || subjectIds.some((x) => subjects.has(x));
    })
    .map((s) => s.id as string);
}

/** Throws when any paged read failed, so a job never acts on a partial list. */
function must(reads: Rows[], what: string): Rows[] {
  const bad = reads.find((r) => r.error);
  if (bad) throw new Error(`${what}: ${bad.error!.message}`);
  return reads;
}

/** Minutes after the start that still count as on time (shared with the per-subject attendance in lib/subject-attendance.ts). */
export { LATE_MINUTES };

/** How long after a level's last class auto-absent still runs (the timer runs every 15 minutes). */
const ABSENT_WINDOW_MS = 3 * 3_600_000;

/**
 * The Pakistan dates whose classes the jobs below look at: today, plus
 * yesterday for the first three hours after midnight. A class ending at
 * 11:40 pm is due for auto-absent at 11:50 pm, but the next runs fall on the
 * new date, which has its own (different) classes.
 */
const recentDates = (now: number) => [...new Set([pkDate(now - ABSENT_WINDOW_MS), pkDate(now)])];

/** Today's late joiners: their automatic "present" becomes "late" (see top). */
async function autoLate(sb: SupabaseClient, now: number) {
  const db = await catalogue(sb);
  let total = 0;
  for (const date of recentDates(now)) total += await autoLateOn(sb, db, date, now);
  return total;
}

async function autoLateOn(sb: SupabaseClient, db: Awaited<ReturnType<typeof catalogue>>, date: string, now: number) {
  const slots = liveSlotsOn(db, date).filter((s) => s.startMs <= now);
  if (!slots.length) return 0;
  const [{ data: joins }, { data: marks }] = await Promise.all([
    allRows((a, b) =>
      sb.from("class_joins").select("student_id,class_id,subject_id,joined_at").eq("on_date", date).order("student_id").order("class_id").order("subject_id").range(a, b),
    ),
    allRows((a, b) => sb.from("attendance_days").select("id,student_id,class_id,status,created_at").eq("on_date", date).eq("status", "present").order("id").range(a, b)),
  ]);
  const late: string[] = [];
  for (const m of marks ?? []) {
    // The automatic mark is written in the same moment as the student's first Join;
    // a mark made by hand has no Join at that moment, so it's never touched.
    const made = +new Date(m.created_at as string);
    const j = (joins ?? []).find(
      (x) => x.student_id === m.student_id && x.class_id === m.class_id && Math.abs(+new Date(x.joined_at as string) - made) < 60_000,
    );
    if (!j) continue;
    const slot = slots.find((s) => s.classId === j.class_id && s.subjectId === j.subject_id);
    if (slot && +new Date(j.joined_at as string) > slot.startMs + LATE_MINUTES * 60_000) late.push(m.id as string);
  }
  if (!late.length) return 0;
  const { error } = await sb.from("attendance_days").update({ status: "late" }).in("id", late).eq("status", "present");
  if (error) {
    console.error("[automation] late", error.message);
    return 0;
  }
  return late.length;
}

/** After each level's last class: mark the no-shows absent (see top). */
async function autoAbsent(sb: SupabaseClient, now: number) {
  const db = await catalogue(sb);
  let marked = 0;
  for (const date of recentDates(now)) marked += await autoAbsentOn(sb, db, date, now);
  return marked;
}

async function autoAbsentOn(sb: SupabaseClient, db: Awaited<ReturnType<typeof catalogue>>, date: string, now: number) {
  const byLevel = new Map<string, ReturnType<typeof liveSlotsOn>>();
  for (const s of liveSlotsOn(db, date)) byLevel.set(s.classId, [...(byLevel.get(s.classId) ?? []), s]);
  let marked = 0;
  for (const [classId, block] of byLevel) {
    const lastEnd = Math.max(...block.map((s) => s.endMs));
    // From 10 minutes after the last class, for three hours. Everything below
    // uses the class's own date, even when the run is after midnight.
    if (now < lastEnd + 10 * 60_000 || now > lastEnd + ABSENT_WINDOW_MS) continue;
    const { data: joins, error: joinsError } = await allRows((a, b) =>
      sb.from("class_joins").select("student_id,subject_id").eq("on_date", date).eq("class_id", classId).order("student_id").order("subject_id").range(a, b),
    );
    // A failed read is not "nobody joined": skip this level for this run (the next run tries again).
    if (joinsError) {
      console.error("[automation] absent joins", joinsError.message);
      continue;
    }
    // Nobody joined at all: everyone in the level is marked absent.
    const joined = new Set((joins ?? []).map((j) => j.student_id as string));
    // A failed read skips this level for this run (the next run tries again).
    const { data: marks, error: marksError } = await allRows((a, b) => sb.from("attendance_days").select("id,student_id").eq("on_date", date).order("id").range(a, b));
    if (marksError) {
      console.error("[automation] absent marks", marksError.message);
      continue;
    }
    const hasMark = new Set((marks ?? []).map((m) => m.student_id as string));
    // Only students added before the level's first class that day started: anyone added
    // later (or on a later day) could not have joined, so they are never marked absent.
    const firstStart = Math.min(...block.map((s) => s.startMs));
    // Paused students are never marked. A failed read of the paused list skips
    // this level for this run (the next run tries again) rather than marking them.
    let paused: Set<string>;
    try {
      paused = await pausedStudentIds(sb);
    } catch (e) {
      console.error("[automation] paused list", e);
      continue;
    }
    const who = (await studentsIn(sb, classId, block.map((s) => s.subjectId), { skipInPerson: true, addedBy: firstStart })).filter((id) => !joined.has(id) && !hasMark.has(id) && !paused.has(id));
    if (!who.length) continue;
    const { error } = await sb
      .from("attendance_days")
      .upsert(who.map((id) => ({ student_id: id, class_id: classId, on_date: date, status: "absent" })), { onConflict: "student_id,class_id,on_date", ignoreDuplicates: true });
    if (error) console.error("[automation] absent", error.message);
    else marked += who.length;
  }
  return marked;
}

/** Release multiple-choice-only tests that closed in the last day, or whose last extension just ended (see top). */
async function autoRelease(sb: SupabaseClient, now: number) {
  // Two weeks back, so a test held for one student's extension is still released
  // once that extension ends (older tests only when they were reopened, below).
  const { data: tests } = await sb
    .from("tests")
    .select("id,title,subject,closes_at,questions(type)")
    .neq("status", "draft")
    .lte("closes_at", new Date(now).toISOString())
    .gte("closes_at", new Date(now - 14 * 864e5).toISOString());
  const mcqOnly = (tests ?? []).filter((t) => {
    const qs = (t.questions as Array<{ type: string }> | null) ?? [];
    return qs.length > 0 && qs.every((q) => q.type === "mcq");
  });
  // A test reopened for one student stays unreleased until their window ends,
  // so nobody can pass them the answers.
  const { data: ext, error: extError } = await sb
    .from("activities")
    .select("test_id,link")
    .eq("type", "test_reopened")
    .gte("created_at", new Date(now - 16 * 864e5).toISOString());
  // Extensions unknown: release nothing this run (a reopened test must never go early). The next run tries again.
  if (extError) {
    console.error("[automation] release: reopened tests unreadable", extError.message);
    return 0;
  }
  // Tests reopened for someone in the last two weeks: these may be released after the usual day.
  const wasReopened = new Set(((ext as Array<{ test_id: string }> | null) ?? []).map((e) => e.test_id));
  const reopened = new Set(
    ((ext as Array<{ test_id: string; link: string | null }> | null) ?? [])
      .filter((e) => +new Date(decodeURIComponent(e.link?.split("#until=")[1] ?? "")) > now)
      .map((e) => e.test_id),
  );
  let released = 0;
  for (const t of mcqOnly) {
    if (reopened.has(t.id as string)) continue;
    // Closed more than a day ago: only the ones that waited for an extension (the rest were released, or held, by Hamza).
    if (+new Date(t.closes_at as string) < now - 864e5 && !wasReopened.has(t.id as string)) continue;
    const releasedAt = new Date().toISOString();
    const { data: rows, error } = await sb
      .from("submissions")
      .update({ status: "released", released_at: releasedAt })
      .eq("test_id", t.id)
      .eq("status", "submitted")
      .eq("late", false) // handed in after closing: Hamza looks at those first
      .select("id,student_id");
    if (error || !rows?.length) continue;
    released += rows.length;
    // The same "result released" entry Hamza's Release button writes.
    await sb.from("activities").insert(
      rows.map((r) => ({
        type: "result_released",
        title: `Your result for "${t.title}" is ready`,
        description: t.subject,
        student_id: r.student_id,
        test_id: t.id,
        submission_id: r.id,
        link: `/results/${t.id}`,
        audience: "student",
      })),
    );
  }
  return released;
}

/** Everything above, once per timer run. Each part fails on its own. */
export async function runAutomations(sb: SupabaseClient, now = Date.now()) {
  // Settings unknown (the account couldn't be read): do nothing this run rather
  // than guess "on". The heartbeat is skipped too, so Today warns if it lasts.
  const settings = await loadAutomation(sb);
  setSchedule(await loadSchedule(sb));
  const [absent, late, released] = await Promise.all([
    settings.autoAbsent ? autoAbsent(sb, now).catch((e) => (console.error("[automation] absent", e), 0)) : 0,
    settings.autoAbsent ? autoLate(sb, now).catch((e) => (console.error("[automation] late", e), 0)) : 0,
    settings.autoRelease ? autoRelease(sb, now).catch((e) => (console.error("[automation] release", e), 0)) : 0,
  ]);
  await saveAutomation(sb, null, { cronAt: new Date(now).toISOString() }).catch((e) => console.error("[automation] heartbeat", e));
  return { absent, late, released };
}

export interface HealthIssue {
  /** "google" needs Reconnect; "links" can be fixed with "Make today's links now". */
  kind: "google" | "timer" | "links" | "recording";
  text: string;
}

/** What Today should warn about. Empty when all is well. */
export async function healthCheck(sb: SupabaseClient, now = Date.now()): Promise<HealthIssue[]> {
  const issues: HealthIssue[] = [];
  const settings = await loadAutomation(sb).catch(() => null);
  if (!settings) return issues;
  setSchedule(await loadSchedule(sb));
  const db = await catalogue(sb);
  const today = pkDate(now);

  if (!settings.cronAt || now - +new Date(settings.cronAt) > 40 * 60_000) {
    issues.push({
      kind: "timer",
      text: settings.cronAt
        ? `The 15-minute timer last ran ${new Date(settings.cronAt).toLocaleString("en-GB", { timeZone: "Asia/Karachi", weekday: "short", hour: "numeric", minute: "2-digit", hour12: true })}. Reminders, links and recordings are paused until it runs. Ask the developer to check it.`
        : "The 15-minute timer hasn't run yet since this update. If this stays here after an hour, ask the developer to check it.",
    });
  }

  if (!googleReady()) return issues;
  const { data: acct } = await sb.from("google_account").select("email").eq("id", 1).maybeSingle();
  if (!acct) return issues; // not connected: Classes already shows "Connect Google"
  let busy = false;
  const token = await accessToken(sb).catch(() => {
    busy = true; // Google didn't answer this time; the connection is fine
    return null;
  });
  if (busy) return issues;
  if (!token) {
    issues.push({ kind: "google", text: "Google has disconnected (a password change or removed access). Reconnect it, or today's classes get no Meet links." });
    return issues;
  }

  // Automatic recording couldn't be switched on (see class-automation step 4).
  if (settings.recordIssue) {
    const r = settings.recordIssue;
    issues.push({
      kind: "google",
      text: /SERVICE_DISABLED|has not been used|is disabled/i.test(r)
        ? "Classes can't record by themselves yet: the Google Meet API is switched off in Google Cloud. Ask the developer to turn on \"Google Meet REST API\" (one switch). Until then, press Record in Meet."
        : /403|PERMISSION|insufficient|scope/i.test(r)
          ? "Reconnect Google once so each class records by itself. Until then, press Record in Meet."
          : r.includes(" | ")
            ? `${r.split(" | ")[0]} couldn't be set to record by itself today. Press Record in Meet for that class, and Reconnect Google if this stays.`
            : "Classes couldn't be set to record by themselves today. Press Record in Meet, and Reconnect Google if this stays.",
    });
  }

  // Links: due from 1 pm (or 2 h before the first class).
  const todays = liveSlotsOn(db, today);
  const { data: rows } = await sb.from("class_links").select("on_date,class_id,subject_id,meet_url,recording_url,event_id").gte("on_date", addDays(today, -1)).lte("on_date", today);
  const row = (d: string, c: string, s: string) => (rows ?? []).find((r) => r.on_date === d && r.class_id === c && r.subject_id === s);
  const firstStart = todays.length ? Math.min(...todays.map((s) => s.startMs)) : Infinity;
  const due = Math.min(at(today, "13:20"), firstStart - 100 * 60_000);
  if (now >= due) {
    const missing = todays.filter((s) => s.endMs > now && !row(today, s.classId, s.subjectId)?.meet_url);
    if (missing.length)
      issues.push({ kind: "links", text: `${missing.length === 1 ? "1 class today has" : `${missing.length} classes today have`} no Meet link yet.` });
  }

  // Recordings: 2.5 hours after a class ended with an automatic link, still none in Drive.
  const ended = [...slotsOn(db, addDays(today, -1)), ...todays].filter((s) => !s.cancelled && now > s.endMs + 150 * 60_000 && now < s.endMs + 26 * 3_600_000);
  const noRec = ended.filter((s) => {
    const r = row(s.date, s.classId, s.subjectId);
    return r?.event_id && !r.recording_url;
  });
  if (noRec.length)
    issues.push({
      kind: "recording",
      text: `No recording found for ${noRec.length === 1 ? `${LEVEL_LABEL[noRec[0].level]} ${noRec[0].subject}` : `${noRec.length} recent classes`}. Recording only happens if Record is pressed in Meet.`,
    });
  return issues;
}
