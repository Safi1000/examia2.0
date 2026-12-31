/**
 * Checks that the class times on the public pages match the timetable saved in
 * the portal, that weeks off really are off, that the booking form only offers
 * classes that happen, and that no public page types class days or times of its
 * own that the timetable does not have.
 * Run: node scripts/check-public-times.mjs   (reads the live, public /api/schedule)
 */
import { createJiti } from "jiti";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const jiti = createJiti(import.meta.url, { alias: { "@/": `${root}/` } });
const T = await jiti.import(`${root}/lib/timetable.ts`);
let bad = 0;
const say = (ok, line) => {
  if (!ok) bad++;
  console.log(`${ok ? "OK  " : "FIX "} ${line}`);
};

// Weeks off, checked on a sample database.
const db = { classes: [{ id: "a", name: "A Levels (AS)" }, { id: "b", name: "A Levels (A2)" }, { id: "c", name: "IGCSE/OLevels" }], subjects: [{ id: "e", name: "Economics" }, { id: "s", name: "Business Studies" }, { id: "k", name: "Accounting" }] };
T.setSchedule(T.cleanSchedule({ ...T.DEFAULT_SCHEDULE, exceptions: [{ date: "2026-12-30", level: "AS", subject: "Economics", start: "12:00", end: "12:40" }] }));
say(T.liveSlotsOn(db, "2026-12-24").length === 8, "Thu 24 Dec: all 8 classes on");
say(T.liveSlotsOn(db, "2026-12-28").length === 0, "Mon 28 Dec: no classes in the break");
say(T.liveSlotsOn(db, "2026-12-31").length === 0, "Thu 31 Dec: no classes in the break");
say(T.liveSlotsOn(db, "2026-12-30").map((s) => `${s.level} ${s.subject} ${s.start}`).join() === "AS Economics 12:00", "a class moved to a day in the break still runs");
say(T.liveSlotsOn(db, "2027-01-04").length === 8, "Mon 4 Jan: classes back");
{
  // The Classes page, "Put this class back on" inside the break, then cancelled again, saved the way the server saves it.
  const off = T.slotsOn(db, "2026-12-29").find((s) => s.level === "A2" && s.subject === "Economics");
  const save = (s, change) => T.cleanSchedule(JSON.parse(JSON.stringify(T.applyDayChange(s, { date: "2026-12-29", level: "A2", subject: "Economics", change }, "2026-12-25"))));
  const on = save(T.cleanSchedule(T.DEFAULT_SCHEDULE), { extra: true, start: off.start, end: off.end });
  T.setSchedule(on);
  const now = T.liveSlotsOn(db, "2026-12-29").map((s) => `${s.level} ${s.subject} ${s.start} ${s.end}`).join();
  T.setSchedule(save(on, { cancelled: true }));
  say(T.inBreak("2026-12-29") && !T.inBreak("2027-01-04") && off.cancelled && now === `A2 Economics ${off.start} ${off.end}` && !T.liveSlotsOn(db, "2026-12-29").length, "a class put back on in the break runs at its usual time, and can be cancelled again");
  T.setSchedule(T.cleanSchedule(T.DEFAULT_SCHEDULE));
}

// The week in words.
const base = T.DEFAULT_SCHEDULE;
const daysOf = (days) => T.classDaysWords({ ...base, days });
say(daysOf([1, 2, 3, 4]) === "Monday to Thursday" && daysOf([4, 1, 2]) === "Monday, Tuesday and Thursday" && daysOf([0, 6]) === "Saturday and Sunday" && daysOf([2]) === "Tuesday" && daysOf([]) === "", "class days read well in words, in a row or not");
say(T.daysAWeekWords({ ...base, days: [1, 2, 3, 4] }) === "four days a week" && T.daysAWeekWords({ ...base, days: [1] }) === "one day a week", "days a week read well in words");
say(T.timeWords("15:00") === "3 pm" && T.timeWords("15:40") === "3:40 pm" && T.timeWords("12:00") === "12 pm" && T.timeWords("09:05") === "9:05 am", "times read well in words");
for (const level of ["A2", "O", "AS"]) say(T.levelBlocks().some((b) => b.level === level), `${T.LEVEL_LABEL[level]} has at least one weekly class (the Gulf, Malaysia and Indonesia pages name its hours)`);

