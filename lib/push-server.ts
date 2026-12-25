import { checkFor, needsCatchUp } from "@/lib/recording-check";
import type { Profile } from "@/lib/profile";
import webpush from "web-push";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { addDays, liveSlotsOn, pkDate, setSchedule, slotKey } from "@/lib/timetable";
import { missedCloses, missedDates, missedOf } from "@/lib/missed-class";
import { heldForMissed } from "@/lib/missed-class-server";
import { loadSchedule, loadScheduleForSave } from "@/lib/schedule-server";
import { assignmentCopy, awayCopy, classCopy, missedClassCopy, newHomeworkCopy, recordingCopy, resultCopy, studyCopy, testClosesCopy, testOpensCopy } from "@/lib/notify-copy";
import { alertDue, sittingMinutes, startTimes, type Sitting } from "@/lib/last-start";
import { cleanLevels, type LevelSubjects } from "@/lib/levels";
import { isTestAccount } from "@/lib/display-name";
import { readAccess } from "@/lib/recordings-server";
import { GROUP_DEFAULT, liveOn } from "@/lib/recording-access";

/**
 * Phone notifications, server side. The rules that keep them quiet:
 *
 *  1. Only these: results out, test opens in 30 min, an hour before the last moment to start an
 *     open test and still get its full time (lib/last-start.ts), new homework set (once),
 *     homework due within 24 h (not handed in), a class they missed (the next afternoon, and
 *     once more before its recording closes for them), and their first class of the day starting
 *     (one a day, sent in the 15 minutes before it starts).
 *  2. Never the same thing twice (notify_log is the memory).
 *  3. At most 2 a day per student (Pakistan day); class reminders don't count, and a test about
 *     to be missed goes even after 2 (once per test).
 *  4. Nothing between 10 pm and 8 am Pakistan time. Results released at night
 *     go out in the morning; reminders whose moment passed overnight are dropped.
 *  5. Each kind can be switched off by the student (notify_prefs; the class
 *     reminder's switch lives on their profile, so no database change).
 *  6. Several results at once arrive as one notification.
 *  7. Past students (switched-off cohorts) never get anything.
 */

const DAILY_CAP = 2;
/** Calm rules: at most one per run, and two hours between anything that isn't time critical. */
const GAP_MS = 2 * 3_600_000;
const URGENT: Kind[] = ["classes", "tests", "news"];
const TZ = "Asia/Karachi";

export function pushReady(): boolean {
  return !!(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY &&
    process.env.VAPID_PRIVATE_KEY &&
    process.env.SUPABASE_SERVICE_ROLE_KEY &&
    process.env.NEXT_PUBLIC_SUPABASE_URL
  );
}

export function serviceClient(): SupabaseClient {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

const pkHour = (d = new Date()) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "numeric", hour12: false }).format(d));
export const isQuietHours = (d = new Date()) => {
  const h = pkHour(d);
  return h >= 22 || h < 8;
};
const pkTime = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true });
/** "6:40 PM", as the portal writes times. */
const clock = (ms: number) => pkTime(new Date(ms).toISOString()).toUpperCase();
const pkDayStart = (d = new Date()) => {
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d); // yyyy-mm-dd
  return new Date(`${ymd}T00:00:00+05:00`).toISOString();
};

type Kind = "results" | "tests" | "assignments" | "classes" | "study" | "recordings" | "news" | "nudge";
/** Sent on purpose (a class change, a notice Hamza chose to send): never held back by the daily cap. */
const UNCAPPED: Kind[] = ["classes", "news"];
interface Item {
  studentId: string;
  kind: Kind;
  /** Dedupe keys this notification covers (one per result when grouped). */
  refs: string[];
  title: string;
  body: string;
  url: string;
  tag: string;
  priority: number;
  /** Goes even when the day's two are used: a test about to be missed. */
  must?: boolean;
}

