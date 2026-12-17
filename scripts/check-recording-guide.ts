import assert from "node:assert/strict";
import { driveAt, guideFor, secondsAt } from "../lib/recording-guide";
import { checks } from "../lib/recording-check";

const url = "https://drive.google.com/file/d/example-id/view?resourcekey=abc&t=10";
assert.equal(driveAt(url, "31:26"), url.replace("t=10", "t=1886"));
assert.equal(driveAt(url.replace("/view","/preview"), "00:00"), url.replace("t=10","t=0"));
for (const bad of ["00:60","-1:02","a:53","1:2","12:000"]) assert.equal(driveAt(url,bad), null);
for (const bad of [url.replace(".com",".com.example"),"bad","javascript:alert(1)",url.replace("/file/","/other/")]) assert.equal(driveAt(bad,"04:29"), null);
for (const lesson of checks) {
  const guide = guideFor(lesson);
  assert.ok(guide);
  for (const q of lesson.questions) assert.ok(guide.points.some(([at])=>at===q.time));
  assert.equal(guideFor({...lesson,date:"2026-01-01"}), undefined);
  const times = [...guide.points.map(([at])=>secondsAt(at)),secondsAt(guide.length)];
  assert.ok(times.every((t,i)=>t>(times[i-1] ?? -1)));
}
console.log("Guide tests passed");
