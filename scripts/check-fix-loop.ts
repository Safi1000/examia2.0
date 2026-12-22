/**
 * Checks the fix loop (lib/fix-loop.ts, lib/fix-server.ts) end to end on the
 * demo's own files, and that every topic it can open has real questions.
 * Run from site/:
 *   NODE_ENV=development NEXT_PUBLIC_DEMO_MODE=1 TMPDIR=$(mktemp -d) JITI_ALIAS="{\"@/\":\"$PWD/\"}" npx jiti ./scripts/check-fix-loop.ts < /dev/null
 */
import { createSeed } from "@/lib/data/seed";
import { againAt, fixForHome, fixState, type Fix } from "@/lib/fix-loop";
import { allFixes, checkGo, closeFix, fixForResult, questionsFor, readFixes, saveGo, topicNamed, weakTopic } from "@/lib/fix-server";
import { topicalFor } from "@/lib/topical";
import PARTS from "@/lib/fix-parts.json";
import MCQ from "@/lib/past-paper-mcq.json";
import { mcqUsable, type McqDataLike } from "@/lib/paper-builder";

const usable = (id: string) => mcqUsable((MCQ as unknown as McqDataLike).q[id.split("#")[0]]?.[Number(id.split("#")[1]) - 1]);

let bad = 0;
const is = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) bad++;
  console.log(ok ? "ok  " : "BAD ", name, ok ? "" : `got ${JSON.stringify(got)} wanted ${JSON.stringify(want)}`);
};
const DAY = 86_400_000;
const keys = (f: Fix) => questionsFor(f, f.next).map((q) => q.a!);