interface Sub {
  id: string;
  student_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
export type Rows = { data: Row[] | null; error: { message: string } | null };
const PAGE = 1000;

/** Every row of a query, a page at a time (one read stops at 1,000). A failed page fails the whole read. */
export async function allRows(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<Rows> {
  const rows: Row[] = [];
  for (let from = 0; from < 200 * PAGE; from += PAGE) {
    const r = await page(from, from + PAGE - 1);
    // Asking past the last row can come back as "range not satisfiable": that just means the end.
    if (r.error && from > 0 && /range/i.test(r.error.message)) break;
    if (r.error) return { data: null, error: r.error };
    const got = (r.data as Row[] | null) ?? [];
    rows.push(...got);
    if (got.length < PAGE) break;
  }
  return { data: rows, error: null };
}

/** The same read for a long list of students, 150 ids at a time, joined back together. */
export async function byIds(ids: string[], read: (part: string[]) => Promise<Rows>): Promise<Rows> {
  const rows: Row[] = [];
  for (let i = 0; i < ids.length; i += 150) {
    const r = await read(ids.slice(i, i + 150));
    if (r.error) return r;
    rows.push(...(r.data ?? []));
  }
  return { data: rows, error: null };
}

/** Apply rules 2, 3 and 5, then send. Returns how many went out. */
async function deliver(sb: SupabaseClient, all: Item[]): Promise<number> {
  if (!all.length) return 0;
  // Paused students get nothing on their phones. If the accounts can't be
  // read this once, the notices still go out rather than everyone missing them,
  // except the reminders that chase (come back, recordings, study, homework due):
  // those fail closed and wait for the next run (a paused student must never get one).
  let items = all;
  try {
    const { pausedStudentIds } = await import("@/lib/paused-server");
    const paused = await pausedStudentIds(sb);
    if (paused.size) items = all.filter((i) => !paused.has(i.studentId));
  } catch (e) {
    console.error("[push] paused list", e);
    items = all.filter((i) => !chases(i));
  }
  if (!items.length) return 0;
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || "mailto:hamzasadakat7@gmail.com",
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!,
  );
  const ids = [...new Set(items.map((i) => i.studentId))];
  const today = pkDayStart();
  // Only today's log is read (for the daily cap): the whole log would pass the
  // 1,000-row read limit within weeks, and repeats are stopped by the insert below.
  // Every read is paged (a table read stops at 1,000 rows) and asks about a
  // slice of students at a time (hundreds of ids would make the address too long).
  const [{ data: subs }, { data: prefs }, { data: log }] = await Promise.all([
    byIds(ids, (part) => allRows((a, b) => sb.from("push_subscriptions").select("*").in("student_id", part).order("id").range(a, b))),
    byIds(ids, (part) => allRows((a, b) => sb.from("notify_prefs").select("*").in("student_id", part).order("student_id").range(a, b))),
    byIds(ids, (part) =>
      allRows((a, b) =>
        sb.from("notify_log").select("student_id,kind,ref,sent_at").in("student_id", part).gte("sent_at", today).order("student_id").order("kind").order("ref").range(a, b),
      ),
    ),
  ]);
  const subsBy = new Map<string, Sub[]>();
  // Devices are written from the student's browser, so only real push services
  // (https, a named host) and at most 10 a student: a made-up address can't make
  // the server call it, and a flood of fake devices can't stall the run.
  const realDevice = (s: Sub) => {
    // The phone app's devices: an Expo push token, sent only to Expo's own address below.
    if (isExpo(s)) return /^expo:\S{10,200}$/.test(s.endpoint);
    try {
      const { protocol, hostname: h } = new URL(s.endpoint);
      return protocol === "https:" && !h.startsWith("[") && h !== "localhost" && /[a-z]/i.test(h.split(".").pop() ?? "");
    } catch {
      return false;
    }
  };
  for (const s of ((subs ?? []) as Sub[]).filter(realDevice)) {
    const list = subsBy.get(s.student_id) ?? [];
    if (list.length < 10) subsBy.set(s.student_id, [...list, s]);
  }
  const prefBy = new Map((prefs ?? []).map((p) => [p.student_id as string, p as Record<Kind, boolean>]));
  const sent = new Set((log ?? []).map((l) => `${l.student_id}|${l.kind}|${l.ref}`));
  // Count sends, not refs: one grouped notification can log several refs at once.
  const sends = new Map<string, Set<string>>();
  const lastSent = new Map<string, number>();
  for (const l of log ?? []) {
    const id = l.student_id as string;
    // Class reminders don't use up the day's allowance: every class matters.
    if (UNCAPPED.includes(l.kind as Kind)) continue;
    sends.set(id, (sends.get(id) ?? new Set()).add(String(l.sent_at).slice(0, 16)));
    lastSent.set(id, Math.max(lastSent.get(id) ?? 0, Date.parse(l.sent_at as string)));
  }
  const todayCount = new Map([...sends].map(([id, set]) => [id, set.size]));
  const thisRun = new Set<string>();
  const nowMs = Date.now();

  let count = 0;
  // Sends are queued and go out together at the end, 10 at a time, so 50
  // students at class start take a couple of seconds, not one after another.
  const queue: Array<() => Promise<void>> = [];
  // App devices go to Expo in batches of up to 100 (one request each) after the loop.
  const expoQueue: ExpoJob[] = [];
  for (const it of items.sort((a, b) => a.priority - b.priority)) {
    const devices = subsBy.get(it.studentId);
    if (!devices?.length) continue;
    if (prefBy.get(it.studentId)?.[it.kind] === false) continue;
    const fresh = it.refs.filter((r) => !sent.has(`${it.studentId}|${it.kind}|${r}`));
    if (!fresh.length) continue;
    if (!it.must && !UNCAPPED.includes(it.kind) && (todayCount.get(it.studentId) ?? 0) >= DAILY_CAP) continue;
    if (thisRun.has(it.studentId)) continue;
    if (!URGENT.includes(it.kind) && nowMs - (lastSent.get(it.studentId) ?? 0) < GAP_MS) continue;

    // Remember first, so a retry can never double-send. Only rows this insert
    // actually added come back: if every one was already logged, it was sent before.
    const { data: added, error } = await sb
      .from("notify_log")
      .upsert(fresh.map((ref) => ({ student_id: it.studentId, kind: it.kind, ref })), { onConflict: "student_id,kind,ref", ignoreDuplicates: true })
      .select("ref");
    fresh.forEach((r) => sent.add(`${it.studentId}|${it.kind}|${r}`));
    if (error || !added?.length) continue;
    if (!UNCAPPED.includes(it.kind)) todayCount.set(it.studentId, (todayCount.get(it.studentId) ?? 0) + 1);
    thisRun.add(it.studentId);
    lastSent.set(it.studentId, nowMs);

    // A push holds about 4,000 bytes in all; a very long test or homework name
    // would be refused by the phone's push service on every try. Phones show less than this anyway.
    const clip = (t: string, max: number) => (t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t);
    it.title = clip(it.title, 120);
    it.body = clip(it.body, 300);
    const payload = JSON.stringify({ title: it.title, body: it.body, url: it.url, tag: it.tag });
    // The push service was busy: un-remember it so the next run tries again
    // (only with one device, so a phone that did get it isn't sent it twice).
    const retryLater = async () => {
      if (devices.length === 1)
        await sb.from("notify_log").delete().eq("student_id", it.studentId).eq("kind", it.kind).in("ref", added.map((a) => a.ref as string));
    };
    for (const d of devices) {
      if (isExpo(d)) {
        expoQueue.push({
          message: { to: d.endpoint.slice(EXPO_PREFIX.length), title: it.title, body: it.body, data: { url: it.url }, sound: "default", channelId: "default", priority: "high" },
          forget: async () => {
            await sb.from("push_subscriptions").delete().eq("id", d.id);
          },
          retryLater,
        });
        continue;
      }
      queue.push(async () => {
        try {
          await webpush.sendNotification({ endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } }, payload, { TTL: 60 * 60 * 6, timeout: 10_000 });
        } catch (e) {
          // The phone unsubscribed or the browser data was cleared: forget the device.
          const code = (e as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) await sb.from("push_subscriptions").delete().eq("id", d.id);
          else await retryLater();
        }
      });
    }
    count++;
  }
  for (let i = 0; i < queue.length; i += 10) await Promise.allSettled(queue.slice(i, i + 10).map((job) => job()));
  for (let i = 0; i < expoQueue.length; i += 100) await sendExpo(expoQueue.slice(i, i + 100));
  return count;
}

/** App devices are saved as "expo:" plus the phone's Expo push token. */
const EXPO_PREFIX = "expo:";
const isExpo = (d: Sub) => d.endpoint.startsWith(EXPO_PREFIX);

interface ExpoJob {
  message: { to: string; title: string; body: string; data: { url: string }; sound: "default"; channelId: string; priority: "high" };
  /** The app was removed or its token expired: forget the device. */
  forget: () => Promise<void>;
  /** Expo was busy: let the next run try again. */
  retryLater: () => Promise<void>;
}

/** One request to Expo's push service for up to 100 app devices; each ticket comes back in the same order. */
async function sendExpo(jobs: ExpoJob[]): Promise<void> {
  if (!jobs.length) return;
  const headers: Record<string, string> = { "Content-Type": "application/json", Accept: "application/json" };
  if (process.env.EXPO_ACCESS_TOKEN) headers.Authorization = `Bearer ${process.env.EXPO_ACCESS_TOKEN}`;
  let tickets: Array<{ status?: string; details?: { error?: string } }> = [];
  try {
    const res = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers,
      body: JSON.stringify(jobs.map((j) => j.message)),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`expo ${res.status}`);
    const json = (await res.json()) as { data?: typeof tickets };
    tickets = Array.isArray(json.data) ? json.data : [];
  } catch {
    await Promise.allSettled(jobs.map((j) => j.retryLater()));
    return;
  }
  await Promise.allSettled(
    jobs.map((j, i) => {
      const t = tickets[i];
      if (t?.status === "ok") return Promise.resolve();
      if (t?.details?.error === "DeviceNotRegistered") return j.forget();
      return j.retryLater();
    }),
  );
}

/**
 * Hamza cancelled, moved or added a class: tell just the students in it.
 * Quiet hours and the daily cap still apply (the portal shows the change too).
 */
export async function notifyClassChange(sb: SupabaseClient, studentIds: string[], ref: string, title: string, body: string): Promise<number> {
  if (!pushReady() || isQuietHours() || !studentIds.length) return 0;
  return deliver(
    sb,
    studentIds.map((studentId) => ({ studentId, kind: "classes" as const, refs: [ref], title, body, url: "/classes", tag: `change-${ref}`, priority: -2 })),
  );
}

/**
 * Hamza ticked "Also send to phones" on a notice: one short notification to
 * the students it is for (its cohort, or everyone). Quiet hours still apply.
 */
export async function notifyAnnouncement(id: string, cohortId: string | null, text: string): Promise<{ sent: number; held?: boolean }> {
  if (!pushReady()) return { sent: 0 };
  const sb = serviceClient();
  // At night it waits for the morning run (8 am), the way homework does.
  // If the database can't hold it (push_at not added yet), it goes nowhere, as before.
  if (isQuietHours()) {
    const { error } = await sb.from("announcements").update({ push_at: new Date(nextMorning()).toISOString() }).eq("id", id);
    if (error) console.error("[push] hold announcement", error.message);
    return { sent: 0, held: !error };
  }
  const who = await reachableStudents(sb);
  return { sent: await deliver(sb, announcementItems(who, id, cohortId, text)) };
}

