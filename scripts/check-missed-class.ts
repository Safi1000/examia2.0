/**
 * Checks who counts as having missed a class, how long the recording stays
 * open to them, and what Home and the reminder say. Run from site/:
 *   JITI_ALIAS="{\"@/\":\"$PWD/\"}" npx jiti ./scripts/check-missed-class.ts < /dev/null
 */
import { missedCloses, missedDates, missedOf, wasMissed } from "@/lib/missed-class";
import { anyoneMissed, heldForMissed } from "@/lib/missed-class-server";
import { cleanAccess, emptyAccess, openUntil } from "@/lib/recording-access";
import { comingTestRows, missedClassRows } from "@/lib/home-rows";
import { missedClassCopy } from "@/lib/notify-copy";
import type { DaySlot } from "@/lib/timetable";
import type { Test } from "@/types";

const T = (d: string) => +new Date(`2026-12-${d}:00+05:00`);
const HOUR = 3_600_000;
let bad = 0;
const is = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) bad++;
  console.log(ok ? "ok  " : "BAD ", name, ok ? "" : `| got ${JSON.stringify(got)} wanted ${JSON.stringify(want)}`);
};
const slot = (day: string, subjectId: string, start = "17:30", end = "18:10") => ({ date: `2026-12-${day}`, classId: "O", subjectId, subject: subjectId, startMs: T(`${day}T${start}`), endMs: T(`${day}T${end}`) }) as unknown as DaySlot;
const who = (joined: string[] = [], present: string[] = []) => ({ joined: new Set(joined), present: new Set(present), since: 0 });
const eco = slot("08", "eco"), acc = slot("08", "acc", "18:50", "19:30");

is("joined it", wasMissed(eco, who(["2026-12-08|O|eco"])), false);
is("no join, no register", wasMissed(eco, who()), true);
is("no join, marked present by hand", wasMissed(eco, who([], ["O|2026-12-08"])), false);
is("no join, whole school present", wasMissed(eco, who([], ["|2026-12-08"])), false);
is("came to economics, not accounting", wasMissed(acc, who(["2026-12-08|O|eco"], ["O|2026-12-08"])), true);
is("present at another level only", wasMissed(eco, who(["2026-12-08|AS|eco"], ["AS|2026-12-08"])), true);

const now = T("09T15:00");
is("both missed, newest first", missedOf([eco, acc], who(), now).map((s) => s.subjectId), ["acc", "eco"]);
is("still running is not missed", missedOf([slot("09", "eco", "14:45", "15:25")], who(), now).length, 0);
is("from before they joined", missedOf([eco], { ...who(), since: T("08T20:00") }, now).length, 0);
is("gone after a week", missedOf([eco], who(), eco.endMs + 7 * 24 * HOUR).length, 0);
is("there just before a week", missedOf([eco], who(), eco.endMs + 7 * 24 * HOUR - 1).length, 1);
is("a week of dates and today", [missedDates(now).length, missedDates(now)[0], missedDates(now)[7]], [8, "2026-12-02", "2026-12-09"]);

// The file really being open.
const key = "2026-12-08|O|eco", until = missedCloses(eco.endMs);
const held = { ...emptyAccess(), shared: { [key]: { f: "x", until } } };
is("open in its own 48 hours", heldForMissed(emptyAccess(), eco, eco.endMs + 47 * HOUR), true);
is("not held after 48 hours", heldForMissed(emptyAccess(), eco, eco.endMs + 50 * HOUR), false);
is("held after 48 hours", heldForMissed(held, eco, eco.endMs + 50 * HOUR), true);
is("closed by hand beats it", heldForMissed({ ...held, overrides: { [key]: 0 } }, eco, eco.endMs + HOUR), false);
is("the hold survives a save", cleanAccess(JSON.parse(JSON.stringify(held))).shared[key], { f: "x", until });
is("an override opens it for that student", openUntil(key, "2026-12-08", 0, { catchUpUntil: null, upTo: null, overrides: { [key]: until }, hidden: [] }, eco.endMs + 50 * HOUR), until);

// Home.
const rec = (key: string, date: string, subject: string, endMs: number) => ({ key, date, subject, closesAt: missedCloses(endMs) });
const five = ["03", "04", "07", "08", "08"].map((d, i) => rec(`k${i}`, `2026-12-${d}`, i === 4 ? "Business Studies" : "Economics", T(`${d}T18:10`) + i));
is("one missed", missedClassRows([five[3]], now).map((r) => r.title), ["You missed Economics yesterday"]);
is("older ones say the day", missedClassRows([five[0]], now).map((r) => r.title), ["You missed Economics on Thursday"]);
is("three show in full", missedClassRows(five.slice(0, 3), now).length, 3);
is("five: two soonest to close and a line", missedClassRows(five, now).map((r) => r.title), ["You missed Economics on Thursday", "You missed Economics on Friday", "3 more classes to catch up on"]);
const test = (id: string, opens: string, closes: string, uploadMinutes = 10) => ({ id, title: id, opensAt: new Date(T(opens)).toISOString(), closesAt: new Date(T(closes)).toISOString(), durationMinutes: 45, uploadMinutes, questions: [] }) as unknown as Test;
is("test tomorrow", comingTestRows([test("a", "10T17:00", "10T21:00")], now)[0]?.meta, "Opens tomorrow, 5:00 PM. Start by 8:05 PM.");
is("closes another day", comingTestRows([test("a", "10T17:00", "11T21:00")], now)[0]?.meta, "Opens tomorrow, 5:00 PM. Start by Friday, 8:05 PM.");
is("no slack", comingTestRows([test("a", "10T17:00", "10T18:00")], now)[0]?.meta, "Opens tomorrow, 5:00 PM. Be ready when it opens.");
is("three days off is not shown", comingTestRows([test("a", "12T17:00", "12T21:00")], now).length, 0);
is("already open is not here", comingTestRows([test("a", "09T14:00", "09T21:00")], now).length, 0);

// The closing job's question, with a pretend database.
const table = (rows: Record<string, Record<string, unknown>[]>) => ({ from: (t: string) => { const q = { select: () => q, eq: () => q, neq: () => q, then: (f: (v: unknown) => unknown) => Promise.resolve({ data: rows[t] ?? [], error: null }).then(f) }; return q; } }) as never;
const join = (student_id: string, subject_id: string) => ({ student_id, on_date: "2026-12-08", class_id: "O", subject_id });
void (async () => {
  is("everyone came", await anyoneMissed(table({ class_joins: [join("a", "eco"), join("b", "eco")] }), eco, ["a", "b"]), false);
  is("one did not", await anyoneMissed(table({ class_joins: [join("a", "eco")] }), eco, ["a", "b"]), true);
  is("the other was marked by hand", await anyoneMissed(table({ class_joins: [join("a", "eco")], attendance_days: [{ student_id: "b", on_date: "2026-12-08", class_id: "O" }] }), eco, ["a", "b"]), false);
  is("nobody sits it", await anyoneMissed(table({}), eco, []), false);
  console.log();
  for (const c of [missedClassCopy(["Economics"], "Tuesday", "Tue 15 Dec, 6:10 pm"), missedClassCopy(["Economics", "Business", "Accounting"], "Tuesday", "Tue 15 Dec, 6:10 pm")]) console.log(`${c.title}\n   ${c.body}`);
  console.log(bad ? `\n${bad} BAD` : "\nAll good");
  process.exit(bad ? 1 : 0);
})();