// The booking form, on made up timetables and a made up clock.
const B = await jiti.import(`${root}/lib/booking.ts`);
const pk = (ymd, hhmm) => new Date(`${ymd}T${hhmm}:00+05:00`);
const keys = (s, now, level, subjects) => B.upcomingDays(s, now, level, subjects).map((d) => d.key.slice(5)).join(" ");
const week = (exceptions = []) => B.readSchedule({ termStarts: "2026-11-02", days: [1, 2, 3, 4], slots: base.slots, exceptions });
const xmas = pk("2026-12-25", "03:00");
say(keys(week(), xmas, "AS Level", ["Economics"]) === "01-04 01-05 01-06 01-07", "form, 25 Dec: nothing in the break and no Friday, first day is Mon 4 Jan");
say(keys(B.BUILT_IN, xmas, "AS Level", ["Economics"]) === "01-04 01-05 01-06 01-07", "form with no internet: the built in week keeps the break off too");
say(keys(week(), xmas, null, []) === "01-04 01-05 01-06 01-07", "form before anything is picked: class days only");
say(keys(week([{ date: "2027-01-05", level: "AS", subject: "Economics", cancelled: true }]), xmas, "AS Level", ["Economics"]) === "01-04 01-06 01-07", "form: a cancelled class is not offered");
say(keys(week([{ date: "2027-01-05", level: "AS", subject: "Economics", cancelled: true }]), xmas, "AS Level", ["Business"]) === "01-04 01-05 01-06 01-07", "form: the other class that day still is");
say(keys(week([{ date: "2027-01-05", level: "AS", subject: "Economics", cancelled: true }]), xmas, "AS Level", ["Business", "Economics"]) === "01-04 01-06 01-07", "form: with two subjects, only days with both");
const twice = B.readSchedule({ termStarts: "2026-11-02", days: [1, 2, 3, 4], slots: [...base.slots, { level: "AS", subject: "Economics", start: "21:00", end: "21:40" }], exceptions: [{ date: "2027-01-05", level: "AS", subject: "Business", cancelled: true }] });
say(keys(twice, xmas, "AS Level", ["Business", "Economics"]) === "01-04 01-06 01-07", "form: two classes of one subject never stand in for the other one");
say(keys(week(), pk("2027-01-31", "23:59"), "AS Level", ["Economics"]).startsWith("02-01 02-02"), "form: the last minute of a month rolls into the next one");
const apart = B.readSchedule({ termStarts: "2026-11-02", days: [1, 2, 3, 4], slots: [{ level: "AS", subject: "Economics", start: "19:00", end: "19:40", days: [1] }, { level: "AS", subject: "Business", start: "19:40", end: "20:20", days: [2] }], exceptions: [] });
say(keys(apart, xmas, "AS Level", ["Business", "Economics"]) === "" && keys(apart, xmas, "AS Level", ["Business"]) === "01-05", "form: subjects on different days offer no shared day, and each its own day alone");
const moved = week([{ date: "2027-01-05", level: "A2", subject: "Business", start: "10:00", end: "10:40" }]);
say(B.trialClasses(moved, "A2 Level", ["Business"], "2027-01-05").map((c) => `${c.start} ${c.end}`).join() === "10:00 10:40", "form: a moved class shows its new time");
const extra = week([{ date: "2027-01-02", level: "O", subject: "Accounting", start: "17:00", end: "17:40", extra: true }]);
say(keys(extra, xmas, "O Level / IGCSE", ["Accounting"]) === "01-02", "form: an extra class on a Saturday is offered");
say(keys(week(), pk("2027-01-05", "19:10"), "AS Level", ["Economics"]).startsWith("01-06"), "form: a class that has started is not offered");
say(!keys(week(), pk("2027-01-05", "18:00"), "AS Level", ["Economics"]).includes("01-05"), "form: nor one about to start");
say(keys(week(), pk("2027-01-05", "00:30"), "AS Level", ["Economics"]).startsWith("01-05"), "form: today's evening class is still offered just after midnight");
say(B.subjectsWithNoClass(week(), "O Level / IGCSE", ["Accounting", "Business"], xmas).join() === "Accounting" && keys(week(), xmas, "O Level / IGCSE", ["Accounting"]) === "", "form: IGCSE / O Level Accounting offers no day and is named as having no class");
say(!B.subjectsWithNoClass(extra, "O Level / IGCSE", ["Accounting"], xmas).length && !B.subjectsWithNoClass(week(), "AS Level", ["Accounting"], xmas).length, "form: a subject with a class is never named so");
say([null, "", {}, { days: [] }, { termStarts: "2026-11-02", days: [1], slots: [], exceptions: [] }].every((v) => B.readSchedule(v) === null), "form: an empty or broken answer from the server is refused, so the built in week is used");
const link = decodeURIComponent(B.bookingLink({ subjects: ["Economics"], level: "AS Level", day: B.upcomingDays(week(), xmas, "AS Level", ["Economics"])[0], classes: B.trialClasses(week(), "AS Level", ["Economics"], "2027-01-04"), who: "Student", board: "Cambridge" }));
say(link.includes("Class day: Mon 4 Jan. Economics at 7:00 pm"), "form: the WhatsApp message carries the real day and time");