/**
 * A message Hamza sent to chosen students (or online only, or in person only):
 * one short notification to just those phones. At night it doesn't buzz
 * (they still see it in the portal's notifications).
 */
export async function notifyChosen(ref: string, studentIds: string[], text: string): Promise<{ sent: number; quiet?: boolean }> {
  if (!pushReady() || !studentIds.length) return { sent: 0 };
  if (isQuietHours()) return { sent: 0, quiet: true };
  const sb = serviceClient();
  const want = new Set(studentIds);
  const who = (await reachableStudents(sb)).filter((s) => want.has(s.id));
  const body = text.length > 140 ? `${text.slice(0, 137).trimEnd()}…` : text;
  return {
    sent: await deliver(
      sb,
      who.map((s) => ({ studentId: s.id, kind: "news" as const, refs: [`msg:${ref}`], title: "A note from Hamza", body, url: "/notifications", tag: `msg-${ref}`, priority: -2 })),
    ),
  };
}

function announcementItems(who: Reach[], id: string, cohortId: string | null, text: string): Item[] {
  const body = text.length > 140 ? `${text.slice(0, 137).trimEnd()}…` : text;
  return who
    .filter((s) => !cohortId || s.cohortId === cohortId)
    .map((s) => ({ studentId: s.id, kind: "news" as const, refs: [`ann:${id}`], title: "A note from Hamza", body, url: "/dashboard", tag: `ann-${id}`, priority: -2 }));
}

/** 8 am Pakistan time at the end of the current quiet hours. */
function nextMorning(now = Date.now()): number {
  const PK = 5 * 3_600_000; // Pakistan has no daylight saving
  const pk = new Date(now + PK);
  const day = pk.getUTCHours() >= 22 ? pk.getUTCDate() + 1 : pk.getUTCDate();
  return Date.UTC(pk.getUTCFullYear(), pk.getUTCMonth(), day, 8) - PK;
}

/** Notices posted at night for phones, now due. Never throws: a missing column just means none. */
async function heldAnnouncements(sb: SupabaseClient): Promise<Array<{ id: string; cohort_id: string | null; body: string }>> {
  try {
    const { data, error } = await sb
      .from("announcements")
      .select("id,cohort_id,body")
      .not("push_at", "is", null)
      .lte("push_at", new Date().toISOString())
      .gt("push_at", new Date(Date.now() - 864e5).toISOString());
    if (error) return [];
    return (data ?? []) as Array<{ id: string; cohort_id: string | null; body: string }>;
  } catch {
    return [];
  }
}

/**
 * Owner only (Settings > Phone notifications): one test notification to the phones
 * signed in to Hamza's own account or the test account. Never sent to a student.
 * Every press is new, so it is never held back as a repeat; quiet hours don't apply.
 */
export async function notifyTest(adminId: string): Promise<{ sent: number; devices: number }> {
  if (!pushReady()) return { sent: 0, devices: 0 };
  const sb = serviceClient();
  const { data: students } = await allRows((a, b) => sb.from("students").select("id,username,user_id").order("id").range(a, b));
  const ids = (students ?? []).filter((s) => s.user_id === adminId || isTestAccount(s)).map((s) => s.id as string);
  if (!ids.length) return { sent: 0, devices: 0 };
  const { data: subs } = await sb.from("push_subscriptions").select("id").in("student_id", ids);
  const devices = subs?.length ?? 0;
  if (!devices) return { sent: 0, devices: 0 };
  const ref = `test:${Date.now()}`;
  const sent = await deliver(
    sb,
    ids.map((studentId) => ({ studentId, kind: "news" as const, refs: [ref], title: "Test notification", body: "If you can read this, notifications reach this phone.", url: "/dashboard", tag: ref, priority: -2 })),
  );
  return { sent, devices };
}

/** Each student's subjects per level (for students taking two levels), by student id. See lib/levels.ts. */
export async function levelSubjectsByStudent(sb: SupabaseClient): Promise<Map<string, LevelSubjects>> {
  const out = new Map<string, LevelSubjects>();
  // Paged: past 1,000 students the rest would lose their per-level subjects.
  const { data: rows } = await allRows((a, b) => sb.from("students").select("id,user_id").order("id").range(a, b));
  const byUser = new Map((rows ?? []).filter((r) => r.user_id).map((r) => [r.user_id as string, r.id as string]));
  for (let page = 1; page <= 10; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) break;
    for (const u of data.users) {
      const id = byUser.get(u.id);
      const levels = cleanLevels((u.app_metadata as { levels?: unknown } | undefined)?.levels);
      if (id && Object.keys(levels).length) out.set(id, levels);
    }
    if (data.users.length < 1000) break;
  }
  return out;
}

/** Students we may notify: have a device, and their cohort is switched on. */
async function reachableStudents(sb: SupabaseClient) {
  // Paged: a plain read stops at 1,000 rows, and past a few hundred students
  // the ones beyond it would silently get nothing.
  const [{ data: subs }, { data: students }, { data: cohorts }, { data: sc }, { data: ss }, { data: tags }] = await Promise.all([
    allRows((a, b) => sb.from("push_subscriptions").select("id,student_id").order("id").range(a, b)),
    allRows((a, b) => sb.from("students").select("id,cohort_id,username,created_at,user_id").order("id").range(a, b)),
    sb.from("cohorts").select("id,active"),
    allRows((a, b) => sb.from("student_classes").select("student_id,class_id").order("student_id").order("class_id").range(a, b)),
    allRows((a, b) => sb.from("student_subjects").select("student_id,subject_id").order("student_id").order("subject_id").range(a, b)),
    // In-person students (lib/in-person.ts): no recording or come-back nudges.
    allRows((a, b) => sb.from("activities").select("id,student_id").eq("type", "student_in_person").order("id").range(a, b)),
  ]);
  const inPerson = new Set((tags ?? []).map((t) => t.student_id as string).filter(Boolean));
  const levels = await levelSubjectsByStudent(sb);
  const withDevice = new Set((subs ?? []).map((s) => s.student_id as string));
  const off = new Set((cohorts ?? []).filter((c) => c.active === false).map((c) => c.id as string));
  const classes = new Map<string, Set<string>>();
  for (const r of sc ?? []) classes.set(r.student_id, (classes.get(r.student_id) ?? new Set()).add(r.class_id));
  const subjects = new Map<string, Set<string>>();
  for (const r of ss ?? []) subjects.set(r.student_id, (subjects.get(r.student_id) ?? new Set()).add(r.subject_id));
  return (students ?? [])
    .filter((s) => withDevice.has(s.id) && !(s.cohort_id && off.has(s.cohort_id)))
    .map((s) => ({
      id: s.id as string,
      cohortId: (s.cohort_id as string) ?? null,
      inPerson: inPerson.has(s.id as string),
      test: isTestAccount({ username: (s.username as string) ?? "" }),
      createdAt: (s.created_at as string) ?? null,
      userId: (s.user_id as string) ?? null,
      classes: classes.get(s.id) ?? new Set<string>(),
      subjects: subjects.get(s.id) ?? new Set<string>(),
      levels: levels.get(s.id) ?? ({} as LevelSubjects),
    }));
}

type Reach = Awaited<ReturnType<typeof reachableStudents>>[number];
const covers = (w: { cohort_id: string | null; class_id: string | null; subject_id: string | null }, s: Reach, cohortRequired = false) =>
  (cohortRequired ? w.cohort_id === s.cohortId : w.cohort_id === null || w.cohort_id === s.cohortId) &&
  (!w.class_id || s.classes.has(w.class_id)) &&
  (!w.subject_id || (w.class_id && s.levels[w.class_id]?.length ? s.levels[w.class_id].includes(w.subject_id) : s.subjects.has(w.subject_id)));

