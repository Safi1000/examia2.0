/**
 * Runs the real alert sender against a small made up database and clock, so
 * who gets what, and when, can be checked without a phone. Nothing is sent:
 * the one address it would send to (Expo) is replaced here. Run from site/:
 *   JITI_ALIAS="{\"@/\":\"$PWD/\"}" npx jiti ./scripts/check-day-message.ts < /dev/null
 */
import webpush from "web-push";
import { canWait, dayCopy, inDayWindow, nextDayMessage, type DayPart } from "@/lib/day-message";

const keys = webpush.generateVAPIDKeys();
Object.assign(process.env, { NEXT_PUBLIC_VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: keys.privateKey, SUPABASE_SERVICE_ROLE_KEY: "none", NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:9" });

let bad = 0;
const is = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) bad++;
  console.log(ok ? "ok  " : "BAD ", name, ok ? "" : `\n     got    ${JSON.stringify(got)}\n     wanted ${JSON.stringify(want)}`);
};
/** A Pakistan time in December 2026: T("09 14:30"). */
const T = (d: string) => Date.parse(`2026-12-${d.slice(0, 2)}T${d.slice(3)}:00+05:00`);
const iso = (d: string) => new Date(T(d)).toISOString();

type Row = Record<string, unknown>;
/** Just enough of the database client: tables in memory, the filters the sender uses. */
function fake(tables: Record<string, Row[]>, users: Row[]) {
  const from = (name: string) => {
    const rows = (tables[name] ??= []);
    let picked = [...rows];
    let act: "read" | "delete" = "read";
    const keep = (fn: (r: Row) => boolean) => ((picked = picked.filter(fn)), q);
    const v = (x: unknown) => (typeof x === "string" && /^\d{4}-\d\d-\d\dT/.test(x) ? Date.parse(x) : (x as number));
    const q: Record<string, unknown> = {
      select: () => q,
      order: () => q,
      eq: (c: string, x: unknown) => keep((r) => r[c] === x),
      neq: (c: string, x: unknown) => keep((r) => r[c] !== x),
      in: (c: string, xs: unknown[]) => keep((r) => xs.includes(r[c])),
      gt: (c: string, x: unknown) => keep((r) => v(r[c]) > v(x)),
      gte: (c: string, x: unknown) => keep((r) => v(r[c]) >= v(x)),
      lt: (c: string, x: unknown) => keep((r) => v(r[c]) < v(x)),
      lte: (c: string, x: unknown) => keep((r) => v(r[c]) <= v(x)),
      not: (c: string) => keep((r) => r[c] != null),
      range: (a: number, b: number) => ((picked = picked.slice(a, b + 1)), q),
      limit: () => q,
      maybeSingle: async () => ({ data: picked[0] ?? null, error: null }),
      update: () => q,
      delete: () => ((act = "delete"), q),
      upsert: (list: Row[]) => {
        const same = (a: Row, b: Row) => a.student_id === b.student_id && a.kind === b.kind && a.ref === b.ref;
        picked = list.filter((n) => !rows.some((r) => same(r, n)));
        rows.push(...picked);
        return q;
      },
      then: (done: (r: unknown) => unknown) => {
        if (act === "delete") tables[name] = rows.filter((r) => !picked.includes(r));
        return Promise.resolve({ data: picked, error: null }).then(done);
      },
    };
    return q;
  };
  const none = async () => ({ data: null, error: { message: "none" } });
  return {
    from,
    storage: { from: () => ({ download: none, list: async () => ({ data: [], error: null }), upload: none }), getBucket: async () => ({ data: {}, error: null }), createBucket: none },
    auth: { admin: { listUsers: async ({ page }: { page: number }) => ({ data: { users: page === 1 ? users : [] }, error: null }), getUserById: none } },
  };
}

let out: Array<{ to: string; title: string; body: string; url: string }> = [];
globalThis.fetch = (async (_url: string, init: { body: string }) => {
  const list = JSON.parse(init.body) as Array<{ to: string; title: string; body: string; data: { url: string } }>;
  out.push(...list.map((m) => ({ to: m.to.split("-")[0], title: m.title, body: m.body, url: m.data.url })));
  return new Response(JSON.stringify({ data: list.map(() => ({ status: "ok" })) }));
}) as unknown as typeof fetch;
const realError = console.error;
console.error = () => {}; // the made up database has no saved timetable: the built in one is used

