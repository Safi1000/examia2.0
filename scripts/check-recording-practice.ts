import assert from "node:assert/strict";
import { CHECKS_ON, checkFor, checks, checkPatch, gradeCheck, needsCatchUp } from "../lib/recording-check";
import type { Profile } from "../lib/profile";

for (const lesson of checks) {
  assert.equal(checkFor(lesson), CHECKS_ON ? lesson : undefined);
  assert.equal(checkFor({ ...lesson, date: "2026-11-01" }), undefined);
  assert.equal(checkFor({ ...lesson, level: "O" }), undefined);
  assert.equal(checkFor({ ...lesson, subject: "Business" }), undefined);
  for (const invalid of [[], [1,1], [1,1,3], [0,-1,0], [0,0.5,0]]) assert.equal(gradeCheck(lesson, invalid), null);
  for (let a=0; a<3; a++) for (let b=0; b<3; b++) for (let c=0; c<3; c++) {
    const answers = [a,b,c];
    const key = lesson.level === "AS" ? [1,2,0] : [2,0,1];
    assert.equal(gradeCheck(lesson, answers), answers.filter((v,i)=>v===key[i]).length);
  }
}
let p: Profile = { watched: ["a"] };
assert.equal(needsCatchUp(p,"a",false),false);
assert.equal(needsCatchUp(p,"a",true),true);
assert.equal(needsCatchUp(p,"b",false),true);
p = {...p,...checkPatch("a",2,10)(p)};
assert.equal(needsCatchUp(p,"a",true),true);
p = {...p,...checkPatch("a",3,11)(p)};
assert.equal(needsCatchUp(p,"a",true),false);
assert.equal(p.recordingChecks?.a.tries,2);
assert.equal(needsCatchUp(p,"b",true),true);
for(let i=0;i<30;i++) p = {...p,...checkPatch(String(i),1,20+i)(p)};
assert.equal(Object.keys(p.recordingChecks ?? {}).length,30);
assert.equal(p.recordingChecks?.a,undefined);
console.log("Recording checks passed");