/** Results released in the last 24 h (or just these submissions), grouped per student. */
async function resultItems(sb: SupabaseClient, onlyIds?: string[]): Promise<Item[]> {
  let q = sb.from("submissions").select("id,student_id,test_id,released_at").eq("status", "released");
  q = onlyIds?.length ? q.in("id", onlyIds) : q.gte("released_at", new Date(Date.now() - 864e5).toISOString());
  const { data: found } = await q;
  if (!found?.length) return [];
  // Past students (switched-off cohorts) never get anything (rule 7).
  const [{ data: studs }, { data: cohorts }] = await Promise.all([
    sb.from("students").select("id,cohort_id").in("id", [...new Set(found.map((s) => s.student_id as string))]),
    sb.from("cohorts").select("id,active").eq("active", false),
  ]);
  const off = new Set((cohorts ?? []).map((c) => c.id as string));
  const current = new Set((studs ?? []).filter((s) => !(s.cohort_id && off.has(s.cohort_id))).map((s) => s.id as string));
  const subs = found.filter((s) => current.has(s.student_id as string));
  if (!subs.length) return [];
  const { data: tests } = await sb.from("tests").select("id,title").in("id", [...new Set(subs.map((s) => s.test_id))]);
  const title = new Map((tests ?? []).map((t) => [t.id as string, t.title as string]));
  const by = new Map<string, typeof subs>();
  for (const s of subs) by.set(s.student_id, [...(by.get(s.student_id) ?? []), s]);
  return [...by.entries()].map(([studentId, list]) => ({
    studentId,
    kind: "results" as const,
    refs: list.map((s) => s.id as string),
    ...resultCopy(list.map((r) => r.id ?? r.test_id).join(","), list.length, title.get(list[0].test_id)),
    url: list.length === 1 ? `/results/${list[0].test_id}` : "/progress",
    tag: "results",
    priority: 0,
  }));
}

