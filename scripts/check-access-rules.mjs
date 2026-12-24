/**
 * Checks the live class and recording switch rules (lib/recording-access.ts).
 * Run: node --experimental-strip-types scripts/check-access-rules.mjs
 * Pure rules only: no network, no database.
 */
import { GROUP_DEFAULT, cleanAccess, emptyAccess, liveOn, openUntil, recOff, studentHold, studentView, tidyStudent, viewOf } from "../lib/recording-access.ts";

let failed = 0;
let ran = 0;
function eq(name, got, want) {
  ran++;
  if (JSON.stringify(got) !== JSON.stringify(want)) {
    failed++;
    console.log(`FAIL  ${name}\n      got  ${JSON.stringify(got)}\n      want ${JSON.stringify(want)}`);
  }
}
const now = 1_800_000_000_000;
const run = (endsAt) => ({ startedAt: now - 1000, endsAt, upTo: "2026-12-09", keys: ["2026-12-01|c|s"], todo: [], failed: {} });

// ---- Defaults -------------------------------------------------------------------
eq("default group: live off, recordings on", GROUP_DEFAULT, { live: false, rec: true });
eq("a new file carries the default group", emptyAccess().group, { live: false, rec: true });
eq("an old saved file with no group gets the default", cleanAccess({ v: 1, students: {} }).group, { live: false, rec: true });
eq("a null file is safe", cleanAccess(null).group, { live: false, rec: true });
eq("a broken group is safe", cleanAccess({ group: "x" }).group, { live: false, rec: true });
eq("a saved group is kept", cleanAccess({ group: { live: true, rec: false } }).group, { live: true, rec: false });

// ---- Every combination of the live rule ---------------------------------------------
for (const inPerson of [true, false])
  for (const groupLive of [true, false])
    for (const own of [undefined, true, false]) {
      const want = own !== undefined ? own : inPerson ? groupLive : true;
      eq(`live: inPerson=${inPerson} group=${groupLive} own=${own}`, liveOn(own === undefined ? undefined : { live: own }, inPerson, { live: groupLive, rec: true }), want);
    }

// ---- Every combination of the recordings rule ----------------------------------------
for (const inPerson of [true, false])
  for (const groupRec of [true, false])
    for (const own of ["none", "off", "recOn"]) {
      const s = own === "none" ? undefined : own === "off" ? { off: true } : { recOn: true };
      const want = own === "off" ? true : own === "recOn" ? false : inPerson ? !groupRec : false;
      eq(`recordings off: inPerson=${inPerson} group=${groupRec} own=${own}`, recOff(s, inPerson, { live: false, rec: groupRec }), want);
    }
eq("off beats recOn if both were ever saved", recOff({ off: true, recOn: true }, true, { live: false, rec: true }), true);

// ---- An online student is never touched by the group -------------------------------
const a = { ...emptyAccess(), group: { live: false, rec: false } };
eq("online student, group all off: still live", studentView(a, "online", now, false).live, true);
eq("online student, group all off: recordings still on", studentView(a, "online", now, false).off, false);
eq("in person student, group all off: no live", studentView(a, "phys", now, true).live, false);
eq("in person student, group all off: no recordings", studentView(a, "phys", now, true).off, true);
eq("studentView with no in person flag treats them as online", studentView(a, "x", now).live, true);

// ---- Own switches win ------------------------------------------------------------------
a.students.phys = { live: true, recOn: true };
eq("in person with own live on", studentView(a, "phys", now, true).live, true);
eq("in person with own recordings on", studentView(a, "phys", now, true).off, false);
a.students.online = { live: false, off: true };
eq("online with own live off", studentView(a, "online", now, false).live, false);
eq("online with own recordings off", studentView(a, "online", now, false).off, true);

// ---- Saving and tidying ------------------------------------------------------------------
const round = cleanAccess(JSON.parse(JSON.stringify(a)));
eq("own switches survive a save and load", round.students, { phys: { recOn: true, live: true }, online: { off: true, live: false } });
const t = emptyAccess();
tidyStudent(t, "x", {});
eq("an entry that says nothing is dropped", t.students, {});
tidyStudent(t, "x", { live: false });
eq("live off alone is kept", t.students, { x: { live: false } });
tidyStudent(t, "y", { live: true });
eq("live on alone is kept (an in person exception)", t.students.y, { live: true });
tidyStudent(t, "z", { recOn: true });
eq("recordings on by name alone is kept", t.students.z, { recOn: true });
eq("cleanAccess keeps a live only entry", cleanAccess({ students: { q: { live: false } } }).students, { q: { live: false } });
eq("cleanAccess drops junk values", cleanAccess({ students: { q: { live: "yes", off: 1, recOn: "x" } } }).students, {});
eq("cleanAccess keeps a run next to switches", Object.keys(cleanAccess({ students: { q: { live: true, run: run(now + 5000) } } }).students.q).sort(), ["live", "run"]);