async function main() {
  const seed = createSeed(), who = "st_amelia";
  // A released demo paper that has something to fix.
  const subs = seed.submissions.filter((s) => s.studentId === who && s.status === "released");
  let fix: Fix | null = null;
  const t0 = Date.now();
  for (const s of subs) fix ??= await fixForResult(null, who, s.testId, t0);
  console.log("demo result:", fix ? `${fix.topic} (${fix.code} ${fix.num}) ${fix.lost} of ${fix.of}` : "none");
  if (!fix) return void (bad = 1);
  const id = fix.test;
  is("five to start", [fix.kind, fix.next.length, fixState(fix, t0)], ["mcq", 5, "start"]);
  is("same five after a reload", (await fixForResult(null, who, id, t0))!.next, fix.next);
  is("typed or pictured", questionsFor(fix, fix.next).every((q) => q.options?.length === 4 || !!q.seg), true);
  is("on Home", fixForHome((await readFixes(null, who)).fixes, t0)?.test, id);
  is("wrong number of picks is refused", await saveGo(null, who, id, 0, { picks: ["A"] }, t0), null);
  is("a go ahead of its turn is refused", await saveGo(null, who, id, 1, { picks: ["A", "A", "A", "A", "A"] }, t0), null);

  // First go: 2 right. Saved twice, counted once.
  const first = keys(fix), picks = first.map((a, i) => (i < 2 ? a : a === "A" ? "B" : "A"));
  await saveGo(null, who, id, 0, { picks }, t0);
  let f = (await saveGo(null, who, id, 0, { picks: first }, t0))!;
  is("first go", [f.goes.length, f.goes[0].right, fixState(f, t0)], [1, 2, "wait"]);
  is("five new ones", f.next.filter((q) => f.goes[0].ids.includes(q)).length, 0);
  is("nothing on Home while waiting", fixForHome([f], t0 + DAY), null);
  is("too early is refused", await saveGo(null, who, id, 1, { picks: keys(f) }, t0 + DAY), null);
  const t1 = againAt(f);
  is("ready three days later", [Math.round((t1 - t0) / DAY), fixState(f, t1), fixForHome([f], t1)?.test], [3, "again", id]);
  is("off Home after two more weeks", fixForHome([f], t1 + 15 * DAY), null);

  // Second go 3 of 5, third go 4 of 5.
  const second = keys(f);
  f = (await saveGo(null, who, id, 1, { picks: second.map((a, i) => (i < 3 ? a : a === "A" ? "B" : "A")) }, t1))!;
  is("3 of 5 goes round again", [f.goes[1].right, fixState(f, t1)], [3, "wait"]);
  const t2 = againAt(f);
  const third = { ...f, goes: [...f.goes, { ids: f.next, at: new Date(t2).toISOString(), right: 4 }] };
  is("4 of 5 is done", fixState(third, t2), "done");
  is("three goes short is help", fixState({ ...third, goes: [...f.goes, { ids: f.next, at: "", right: 3 }] }, t2), "help");
  is("5 of 5 first time still comes back", fixState({ ...f, goes: [{ ids: [], at: new Date(t0).toISOString(), right: 5 }] }, t0), "wait");
  is("sorted in class", fixState((await closeFix(null, who, id, t2))!, t2), "done");

  // Written: waits for the assistant, and three days run from the check.
  const w: Fix = { test: "w", subject: "Business Studies", code: "9609", num: "2.1", topic: "x", full: "x", lost: 5, of: 8, kind: "written", goes: [], next: ["a"], at: "" };
  const g = { ids: ["a"], at: new Date(t0).toISOString(), photos: ["p"] };
  is("written waits to be checked", fixState({ ...w, goes: [g] }, t0 + 9 * DAY), "check");
  is("then three days", [fixState({ ...w, goes: [{ ...g, ok: true, checkedAt: new Date(t0 + DAY).toISOString() }] }, t0 + 3 * DAY), fixState({ ...w, goes: [{ ...g, ok: false, checkedAt: new Date(t0 + DAY).toISOString() }] }, t0 + 4 * DAY)], ["wait", "again"]);
  is("no new question left is help", fixState({ ...w, next: [], goes: [{ ...g, ok: true, checkedAt: g.at }] }, t0 + 9 * DAY), "help");
  is("checking a multiple choice go is refused", await checkGo(null, who, id, 0, true), null);
  is("on the board", Object.keys(await allFixes(null)), [who]);

  // Labels.
  const econ = topicalFor("9708"), acc = topicalFor("9706");
  is("a list of topics is not one topic", topicNamed(econ, "9708", "Demand, supply, price determination, PED and PES"), null);
  is("two words for one topic is", topicNamed(acc, "9706", "Depreciation and disposal of non-current assets")?.sub.num, "1.3");
  is("full marks has nothing to fix", weakTopic({ test: { id: "x", title: "T", subject: "Economics", questions: [{ id: "q", type: "photo", marks: 10, topic: "Factors of production", prompt: "", order: 0 }] }, sub: { id: "s", answers: [{ questionId: "q", type: "photo", marksAwarded: 10 }] }, hand: null, lists: {}, level: "O" } as never), null);

  // Every question that can be asked is whole.
  let asked = 0, typed = 0, mcqs = 0;
  const thin: string[] = [];
  for (const code of ["9708", "0455", "9706", "0452", "9609", "0450"])
    for (const e of topicalFor(code)) {
      const mcq = e.questions.filter((q) => q.kind === "mcq" && q.a && q.segs.length === 1 && usable(q.id));
      const parts = (PARTS as Record<string, Record<string, Array<{ id: string; p: string }>>>)[code]?.[e.sub.num] ?? [];
      const kind = mcq.length >= 10 ? "mcq" : "written";
      const ids = kind === "mcq" ? mcq.map((q) => q.id) : parts.map((x) => `${x.id}${x.p.replace(/^\d+/, "")}`);
      if (kind === "written" && ids.length < 2) thin.push(`${code} ${e.sub.num}`);
      const qs = questionsFor({ code, num: e.sub.num, kind }, ids);
      asked += qs.length;
      if (kind === "mcq") {
        mcqs += qs.length;
        typed += qs.filter((q) => q.stem).length;
      }
      if (qs.length !== ids.length || new Set(ids).size !== ids.length || qs.some((q) => (kind === "mcq" ? !q.seg || !/^[A-D]$/.test(q.a ?? "") : !q.text || !q.marks || !q.c || !q.ms))) is(`${code} ${e.sub.num} questions`, "broken", "whole");
    }
  console.log(`${asked} questions whole (${typed} of ${mcqs} multiple choice typed out); too few to open a loop: ${thin.join(", ")}`);
  if (bad) {
    console.error(`${bad} wrong`);
    process.exit(1);
  }
}
void main();