// Nothing public types its own class days or times. Words from the timetable
// (classDaysWords, classHours, weeklyTime) never appear here, so any day or
// time found is typed by hand and must match.
// lib/next-start.ts holds the one class that is not in the timetable yet, with its own dates from Hamza.
const SKIP = /^(app\/(\((student|admin)\)|api)|components\/(admin|student|board|demo)|lib\/(data|groundwork-worlds|next-start\.ts))(\/|$)/;
const files = ["app", "components", "lib", "content"].flatMap((dir) =>
  readdirSync(path.join(root, dir), { recursive: true }).map((f) => `${dir}/${String(f)}`).filter((f) => /\.(tsx?|mdx?)$/.test(f) && !SKIP.test(f)),
);
const right = T.classDaysWords();
const count = T.daysAWeekWords().split(" ")[0];
const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
/** Every class start and end, on each clock the pages use: Pakistan, the Gulf, India, Bangladesh, Indonesia, Malaysia. */
const real = new Set(base.slots.flatMap((s) => [s.start, s.end]).flatMap((t) => [0, -60, -120, 30, 60, 120, 180, 240].map((d) => (mins(t) + d + 1440) % 1440)));
const DAYS = /\b(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day to (Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day\b|\bMon(day)?\s*(to|-)\s*Fri(day)?\b/g;
const CLASSY = /\b(class|classes|teach|lessons?|block)\b/i;
/** School weeks and school hours, not mine. */
const THEIRS = /school week (here )?runs Sunday to Thursday|official (working )?week is Sunday to Thursday|week runs Sunday to Thursday|run (four days, )?(Sunday|Monday) to Thursday|work Sunday to Thursday|work four days, Monday to Thursday|finish by 11:30 am on Fridays|Friday to Sunday/g;
const wrong = [];
for (const f of files) {
  const lines = readFileSync(path.join(root, f), "utf8").split("\n");
  lines.forEach((raw, i) => {
    // On a page, a line break before {…} is not a space: the words would run together ("UAE time,Monday to Thursday").
    if (/^\s*\{(classDaysWords|daysAWeekWords|classHours|noClassLine|nextClassWords|DAYS)\b/.test(raw) && /[\w,.:;]$/.test(lines[i - 1] ?? ""))
      wrong.push(`${f} line ${i + 1}: needs {" "} at the end of the line above, or the words run together`);
    if (/^\s*(\*|\/\/|\/\*)/.test(raw)) return;
    const l = raw.replace(THEIRS, "");
    const tell = (why) => wrong.push(`${f} line ${i + 1}: ${why}`);
    for (const m of l.matchAll(DAYS)) if (m[0] !== right) tell(`says "${m[0]}"`);
    const n = l.match(/\b(two|three|four|five|six|seven|[2-7]) (class )?days a week\b/i);
    if (n && CLASSY.test(l) && n[1].toLowerCase() !== count) tell(`says "${n[0]}"`);
    if (!T.classDays().includes(5) && /\bFriday('s|&apos;s)? class\b|class on Fridays?\b(?! \d)/i.test(l.replace(/no class on Fridays?|Is there a class on Friday/gi, ""))) tell("names a Friday class");
    if (!CLASSY.test(l) || /^lib\/(push|automation|recording|class-|missed|notify|attention|portal|exam-eve|last-start|focus|reminders|time|timetable|home|homework|outgoing)/.test(f)) return;
    for (const m of l.matchAll(/\b(\d{1,2})(?::(\d\d))?(?: to (\d{1,2})(?::(\d\d))?)? ?(am|pm)\b/gi)) {
      const at = (h, mm) => ((Number(h) % 12) + (m[5].toLowerCase() === "pm" ? 12 : 0)) * 60 + Number(mm ?? 0);
      if (!real.has(at(m[1], m[2])) || (m[3] && !real.has(at(m[3], m[4])))) tell(`types a class time that is not in the timetable: "${m[0]}"`);
    }
  });
}
for (const w of wrong) say(false, w);
if (!wrong.length) say(true, `${files.length} public files: no typed class day or time that the timetable does not have`);
say(right === "Monday to Thursday", "class days are still Monday to Thursday (if not, reread lib/gulf-pages.ts and app/online-classes/gulf: their lines about Friday being free are written by hand)");

const live = await fetch("https://www.hamzateaches.com/api/schedule", { signal: AbortSignal.timeout(15000) }).then((r) => r.json()).catch(() => null);
if (!live) console.log("LOOK  could not read the live timetable just now, so the times were not compared");
else {
  const line = (s) => `${s.level} ${s.subject} ${s.start} to ${s.end}${s.days ? ` on ${s.days}` : ""}`;
  const a = live.slots.map(line).sort();
  const b = T.DEFAULT_SCHEDULE.slots.map(line).sort();
  say(JSON.stringify(live.days) === JSON.stringify(T.DEFAULT_SCHEDULE.days), `class days match (portal ${live.days}, public pages ${T.DEFAULT_SCHEDULE.days})`);
  for (const x of a.filter((y) => !b.includes(y))) say(false, `in the portal, not on the public pages: ${x}`);
  for (const x of b.filter((y) => !a.includes(y))) say(false, `on the public pages, not in the portal: ${x}`);
  if (JSON.stringify(a) === JSON.stringify(b)) say(true, `all ${a.length} class times match`);
}
process.exit(bad ? 1 : 0);