// ---- Recordings actually close and open ----------------------------------------------------
const key = "2026-12-01|c|s";
const base = { ...emptyAccess(), catchUp: { startedAt: now - 1, endsAt: now + 10_000, upTo: "2026-12-09", total: 1, todo: [], failed: {} } };
const viewFor = (f, id, inPerson) => ({ ...viewOf(f, now), ...studentView(f, id, now, inPerson) });
eq("catch up opens an old recording for an online student", openUntil(key, "2026-12-01", 0, viewFor(base, "o", false), now) > now, true);
eq("catch up opens it for an in person student while group recordings are on", openUntil(key, "2026-12-01", 0, viewFor(base, "p", true), now) > now, true);
const recOffAll = { ...base, group: { live: false, rec: false } };
eq("group recordings off: in person student sees none, even in a catch up", openUntil(key, "2026-12-01", 0, viewFor(recOffAll, "p", true), now), 0);
eq("group recordings off: online student still sees it", openUntil(key, "2026-12-01", 0, viewFor(recOffAll, "o", false), now) > now, true);
const oneOn = { ...recOffAll, students: { p: { recOn: true } } };
eq("group recordings off, one student on by name: they see it", openUntil(key, "2026-12-01", 0, viewFor(oneOn, "p", true), now) > now, true);
const ownRun = { ...emptyAccess(), group: { live: false, rec: false }, students: { p: { recOn: true, run: run(now + 9000) } } };
eq("their own past recordings run works while the group is off", openUntil(key, "2026-12-01", 0, viewFor(ownRun, "p", true), now), now + 9000);
eq("a normal 2 day window is closed for a switched off student", openUntil(key, "2026-12-08", now + 5000, viewFor(recOffAll, "p", true), now), 0);

// ---- Only the last few days ------------------------------------------------------------------
const old = "2026-12-01|c|s";
const fresh = "2026-12-08|c|s";
const few = { from: "2026-12-06", skip: [old] };
const fewRun = cleanAccess(JSON.parse(JSON.stringify({ ...emptyAccess(), students: { o: { recOn: true, run: { ...run(now + 9000), ...few, keys: [fresh] } } } })));
eq("the reach survives a save and load", [fewRun.students.o.run.from, fewRun.students.o.run.skip], [few.from, few.skip]);
eq("last few days: a recent class opens for that student", openUntil(fresh, "2026-12-08", 0, viewFor(fewRun, "o", false), now), now + 9000);
eq("last few days: an older class stays closed for them", openUntil(old, "2026-12-01", 0, viewFor(fewRun, "o", false), now), 0);
eq("last few days: nobody else gets the recent class", openUntil(fresh, "2026-12-08", 0, viewFor(fewRun, "x", false), now), 0);
eq("last few days: the phone app is told to hide the older class", viewFor(fewRun, "o", false).own.hidden, [old]);
eq("last few days: only the covered video is held open in Drive", [studentHold(fewRun, fresh, now), studentHold(fewRun, old, now)], [now + 9000, 0]);
const fewAll = cleanAccess(JSON.parse(JSON.stringify({ ...base, catchUp: { ...base.catchUp, ...few } })));
eq("for everyone, last few days: recent opens, older stays closed", [openUntil(fresh, "2026-12-08", 0, viewFor(fewAll, "o", false), now) > now, openUntil(old, "2026-12-01", 0, viewFor(fewAll, "o", false), now)], [true, 0]);
eq("for everyone, last few days: the phone app is told to hide the older class", viewFor(fewAll, "o", false).hidden, [old]);
eq("a window saved before this change still covers everything", openUntil(old, "2026-12-01", 0, viewFor(ownRun, "p", true), now), now + 9000);

console.log(failed ? `\n${failed} of ${ran} FAILED` : `OK    ${ran} access rule checks passed`);
process.exit(failed ? 1 : 0);