const student = (id: string, more: Row = {}) => ({ id, user_id: `u-${id}`, cohort_id: "co", username: id, created_at: iso("01 09:00"), ...more });
const base = (): Record<string, Row[]> => ({
  students: [student("zoya"), student("bilal"), student("rania"), student("saad", { created_at: iso("09 09:00") })],
  push_subscriptions: ["zoya", "bilal", "rania", "saad"].map((s) => ({ id: `d-${s}`, student_id: s, endpoint: `expo:${s}-0123456789`, p256dh: "", auth: "" })),
  cohorts: [{ id: "co", active: true }],
  classes: [{ id: "cl", name: "A-Levels (AS)" }],
  subjects: [{ id: "eco", name: "Economics" }, { id: "acc", name: "Accounting" }],
  student_classes: ["zoya", "bilal", "rania", "saad"].map((s) => ({ student_id: s, class_id: "cl" })),
  student_subjects: ["zoya", "bilal", "rania", "saad"].map((s) => ({ student_id: s, subject_id: "eco" })),
  cohort_classes: [], cohort_subjects: [], activities: [], notify_prefs: [], notify_log: [], announcements: [], reminders_sent: [],
  class_links: [], class_joins: [], attendance_days: [], questions: [], submissions: [], assignment_submissions: [],
  tests: [], assignments: [],
});
const scope = { cohort_id: "co", class_id: "cl", subject_id: "eco" };
const work = (id: string, title: string, due: string, made = "05 10:00") => ({ id, title, due_at: iso(due), created_at: iso(made), ...scope });
const test = (id: string, title: string, opens: string, closes: string) => ({ id, title, status: "active", opens_at: iso(opens), closes_at: iso(closes), duration_minutes: 40, upload_minutes: 10, ...scope });