/** Everything due right now. Called every 15 minutes. */
export async function runReminders(): Promise<{ sent: number; quiet?: boolean }> {
  if (!pushReady()) return { sent: 0 };
  if (isQuietHours()) return { sent: 0, quiet: true };
  const sb = serviceClient();
  const students = await reachableStudents(sb);
  if (!students.length) return { sent: 0 };
  const now = Date.now();
  const iso = (ms: number) => new Date(ms).toISOString();

  const [{ data: opening }, { data: due }] = await Promise.all([
    sb.from("tests").select("id,title,opens_at,closes_at,cohort_id,class_id,subject_id").neq("status", "draft").gt("opens_at", iso(now)).lte("opens_at", iso(now + 35 * 6e4)),
    sb.from("assignments").select("id,title,due_at,cohort_id,class_id,subject_id").gt("due_at", iso(now)).lte("due_at", iso(now + 864e5)),
  ]);
  // Homework set in the last 12 hours (still to come): each student in it hears once. Set at night,
  // it goes out in the morning.
  const { data: fresh } = await sb
    .from("assignments")
    .select("id,title,due_at,cohort_id,class_id,subject_id")
    .gt("created_at", iso(now - 12 * 3_600_000))
    .gt("due_at", iso(now + 3 * 3_600_000));
  // Who already handed in, for just these tests and assignments (never the whole table).
  const none = Promise.resolve({ data: [] as Array<Record<string, string>> });
  const [{ data: handed }, { data: handedA }] = await Promise.all([
    opening?.length ? sb.from("submissions").select("test_id,student_id").in("test_id", opening.map((t) => t.id)) : none,
    due?.length || fresh?.length
      ? sb.from("assignment_submissions").select("assignment_id,student_id").in("assignment_id", [...(due ?? []), ...(fresh ?? [])].map((a) => a.id))
      : none,
  ]);
  const done = new Set((handed ?? []).map((h) => `${h.student_id}|${h.test_id}`));
  const doneA = new Set((handedA ?? []).map((h) => `${h.student_id}|${h.assignment_id}`));

  // Student profiles (study times, recordings watched), read once for this run.
  const profiles = await studentProfiles(sb, students.map((s) => s.id));
  // Notices Hamza posted last night for phones go out first thing.
  const held = await heldAnnouncements(sb);
  const items: Item[] = [
    ...(await closingItems(sb, students, now).catch((e) => {
      console.error("[push] closing tests", e);
      return [] as Item[];
    })),
    ...held.flatMap((a) => announcementItems(students, a.id, a.cohort_id, a.body)),
    ...(await resultItems(sb)),
    // Runs every 15 minutes, so look 20 minutes back: every class start is caught once (the log stops repeats).
    ...(await classItems(sb, students, now, 20)),
    ...studyItems(students, profiles, now),
    // Nudges that chase a student are for online students only.
    ...(await recordingItems(sb, students.filter((s) => !s.inPerson), profiles, now).catch((e) => {
      console.error("[push] missed classes", e);
      return [] as Item[];
    })),
    ...(await awayItems(sb, students.filter((s) => !s.inPerson && !s.test), now).catch((e) => {
      console.error("[push] away", e);
      return [] as Item[];
    })),
  ];
  for (const s of students) {
    for (const t of opening ?? []) {
      if (!covers(t, s) || done.has(`${s.id}|${t.id}`)) continue;
      items.push({ studentId: s.id, kind: "tests", refs: [`open:${t.id}`], ...testOpensCopy(`${s.id}${t.id}`, t.title, pkTime(t.opens_at)), url: `/test/${t.id}`, tag: `test-${t.id}`, priority: 2 });
    }
    const when = (d: string) => new Date(d).toLocaleString("en-GB", { timeZone: TZ, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
    for (const a of fresh ?? []) {
      // Due within a day: the "due" reminder below says it anyway (one message, not two).
      if (+new Date(a.due_at) - now <= 864e5) continue;
      if (!covers(a, s, false) || doneA.has(`${s.id}|${a.id}`)) continue;
      items.push({ studentId: s.id, kind: "assignments", refs: [`new:${a.id}`], ...newHomeworkCopy(`${s.id}${a.id}`, a.title, when(a.due_at)), url: `/assignments#a-${a.id}`, tag: `asg-${a.id}`, priority: 3 });
    }
    for (const a of due ?? []) {
      if (!covers(a, s, false) || doneA.has(`${s.id}|${a.id}`)) continue;
      items.push({ studentId: s.id, kind: "assignments", refs: [`due:${a.id}`], ...assignmentCopy(`${s.id}${a.id}`, a.title, new Date(a.due_at).toLocaleString("en-GB", { timeZone: TZ, weekday: "short", hour: "numeric", minute: "2-digit", hour12: true }), pkDate(new Date(a.due_at).getTime()) === pkDate(now)), url: `/assignments#a-${a.id}`, tag: `asg-${a.id}`, priority: 3 });
    }
  }
  // "Stop automatic reminders" (Hamza, per student, on Today): the chasing kinds wait until the day set.
  const muted = await mutedStudents(sb, pkDate(now));
  const sent = await deliver(sb, muted.size ? items.filter((i) => !(muted.has(i.studentId) && chases(i))) : items);
  // Sent (the log stops any repeat), so they stop waiting.
  if (held.length) await sb.from("announcements").update({ push_at: null }).in("id", held.map((a) => a.id));
  return { sent };
}

/**
 * "Start your test by 6:40 PM": an hour before the last moment that still gives
 * the full time, to students who haven't opened it. Tests that close together
 * share one notification. A late window Hamza opened counts as the closing time.
 */
async function closingItems(sb: SupabaseClient, students: Reach[], now: number): Promise<Item[]> {
  const iso = (ms: number) => new Date(ms).toISOString();
  const cols = "id,title,opens_at,closes_at,duration_minutes,upload_minutes,cohort_id,class_id,subject_id";
  // Two days ahead is enough: the earliest alert is the evening before.
  const [{ data: open, error }, { data: rows, error: lateError }] = await Promise.all([
    sb.from("tests").select(cols).neq("status", "draft").lte("opens_at", iso(now)).gt("closes_at", iso(now)).lte("closes_at", iso(now + 2 * 864e5)),
    allRows((a, b) => sb.from("activities").select("id,test_id,student_id,link,created_at").eq("type", "test_reopened").gte("created_at", iso(now - 60 * 864e5)).order("created_at").order("id").range(a, b)),
  ]);
  if (error || lateError) throw new Error(error?.message ?? lateError?.message);
  // The newest window per student and test (rows come oldest first).
  const late = new Map<string, { until: number; from: string }>();
  for (const r of rows ?? []) {
    const until = Date.parse(decodeURIComponent(String(r.link ?? "").match(/#until=([^&]+)$/)?.[1] ?? ""));
    if (r.test_id && r.student_id && until) late.set(`${r.student_id}|${r.test_id}`, { until, from: r.created_at as string });
  }
  const have = new Set((open ?? []).map((t) => t.id as string));
  const more = [...new Set([...late].filter(([, w]) => w.until > now).map(([k]) => k.split("|")[1]))].filter((id) => !have.has(id));
  const reopened = more.length ? await sb.from("tests").select(cols).neq("status", "draft").in("id", more) : { data: [], error: null };
  if (reopened.error) throw new Error(reopened.error.message);
  const tests = [...(open ?? []), ...(reopened.data ?? [])];
  if (!tests.length) return [];
  const ids = tests.map((t) => t.id as string);
  // Read in full or not at all: a missed row here would chase a student who has already sat it.
  const [subs, photo] = await Promise.all([
    allRows((a, b) => sb.from("submissions").select("id,test_id,student_id").in("test_id", ids).order("id").range(a, b)),
    allRows((a, b) => sb.from("questions").select("id,test_id").in("test_id", ids).eq("type", "photo").order("id").range(a, b)),
  ]);
  if (subs.error || photo.error) throw new Error("Couldn't read who has sat these tests.");
  const sat = new Set((subs.data ?? []).map((r) => `${r.student_id}|${r.test_id}`));
  const photos = new Set((photo.data ?? []).map((r) => r.test_id as string));
  const items: Item[] = [];
  for (const s of students) {
    const mine: Sitting[] = [];
    for (const t of tests) {
      const key = `${s.id}|${t.id}`, w = late.get(key);
      const closes = Math.max(+new Date(t.closes_at), w?.until ?? 0);
      if (!covers(t, s) || sat.has(key) || closes <= now) continue;
      const again = w && w.until > +new Date(t.closes_at) && +new Date(t.closes_at) <= now;
      mine.push({ id: t.id, opensAt: again ? w.from : t.opens_at, closesAt: iso(closes), minutes: sittingMinutes({ durationMinutes: t.duration_minutes, uploadMinutes: t.upload_minutes ?? 0, photos: photos.has(t.id) }) });
    }
    for (const g of startTimes(mine)) {
      if (!alertDue(g, now)) continue;
      const named = g.ids.map((id) => (tests.find((t) => t.id === id)?.title as string) ?? "");
      const first = tests.find((t) => t.id === g.ids[0])!;
      const tomorrow = pkDate(g.at) !== pkDate(now);
      items.push({
        studentId: s.id,
        kind: "tests",
        refs: g.ids.map((id) => `close:${id}`),
        ...testClosesCopy(named, clock(g.at), clock(g.closesAt), { write: first.duration_minutes, upload: photos.has(first.id) ? (first.upload_minutes ?? 0) : 0 }, tomorrow),
        url: g.ids.length === 1 ? `/test/${g.ids[0]}` : "/tests",
        tag: `close-${g.ids[0]}`,
        priority: -3,
        must: true,
      });
    }
  }
  return items;
}

/**
 * The reminders that chase a student, the only ones "Stop automatic reminders"
 * holds back: the come-back nudge, recordings, study times and homework due.
 * Class starts and changes, tests opening, results, new homework and notices always go.
 */
const chases = (i: Item) => i.kind === "nudge" || i.kind === "recordings" || i.kind === "study" || (i.kind === "assignments" && i.refs.every((r) => r.startsWith("due:")));

/**
 * Students Hamza muted until a day still to come (reminders_sent kind
 * "mute_auto", ref YYYY-MM-DD; lib/sent-log.ts). A failed read mutes nobody
 * (these reminders do no harm) and never stops the run.
 */
async function mutedStudents(sb: SupabaseClient, today: string): Promise<Set<string>> {
  try {
    const { data, error } = await allRows((a, b) => sb.from("reminders_sent").select("student_id,ref").eq("kind", "mute_auto").gte("ref", today).order("student_id").order("ref").range(a, b));
    if (error) {
      console.error("[push] mute list", error.message);
      return new Set();
    }
    return new Set((data ?? []).map((r) => r.student_id as string));
  } catch (e) {
    console.error("[push] mute list", e);
    return new Set();
  }
}

/** Right after Hamza releases results (if it isn't night; otherwise the morning run sends them). */
export async function notifyReleased(submissionIds: string[]): Promise<number> {
  if (!pushReady() || isQuietHours() || !submissionIds.length) return 0;
  const sb = serviceClient();
  return deliver(sb, await resultItems(sb, submissionIds));
}

/**
 * "Your class starts soon": only each student's FIRST class of the day (the
 * rest follow straight on), sent by the run in the 15 minutes before it.
 * Cancelled classes are skipped; students who switched it off get nothing.
 */
/**
 * Class reminders, only for students who haven't joined: from one minute
 * after each class starts (every class they're in, not just the first),
 * while the class is young. Nobody gets a reminder before class, and anyone
 * who tapped Join on time never hears from us.
 * `windowMin` is how late a reminder still makes sense: short for the
 * every-minute check, longer for the 15-minute job (a fallback).
 */
async function classJustStarted(sb: SupabaseClient, now: number, windowMin: number): Promise<boolean> {
  setSchedule(await loadSchedule(sb));
  const [{ data: classes }, { data: subjects }] = await Promise.all([sb.from("classes").select("id,name"), sb.from("subjects").select("id,name")]);
  const db = {
    classes: (classes ?? []).map((c) => ({ id: c.id as string, name: c.name as string, createdAt: "" })),
    subjects: (subjects ?? []).map((x) => ({ id: x.id as string, name: x.name as string, createdAt: "" })),
  };
  return liveSlotsOn(db, pkDate(now)).some((sl) => now - sl.startMs >= 60_000 && now - sl.startMs <= windowMin * 60_000 && now < sl.endMs);
}

async function classItems(sb: SupabaseClient, students: Reach[], now: number, windowMin = 15): Promise<Item[]> {
  setSchedule(await loadSchedule(sb));
  const today = pkDate(now);
  const [{ data: classes }, { data: subjects }, { data: cc }, { data: cs }, { data: rows }] = await Promise.all([
    sb.from("classes").select("id,name"),
    sb.from("subjects").select("id,name"),
    sb.from("cohort_classes").select("cohort_id,class_id"),
    sb.from("cohort_subjects").select("cohort_id,subject_id"),
    sb.from("students").select("id,user_id"),
  ]);
  const db = {
    classes: (classes ?? []).map((c) => ({ id: c.id as string, name: c.name as string, createdAt: "" })),
    subjects: (subjects ?? []).map((x) => ({ id: x.id as string, name: x.name as string, createdAt: "" })),
  };
  // Classes that started between 1 and windowMin minutes ago.
  const started = liveSlotsOn(db, today).filter((sl) => now - sl.startMs >= 60_000 && now - sl.startMs <= windowMin * 60_000 && now < sl.endMs);
  if (!started.length) return [];

  const [off, { data: joins }] = await Promise.all([
    classOptOuts(sb, rows ?? []),
    allRows((a, b) => sb.from("class_joins").select("student_id,class_id,subject_id").eq("on_date", today).order("student_id").order("class_id").order("subject_id").range(a, b)),
  ]);
  const joined = new Set((joins ?? []).map((j) => `${j.student_id}|${j.class_id}|${j.subject_id}`));
  const cohortClasses = new Map<string, Set<string>>();
  for (const r of cc ?? []) cohortClasses.set(r.cohort_id, (cohortClasses.get(r.cohort_id) ?? new Set()).add(r.class_id));
  const cohortSubjects = new Map<string, Set<string>>();
  for (const r of cs ?? []) cohortSubjects.set(r.cohort_id, (cohortSubjects.get(r.cohort_id) ?? new Set()).add(r.subject_id));

  // The live class switches (Student access page). If the file can't be read, the old rule holds: in-person students get none.
  const access = await readAccess(sb).catch(() => null);
  const items: Item[] = [];
  for (const s of students) {
    // No "class has started" for a student with no Join: in-person students (they sit in
    // the room) unless Hamza switched live classes on for them, and anyone switched off by name.
    if (off.has(s.id) || !liveOn(access?.students[s.id], s.inPerson, access?.group ?? GROUP_DEFAULT)) continue;
    // Their own level and subjects, else their cohort's (same rule as the portal).
    const lv = s.classes.size ? s.classes : (cohortClasses.get(s.cohortId ?? "") ?? new Set<string>());
    const sb2 = s.subjects.size ? s.subjects : (cohortSubjects.get(s.cohortId ?? "") ?? new Set<string>());
    for (const sl of started) {
      if (!lv.has(sl.classId)) continue;
      const atLevel = s.levels[sl.classId]?.length ? new Set(s.levels[sl.classId]) : sb2;
      if (atLevel.size && !atLevel.has(sl.subjectId)) continue;
      if (joined.has(`${s.id}|${sl.classId}|${sl.subjectId}`)) continue;
      const key = `${today}|${sl.classId}|${sl.subjectId}`;
      items.push({
        studentId: s.id,
        kind: "classes",
        refs: [`start:${key}`],
        ...classCopy(`${s.id}${key}`, sl.subject, Math.max(1, Math.round((now - sl.startMs) / 60_000))),
        url: "/dashboard",
        tag: `class-${key}`,
        priority: -1,
      });
    }
  }
  return items;
}

/** The every-minute check during class hours: class reminders only. */
export async function runClassReminders(): Promise<{ sent: number; quiet?: boolean }> {
  if (!pushReady()) return { sent: 0 };
  if (isQuietHours()) return { sent: 0, quiet: true };
  const sb = serviceClient();
  // Most minutes no class has just started: stop before reading every account.
  if (!(await classJustStarted(sb, Date.now(), 4))) return { sent: 0 };
  const students = await reachableStudents(sb);
  if (!students.length) return { sent: 0 };
  return { sent: await deliver(sb, await classItems(sb, students, Date.now(), 4)) };
}

/** Students who switched the class reminder off (kept on their profile). */
async function classOptOuts(sb: SupabaseClient, rows: Array<{ id: string; user_id: string | null }>) {
  const byUser = new Map(rows.filter((r) => r.user_id).map((r) => [r.user_id as string, r.id]));
  const out = new Set<string>();
  for (let page = 1; page <= 10; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) break;
    for (const u of data.users) {
      const id = byUser.get(u.id);
      if (id && (u.user_metadata as { profile?: { notifyClasses?: boolean } } | undefined)?.profile?.notifyClasses === false) out.add(id);
    }
    if (data.users.length < 1000) break;
  }
  return out;
}

type StudentProfile = Pick<Profile, "recordingChecks"> & { studySlots?: Array<{ day: number; time: string }>; watched?: string[]; focus?: { days?: Record<string, number> }; notifyStudy?: boolean; notifyRecordings?: boolean };

/** Each student's saved profile, by student id (one pass over the accounts). */
async function studentProfiles(sb: SupabaseClient, ids: string[]): Promise<Map<string, StudentProfile>> {
  const out = new Map<string, StudentProfile>();
  if (!ids.length) return out;
  const { data: rows } = await sb.from("students").select("id,user_id").in("id", ids);
  const byUser = new Map((rows ?? []).filter((r) => r.user_id).map((r) => [r.user_id as string, r.id as string]));
  for (let page = 1; page <= 10; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) break;
    for (const u of data.users) {
      const id = byUser.get(u.id);
      const p = (u.user_metadata as { profile?: StudentProfile } | undefined)?.profile;
      if (id && p) out.set(id, p);
    }
    if (data.users.length < 1000) break;
  }
  return out;
}

/**
 * Groundwork study times: a reminder in the 15 minutes before each slot a
 * student planned (saved on their profile as studySlots), once per slot.
 */
function studyItems(students: Reach[], profiles: Map<string, StudentProfile>, now: number): Item[] {
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(now);
  const weekday = new Date(`${ymd}T12:00:00+05:00`).getUTCDay();
  const items: Item[] = [];
  for (const s of students) {
    const p = profiles.get(s.id);
    const slots = p?.studySlots;
    // Switched off, or already studied today: nothing to remind.
    if (!Array.isArray(slots) || p?.notifyStudy === false || (p?.focus?.days?.[ymd] ?? 0) > 0) continue;
    for (const sl of slots) {
      if (sl?.day !== weekday || !/^\d{2}:\d{2}$/.test(sl.time ?? "")) continue;
      const at = Date.parse(`${ymd}T${sl.time}:00+05:00`);
      if (now <= at - 14 * 60_000 || now > at + 60_000) continue;
      const [h, m] = sl.time.split(":").map(Number);
      const label = `${((h + 11) % 12) + 1}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
      items.push({
        studentId: s.id,
        kind: "study",
        // One a day at most, whatever the number of slots.
        refs: [`study:${ymd}`],
        ...studyCopy(`${s.id}${ymd}${sl.time}`, label),
        url: "/groundwork",
        tag: `study-${ymd}-${sl.time}`,
        priority: 4,
      });
      break;
    }
  }
  return items;
}

/** From 3 pm the day after: school is over and the first class hasn't started. */
const MISSED_HOUR = 15;

/**
 * Catching up on a class they weren't in (lib/missed-class.ts), for whoever
 * hasn't opened its recording yet. Two reminders at most for each class:
 *  - the next day from 3 pm (a second day if that one was full), all of that
 *    day's missed classes in one message;
 *  - within 5 hours of it closing for them (24 for a lesson check), a week after
 *    the class.
 * Only for a recording that is really open to them.
 */
async function recordingItems(sb: SupabaseClient, students: Reach[], profiles: Map<string, StudentProfile>, now: number): Promise<Item[]> {
  setSchedule(await loadSchedule(sb));
  const dates = missedDates(now);
  const [{ data: links }, { data: classes }, { data: subjects }, joins, marks, { data: cc }, { data: cs }, access] = await Promise.all([
    sb.from("class_links").select("on_date,class_id,subject_id,recording_url").gte("on_date", dates[0]).not("recording_url", "is", null),
    sb.from("classes").select("id,name"),
    sb.from("subjects").select("id,name"),
    allRows((a, b) =>
      sb.from("class_joins").select("student_id,on_date,class_id,subject_id").gte("on_date", dates[0]).order("on_date").order("student_id").order("class_id").order("subject_id").range(a, b),
    ),
    allRows((a, b) => sb.from("attendance_days").select("id,student_id,on_date,class_id").gte("on_date", dates[0]).neq("status", "absent").order("id").range(a, b)),
    sb.from("cohort_classes").select("cohort_id,class_id"),
    sb.from("cohort_subjects").select("cohort_id,subject_id"),
    readAccess(sb),
  ]);
  // Read in full or not at all: a lost page of Joins would tell someone who came that they missed it.
  if (joins.error || marks.error) throw new Error(joins.error?.message ?? marks.error?.message);
  // Their own level and subjects, else their cohort's (same rule as the portal).
  const cohortClasses = new Map<string, Set<string>>();
  for (const r of cc ?? []) cohortClasses.set(r.cohort_id, (cohortClasses.get(r.cohort_id) ?? new Set()).add(r.class_id));
  const cohortSubjects = new Map<string, Set<string>>();
  for (const r of cs ?? []) cohortSubjects.set(r.cohort_id, (cohortSubjects.get(r.cohort_id) ?? new Set()).add(r.subject_id));
  if (!links?.length) return [];
  const db = {
    classes: (classes ?? []).map((c) => ({ id: c.id as string, name: c.name as string, createdAt: "" })),
    subjects: (subjects ?? []).map((x) => ({ id: x.id as string, name: x.name as string, createdAt: "" })),
  };
  const recorded = new Set(links.map((l) => `${l.on_date}|${l.class_id}|${l.subject_id}`));
  const slots = dates.flatMap((d) => liveSlotsOn(db, d)).filter((s) => recorded.has(slotKey(s)) && heldForMissed(access, s, now));
  const group = (rows: Row[] | null, val: (r: Row) => string) => {
    const m = new Map<string, Set<string>>();
    for (const r of rows ?? []) m.set(r.student_id, (m.get(r.student_id) ?? new Set()).add(val(r)));
    return m;
  };
  const joinedBy = group(joins.data, (j) => `${j.on_date}|${j.class_id}|${j.subject_id}`);
  const presentBy = group(marks.data, (m) => `${m.class_id ?? ""}|${m.on_date}`);
  const hour = pkHour(new Date(now));
  const dayName = (d: string) => new Date(`${d}T12:00:00+05:00`).toLocaleDateString("en-GB", { weekday: "long" });
  const till = (ms: number) => new Date(ms).toLocaleString("en-GB", { timeZone: TZ, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
  const items: Item[] = [];
  for (const s of students) {
    const profile = profiles.get(s.id) ?? {};
    // Switched off by them, or their recordings are switched off by Hamza.
    if (profile.notifyRecordings === false || access.students[s.id]?.off) continue;
    const lv = s.classes.size ? s.classes : (cohortClasses.get(s.cohortId ?? "") ?? new Set<string>());
    const sbj = s.subjects.size ? s.subjects : (cohortSubjects.get(s.cohortId ?? "") ?? new Set<string>());
    const mine = slots.filter((x) => {
      const atLevel = s.levels[x.classId]?.length ? new Set(s.levels[x.classId]) : sbj;
      return lv.has(x.classId) && (!atLevel.size || atLevel.has(x.subjectId));
    });
    const waiting = missedOf(mine, { joined: joinedBy.get(s.id) ?? new Set(), present: presentBy.get(s.id) ?? new Set(), since: s.createdAt ? Date.parse(s.createdAt) : 0 }, now).filter((x) =>
      needsCatchUp(profile, slotKey(x), !!checkFor(x)),
    );
    // Closing first: a class about to go matters more than yesterday's.
    const last = waiting.filter((x) => missedCloses(x.endMs) - now <= (checkFor(x) ? 24 : 5) * 3_600_000).sort((a, b) => a.endMs - b.endMs);
    if (last.length) {
      const x = last[0];
      const lesson = checkFor(x);
      items.push({
        studentId: s.id,
        kind: "recordings",
        // One reminder: the first closing; any others ride along in its refs.
        refs: last.map((y) => `rec:${slotKey(y)}`),
        ...(lesson
          ? { title: `${x.subject} catch up`, body: `${lesson.title}: 3 quick questions are waiting for you before the recording closes.` }
          : recordingCopy(`${s.id}${slotKey(x)}`, x.subject, dayName(x.date), till(missedCloses(x.endMs)))),
        url: lesson ? "/recordings" : "/classes",
        tag: `rec-${slotKey(x)}`,
        priority: 1,
      });
    }
    if (hour < MISSED_HOUR) continue;
    // Yesterday's, or the day before's if yesterday's two notifications were used up: one day in one message.
    for (const d of [addDays(pkDate(now), -1), addDays(pkDate(now), -2)]) {
      const those = waiting.filter((x) => x.date === d).sort((a, b) => a.startMs - b.startMs);
      if (!those.length) continue;
      items.push({
        studentId: s.id,
        kind: "recordings",
        refs: those.map((y) => `missed:${slotKey(y)}`),
        ...missedClassCopy([...new Set(those.map((y) => y.subject as string))], dayName(d), till(Math.min(...those.map((y) => missedCloses(y.endMs))))),
        url: those.length === 1 ? `/classes?watch=${encodeURIComponent(slotKey(those[0]))}` : "/recordings",
        tag: `missed-${d}`,
        priority: 1,
      });
    }
  }
  return items;
}

/**
 * Away for two class days: one warm nudge back. Checked once a day, between
 * 2:30 and 3 pm Pakistan time on Monday to Friday (before the first class), so
 * it lands when they can act on it. Only days with a class of theirs on the
 * timetable count, and nothing goes on a day they have no class (a holiday or
 * a break Hamza called is not "away"). "Here" means any sign of them: the
 * portal open, a sign-in, a class joined, a test or homework handed in (the
 * phone app's own screens don't record visits, so the last three keep app
 * users from looking away).
 * One nudge per spell away, remembered by their last day here: the next comes
 * only after they are back and away again. Nobody seen in the last three weeks
 * gets one (they had theirs when the spell began). "Away until" from Today
 * keeps them out until that day has passed. Their first three days are left alone.
 * Fails closed: if any read fails, nobody is nudged (a missing sign would make
 * a student who is here look away).
 */
export const AWAY_SCHOOL_DAYS = 2;
async function awayItems(sb: SupabaseClient, students: Reach[], now: number): Promise<Item[]> {
  const today = pkDate(now);
  const weekday = new Date(`${today}T12:00:00+05:00`).getUTCDay();
  const minutes = Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "numeric", minute: "numeric", hour12: false }).format(now).replace(":", ""));
  if (weekday === 0 || weekday === 6 || minutes < 1430 || minutes >= 1500 || !students.length) return [];
  const settled = students.filter((s) => !s.createdAt || now - Date.parse(s.createdAt) >= 3 * 864e5);
  if (!settled.length) return [];

  // Look back three weeks: anyone quiet for longer than that has one "away" spell anyway.
  const since = new Date(now - 21 * 864e5);
  const sinceDay = pkDate(+since);
  const last = new Map<string, string>();
  // Only days inside the three weeks count, whatever the source (a sign-in or a
  // month's activity file can be older). Otherwise, once the newest sign left the
  // window, an older one would become "last day here" and its new ref would nudge again.
  const seen = (id: string, day: string | null | undefined) => {
    if (!day || day > today || day < sinceDay) return;
    if (!last.has(id) || day > last.get(id)!) last.set(id, day);
  };
  const ids = settled.map((s) => s.id);
  const dayOf = (iso: string | null | undefined) => (iso ? pkDate(Date.parse(iso)) : null);

  const reads = await Promise.all([
    byIds(ids, (part) => allRows((a, b) => sb.from("class_joins").select("student_id,on_date").in("student_id", part).gte("on_date", sinceDay).order("student_id").order("on_date").range(a, b))),
    byIds(ids, (part) => allRows((a, b) => sb.from("submissions").select("id,student_id,submitted_at").in("student_id", part).gte("submitted_at", since.toISOString()).order("id").range(a, b))),
    byIds(ids, (part) => allRows((a, b) => sb.from("assignment_submissions").select("id,student_id,submitted_at").in("student_id", part).gte("submitted_at", since.toISOString()).order("id").range(a, b))),
    // "Away until" days Hamza set on Today (lib/reminders.ts AWAY_UNTIL).
    allRows((a, b) => sb.from("reminders_sent").select("id,student_id,ref,sent_at").eq("kind", "away_until").order("id").range(a, b)),
    allRows((a, b) => sb.from("cohort_classes").select("cohort_id,class_id").order("cohort_id").order("class_id").range(a, b)),
    allRows((a, b) => sb.from("cohort_subjects").select("cohort_id,subject_id").order("cohort_id").order("subject_id").range(a, b)),
    allRows((a, b) => sb.from("classes").select("id,name").order("id").range(a, b)),
    allRows((a, b) => sb.from("subjects").select("id,name").order("id").range(a, b)),
  ]);
  if (reads.some((r) => r.error)) {
    console.error("[push] away: a read failed, nothing sent", reads.find((r) => r.error)?.error?.message);
    return [];
  }
  const [{ data: joins }, { data: subs }, { data: hand }, { data: awayRows }, { data: cc }, { data: cs }, { data: classes }, { data: subjects }] = reads;
  for (const j of joins ?? []) seen(j.student_id, j.on_date);
  for (const x of subs ?? []) seen(x.student_id, dayOf(x.submitted_at));
  for (const x of hand ?? []) seen(x.student_id, dayOf(x.submitted_at));

  // Away with a reason: the latest "away until" per student. Still away: skip. Back: that day counts as their last day here.
  const awayBest = new Map<string, { at: number; until: string }>();
  for (const r of awayRows ?? []) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(r.ref))) continue;
    const at = Date.parse(r.sent_at as string) || 0;
    const had = awayBest.get(r.student_id as string);
    if (!had || at > had.at) awayBest.set(r.student_id as string, { at, until: r.ref as string });
  }
  const stillAway = new Set<string>();
  for (const [id, v] of awayBest) {
    if (v.until >= today) stillAway.add(id);
    else seen(id, v.until);
  }

  // Sign-ins. A failed page means sign-ins are unknown: send nothing.
  const byUser = new Map(settled.filter((s) => s.userId).map((s) => [s.userId as string, s.id]));
  for (let page = 1; page <= 10 && byUser.size; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) {
      console.error("[push] away: sign-ins unreadable, nothing sent", error.message);
      return [];
    }
    for (const u of data.users) {
      const id = byUser.get(u.id);
      if (id) seen(id, dayOf(u.last_sign_in_at));
    }
    if (data.users.length < 1000) break;
  }

  // Portal visits: this month's activity file, and last month's early in a month.
  const months = [...new Set([today.slice(0, 7), sinceDay.slice(0, 7)])];
  const jobs = settled.flatMap((s) => months.map((m) => ({ id: s.id, path: `${s.id}/${m}.json` })));
  // A file that isn't there is normal (no visits that month). Any other failure means visits are unknown: send nothing.
  let unreadable = false;
  for (let i = 0; i < jobs.length && !unreadable; i += 24) {
    const batch = jobs.slice(i, i + 24);
    const files = await Promise.all(
      batch.map(async (j) => {
        const { data, error } = await sb.storage.from("activity").download(j.path);
        if (error) {
          const e = error as { status?: number; statusCode?: string; message?: string };
          const missing = e.status === 400 || e.status === 404 || e.statusCode === "404" || /not.?found/i.test(e.message ?? "");
          if (!missing) unreadable = true;
          return null;
        }
        if (!data) return null;
        try {
          return JSON.parse(await data.text()) as { days?: Record<string, { s?: Record<string, number> }> };
        } catch {
          return null;
        }
      }),
    );
    batch.forEach((j, k) => {
      for (const [d, v] of Object.entries(files[k]?.days ?? {})) {
        const secs = Object.values(v?.s ?? {}).reduce((n, x) => n + (Number(x) || 0), 0);
        if (secs > 0) seen(j.id, d);
      }
    });
  }

  if (unreadable) {
    console.error("[push] away: activity files unreadable, nothing sent");
    return [];
  }

  // The timetable (with Hamza's cancellations and breaks). Read fresh: if it can't be read, this throws and nothing is sent.
  setSchedule(await loadScheduleForSave(sb));
  const tdb = {
    classes: (classes ?? []).map((c) => ({ id: c.id as string, name: c.name as string, createdAt: "" })),
    subjects: (subjects ?? []).map((x) => ({ id: x.id as string, name: x.name as string, createdAt: "" })),
  };
  const cohortClasses = new Map<string, Set<string>>();
  for (const r of cc ?? []) cohortClasses.set(r.cohort_id, (cohortClasses.get(r.cohort_id) ?? new Set()).add(r.class_id));
  const cohortSubjects = new Map<string, Set<string>>();
  for (const r of cs ?? []) cohortSubjects.set(r.cohort_id, (cohortSubjects.get(r.cohort_id) ?? new Set()).add(r.subject_id));
  const slotsByDay = new Map<string, ReturnType<typeof liveSlotsOn>>();
  const slotsOnDay = (d: string) => {
    if (!slotsByDay.has(d)) slotsByDay.set(d, liveSlotsOn(tdb, d));
    return slotsByDay.get(d)!;
  };
  // Does this student have a class on this day? Their own level and subjects, else their cohort's (the portal's rule).
  const hasClass = (s: Reach, d: string) => {
    const lv = s.classes.size ? s.classes : (cohortClasses.get(s.cohortId ?? "") ?? new Set<string>());
    const sbj = s.subjects.size ? s.subjects : (cohortSubjects.get(s.cohortId ?? "") ?? new Set<string>());
    return slotsOnDay(d).some((sl) => {
      if (!lv.has(sl.classId)) return false;
      const atLevel = s.levels[sl.classId]?.length ? new Set(s.levels[sl.classId]) : sbj;
      return !atLevel.size || atLevel.has(sl.subjectId);
    });
  };
  // Their class days strictly between their last day here and today.
  const classDaysSince = (s: Reach, day: string) => {
    let n = 0;
    for (let d = new Date(`${day}T12:00:00+05:00`).getTime() + 864e5; pkDate(d) < today; d += 864e5) {
      if (hasClass(s, pkDate(d))) n++;
      if (n >= AWAY_SCHOOL_DAYS) break;
    }
    return n;
  };
  const items: Item[] = [];
  for (const s of settled) {
    if (stillAway.has(s.id)) continue;
    const lastDay = last.get(s.id) ?? null;
    // No sign in three weeks: their nudge went when the spell began. Never again until they come back.
    if (!lastDay) continue;
    // A day with no class of theirs (a holiday, a break): no nudge today.
    if (!hasClass(s, today)) continue;
    if (classDaysSince(s, lastDay) < AWAY_SCHOOL_DAYS) continue;
    // The same ref for the whole spell, so the log lets it through once.
    const ref = `away:${lastDay}`;
    items.push({ studentId: s.id, kind: "nudge", refs: [ref], ...awayCopy(`${s.id}${ref}`), url: "/dashboard", tag: "away", priority: 5 });
  }
  return items;
}
