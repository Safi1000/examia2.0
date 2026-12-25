/**
 * Checks the class chapter rules (lib/class-chapters.ts): carry on, chapter
 * starts, notes switches (forward only, undo), one-off classes, class numbers.
 * Run: node scripts/check-class-chapters.mjs
 * Pure rules only: no network, no database.
 */
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const jiti = createJiti(import.meta.url, { alias: { "@/": `${root}/` } });
const C = await jiti.import(`${root}/lib/class-chapters.ts`);

let pass = 0;
let fail = 0;
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++;
  else {
    fail++;
    console.log(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`);
  }
};

const E = "as-economics";
// Known start: AS Economics 3.2 from 2026-12-09.
let f = C.emptyChapters();
eq("known start applies on its day", C.chapterAt(f, E, "2026-12-09"), "3.2");
eq("known start carries on", C.chapterAt(f, E, "2026-12-20"), "3.2");
eq("before any start: not known", C.chapterAt(f, E, "2026-12-01"), null);
eq("book with no known start", C.chapterAt(f, "igcse-economics", "2026-12-09"), null);

// Tap: next chapter from a day.
C.setStart(f, E, "2026-12-14", "3.3");
eq("tap start", C.chapterAt(f, E, "2026-12-14"), "3.3");
eq("day before tap keeps old", C.chapterAt(f, E, "2026-12-13"), "3.2");
// Setting what it already carries removes the start.
C.setStart(f, E, "2026-12-14", "3.2");
eq("same as carried removes start", f.starts[E] ?? [], []);
eq("after removal carries known", C.chapterAt(f, E, "2026-12-14"), "3.2");

// Notes switch: forward only.
f = C.emptyChapters();
let moved = C.notesOn(f, "2026-12-10", [{ bookKey: E, ch: "3.1", note: "n-old" }]);
eq("notes behind: no move", moved, []);
eq("notes behind: chapter same", C.chapterAt(f, E, "2026-12-10"), "3.2");
moved = C.notesOn(f, "2026-12-10", [{ bookKey: E, ch: "3.2", note: "n-same" }]);
eq("notes on current: no move", moved, []);
moved = C.notesOn(f, "2026-12-11", [
  { bookKey: E, ch: "4.2", note: "n-far" },
  { bookKey: E, ch: "3.3", note: "n-next" },
]);
eq("several ahead: nearest wins", moved, [{ bookKey: E, ch: "3.3" }]);
eq("moved from that day", C.chapterAt(f, E, "2026-12-11"), "3.3");
eq("day before unchanged", C.chapterAt(f, E, "2026-12-10"), "3.2");
moved = C.notesOn(f, "2026-12-11", [{ bookKey: "igcse-economics", ch: "2.1", note: "n-ig" }]);
eq("unknown book: no guess", moved, []);
// Undo: hiding that note takes the start back.
eq("hide takes back", C.notesOff(f, ["n-next"]), true);
eq("after hide", C.chapterAt(f, E, "2026-12-11"), "3.2");
eq("hide of unrelated note: nothing", C.notesOff(f, ["n-x"]), false);
// A tap is never taken back by hiding notes.
C.setStart(f, E, "2026-12-15", "3.3", "tap");
C.notesOff(f, ["n-next"]);
eq("tap survives a hide", C.chapterAt(f, E, "2026-12-15"), "3.3");

// One class on its own.
f = C.emptyChapters();
const key = "2026-12-10|cls|sub";
f.one[key] = C.REVISION;
eq("one-off wins", C.chapterOfClass(f, E, key, "2026-12-10"), { ch: "rev", own: true });
eq("other class carries", C.chapterOfClass(f, E, "2026-12-11|cls|sub", "2026-12-11"), { ch: "3.2", own: false });

// Students' view and class numbers.
f = C.emptyChapters();
C.setStart(f, E, "2026-12-12", "3.3");
f.one["2026-12-11|c|s"] = C.REVISION;
const v = C.chaptersView(f, [{ classId: "c", subjectId: "s", level: "AS", subject: "Economics" }]);
const rows = ["2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-14", "2026-12-01"].map((d) => ({ key: `${d}|c|s`, date: d, classId: "c", subjectId: "s" }));
const n = C.chapterRows(rows, v);
eq("before known: no chapter", n.get("2026-12-01|c|s"), null);
eq("class 1 of 3.2", [n.get("2026-12-09|c|s").label.ch, n.get("2026-12-09|c|s").n], ["3.2", 1]);
eq("class 2 of 3.2", [n.get("2026-12-10|c|s").label.ch, n.get("2026-12-10|c|s").n], ["3.2", 2]);
eq("revision class", n.get("2026-12-11|c|s").label.ch, "rev");
eq("class 1 of 3.3", [n.get("2026-12-12|c|s").label.ch, n.get("2026-12-12|c|s").n], ["3.3", 1]);
eq("class 2 of 3.3", [n.get("2026-12-14|c|s").label.ch, n.get("2026-12-14|c|s").n], ["3.3", 2]);
eq("labelAt agrees", C.labelAt(v, rows[4]).ch, "3.3");
eq("view carries names", v.starts["c|s"].at(-1).name, "Addressing income and wealth inequality");

// A bad file never breaks anything.
eq("clean junk", C.cleanChapters({ starts: { "as-economics": [{ d: "x", ch: "3.2" }, { d: "2026-12-01", ch: "rev" }], nope: [] }, one: { bad: "3.1", "2026-12-01|a|b": "zz" } }), C.emptyChapters());
eq("clean keeps good", C.cleanChapters({ starts: { "as-economics": [{ d: "2026-12-01", ch: "3.1", by: "tap" }] }, one: { "2026-12-01|a|b": "rev" } }), {
  v: 1,
  starts: { "as-economics": [{ d: "2026-12-01", ch: "3.1", by: "tap" }] },
  one: { "2026-12-01|a|b": "rev" },
});

// Sorting a whole class in one go.
{
  const k = (d) => `${d}|c1|s1`;
  const g = C.emptyChapters();
  g.one[k("2026-12-02")] = "2.1"; // an old one off setting for a class in the list
  g.one["2026-12-02|c9|s9"] = "2.1"; // another class: never touched
  g.starts[E] = [{ d: "2026-11-03", ch: "9.9", by: "tap" }, { d: "2027-01-05", ch: "4.1", by: "tap" }];
  C.sortBook(
    g,
    E,
    [
      { key: k("2026-12-10"), ch: "3.3" },
      { key: k("2026-11-02"), ch: null },
      { key: k("2026-11-03"), ch: "3.1" },
      { key: k("2026-11-04"), ch: "3.1" },
      { key: k("2026-12-02"), ch: "rev" },
      { key: k("2026-12-03"), ch: "3.1" },
      { key: k("2026-12-09"), ch: "3.2" },
      { key: k("2026-12-11"), ch: null },
    ],
    "2026-12-26",
  );
  eq("sorted: starts only where the chapter changes, later starts kept", g.starts[E].map((s) => [s.d, s.ch]), [["2026-11-03", "3.1"], ["2026-12-09", "3.2"], ["2026-12-10", "3.3"], ["2027-01-05", "4.1"]]);
  eq("sorted: before the first chapter stays unsorted", C.chapterAt(g, E, "2026-11-02"), null);
  eq("sorted: revision class on its own", C.chapterOfClass(g, E, k("2026-12-02"), "2026-12-02"), { ch: "rev", own: true });
  eq("sorted: old one off setting is replaced", C.chapterOfClass(g, E, k("2026-12-03"), "2026-12-03"), { ch: "3.1", own: false });
  eq("sorted: other classes untouched", g.one["2026-12-02|c9|s9"], "2.1");
  eq("sorted: an empty one carries on", C.chapterAt(g, E, "2026-12-11"), "3.3");
  eq("sorted: the built in start no longer counts", C.startsFor(g, E).some((s) => s.ch === "3.2" && s.d !== "2026-12-09"), false);
  eq("sorted: day is remembered", g.ok, { [E]: "2026-12-26" });
  eq("students: closed until the switch is on", C.chaptersOpenTo(g, E), false);
  g.show = true;
  eq("students: open once sorted and switched on", C.chaptersOpenTo(g, E), true);
  eq("students: a class not sorted stays closed", C.chaptersOpenTo(g, "as-business"), false);
  const pairs = [
    { classId: "c1", subjectId: "s1", level: "AS", subject: "Economics" },
    { classId: "c1", subjectId: "s2", level: "AS", subject: "Business" },
  ];
  eq("students: view holds only sorted classes", Object.keys(C.studentChaptersView(g, pairs).starts), ["c1|s1"]);
  const told = C.taughtSoFar(g);
  eq("what each class covered: sorted, in order, with names", [told[E].sorted, told[E].now, told[E].chapters.map((c) => c.ch), !!told[E].chapters[0].name], [true, "4.1", ["3.1", "3.2", "3.3", "4.1"], true]);
  eq("what each class covered: a likely place is marked not sorted", told["as-business"]?.sorted, false);
  eq("what each class covered: no recording keys in it", JSON.stringify(told).includes("|"), false);
  eq("saved copy keeps the day and the switch", [C.cleanChapters(JSON.parse(JSON.stringify(g))).ok, C.cleanChapters(g).show], [{ [E]: "2026-12-26" }, true]);
  eq("a bad file: odd days and switches are dropped", [C.cleanChapters({ ok: { [E]: "soon", nope: "2026-12-26" }, show: "yes" }).ok, C.cleanChapters({ show: "yes" }).show], [undefined, undefined]);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