async function main() {
  const { runReminders } = await import("@/lib/push-server");
  const run = async (t: Record<string, Row[]>, at: string, users: Row[] = []) => {
    out = [];
    await runReminders({ sb: fake(t, users) as never, now: T(at) });
    return out;
  };
  const only = (who: string) => out.filter((m) => m.to === who).map((m) => `${m.title} | ${m.body}`);

  // The clock.
  is("2:29 pm is too early", inDayWindow(T("09 14:29")), false);
  is("2:30 pm is the moment", inDayWindow(T("09 14:30")), true);
  is("5 pm is too late", inDayWindow(T("09 17:00")), false);
  is("before 2:30 the next one is today", nextDayMessage(T("09 10:00")), T("09 14:30"));
  is("after 2:30 it is tomorrow", nextDayMessage(T("09 14:30")), T("10 14:30"));
  is("due tonight, asked in the morning: waits", canWait(T("09 21:00"), T("09 10:00")), true);
  is("due tonight, set at 3 pm: can't wait", canWait(T("09 21:00"), T("09 15:00")), false);

  // The words.
  const part = (at: string, line: string, context = false): DayPart => ({ at: T(at), line, title: "One", url: "/x", context });
  is("nothing but classes sends nothing", dayCopy([part("09 16:10", "Economics class today.", true)]), null);
  is("a broken line is left out", dayCopy([part("09 16:10", "Homework due undefined.")]), null);
  is("six things: four and a count", dayCopy([1, 2, 3, 4, 5, 6].map((n) => part(`09 1${n}:00`, `L${n}.`)))?.body, "L1. L2. L3. L4. And 2 more on your Home page.");

  // One message in place of three, and nothing repeated after it.
  let t = base();
  t.assignments = [work("a1", "Elasticity questions", "09 21:00"), work("a2", "Market failure essay", "12 21:00", "09 09:00")];
  t.tests = [test("t1", "Class Test #4", "09 17:00", "09 22:00")];
  t.assignment_submissions = [{ id: "x", assignment_id: "a1", student_id: "bilal" }];
  await run(t, "09 10:00");
  is("morning: nothing is sent, it can wait", out.length, 0);
  await run(t, "09 14:30");
  is("Zoya gets one message with all of it", only("zoya").length, 1);
  console.log("     ", only("zoya")[0]);
  is("it names the homework, the test and the new homework", ["Homework due today at 9:00 PM: Elasticity questions.", "Test today at 5:00 PM: Class Test #4.", "New homework: Market failure essay, due Sat 12 Dec."].every((l) => only("zoya")[0]?.includes(l)), true);
  is("Bilal handed one in: not told about it", only("bilal")[0]?.includes("Elasticity"), false);
  await run(t, "09 14:45");
  is("fifteen minutes later: nothing", out.length, 0);
  await run(t, "09 16:35");
  is("half an hour before the test: already told", out.length, 0);

  // Set after the day's message and due before the next: its own alert.
  t.assignments.push(work("a3", "Quick task", "09 22:00", "09 15:30"));
  await run(t, "09 17:15");
  is("set at 3:30, due tonight: sent on its own", only("rania").length === 1 && only("rania")[0].includes("Quick task"), true);

  // The next day: the test that was missed, once, and only for those who could have sat it.
  t.submissions = [{ id: "s", test_id: "t1", student_id: "bilal" }];
  await run(t, "10 14:30");
  is("Zoya missed the test: told the next day", only("zoya")[0]?.includes("You missed Class Test #4. You can ask for it again from Home."), true);
  is("Bilal sat it: not told", !!only("bilal")[0]?.includes("You missed"), false);
  await run(t, "11 14:30");
  is("the day after: not said again", !!only("zoya")[0]?.includes("You missed"), false);

  // A subject started after the test opened, and a test opened again.
  t = base();
  t.tests = [test("t2", "Class Test #5", "08 17:00", "08 22:00")];
  t.activities = [{ id: "j", type: "student_subject_joined", student_id: "bilal", created_at: iso("09 08:00") }, { id: "r", type: "test_reopened", student_id: "rania", test_id: "t2", link: "", created_at: iso("09 08:00") }];
  await run(t, "09 14:30");
  is("joined the subject later: not missed", only("bilal").length, 0);
  is("opened again for Rania: not missed", only("rania").length, 0);
  is("Saad's account came after it opened: not missed", only("saad").length, 0);
  is("Zoya did miss it", only("zoya").length, 1);

  // A test that is open now is in the message too.
  t = base();
  t.tests = [test("t3", "Class Test #6", "09 09:00", "09 21:00")];
  await run(t, "09 14:30");
  is("open now: the last moment to start with the full time", only("zoya")[0]?.includes("Test open now: Class Test #6. Start by today at"), true);
  console.log("     ", only("zoya")[0]);
  await run(t, "09 19:25");
  is("and the closing alert still comes", only("zoya").length, 1);

  // Switches.
  t = base();
  t.assignments = [work("a1", "Elasticity questions", "09 21:00")];
  t.notify_prefs = [{ student_id: "zoya", results: true, tests: true, assignments: false }];
  t.reminders_sent = [{ student_id: "bilal", kind: "mute_auto", ref: "2026-12-20" }];
  await run(t, "09 14:30");
  is("homework switched off: no message", only("zoya").length, 0);
  is("Hamza stopped the chasing: no message", only("bilal").length, 0);
  is("everyone else still gets it", only("rania").length, 1);

  // Two alerts already today: the day's message still goes.
  t = base();
  t.assignments = [work("a1", "Elasticity questions", "09 21:00")];
  t.notify_log = [{ student_id: "zoya", kind: "results", ref: "r1", sent_at: iso("09 09:00") }, { student_id: "zoya", kind: "study", ref: "s1", sent_at: iso("09 12:00") }];
  await run(t, "09 14:30");
  is("two already sent: the day's message still goes", only("zoya").length, 1);

  // Night, and a class missed yesterday.
  await run(t, "09 23:00");
  is("nothing at night", out.length, 0);
  t = base();
  const { liveSlotsOn, slotKey } = await import("@/lib/timetable");
  const slot = liveSlotsOn({ classes: [{ id: "cl", name: "A-Levels (AS)", createdAt: "" }], subjects: [{ id: "eco", name: "Economics", createdAt: "" }] }, "2026-12-08")[0];
  is("there is an AS Economics class on Tuesday", !!slot, true);
  if (slot) {
    t.class_links = [{ on_date: slot.date, class_id: "cl", subject_id: "eco", recording_url: "https://drive.google.com/x" }];
    t.class_joins = [{ student_id: "bilal", on_date: slot.date, class_id: "cl", subject_id: "eco" }];
    await run(t, "09 14:30");
    is("Zoya missed Tuesday's class: in the message", only("zoya")[0]?.includes("Tuesday\u2019s Economics recording is open till"), true);
    console.log("     ", only("zoya")[0]);
    is("Bilal was there: nothing", only("bilal").length, 0);
    is("logged as told, so it isn't sent again", t.notify_log.some((r) => r.student_id === "zoya" && r.ref === `missed:${slotKey(slot)}`), true);
    await run(t, "10 14:30");
    is("the next day it isn't repeated", !!only("zoya")[0]?.includes("recording is open"), false);
  }

  console.error = realError;
  console.log(bad ? `${bad} BAD` : "All good");
  process.exit(bad ? 1 : 0);
}
void main();
