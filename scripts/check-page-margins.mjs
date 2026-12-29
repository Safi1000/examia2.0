/**
 * On a phone, paper pages are shown without 6% of their width on each side (.pp-crop in
 * app/globals.css), so the print is bigger. This looks at every page picture and lists the
 * files that print something there: those stay whole. Writes lib/paper-uncut.json.
 *
 * Covers are skipped (page 1 is never cut), and so is the outer 3%: only crop marks and
 * "Do not write in this margin" live there. Run it again when new papers are added.
 * Reads pictures on this computer only (about 12 minutes for all of them). Run from site/:
 *   node scripts/check-page-margins.mjs ../past-papers-web                 every file, writes the list
 *   node scripts/check-page-margins.mjs ../past-papers-web 0452_s25_qp_22  only these, prints
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const [from, ...only] = process.argv.slice(2);
if (!from) throw new Error("Say where the page pictures are, for example ../past-papers-web");
const OUT = path.join(import.meta.dirname, "../lib/paper-uncut.json");
const counts = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "../lib/past-paper-meta.json"), "utf8")).n;

const CUT = 0.06;
const EDGE = 0.03;
const INK = 150; // darker than this is print
const SPECKS = 30; // a scan's dust, and the tiny frame dots on 2025 papers
sharp.concurrency(1);

/** Print inside the strip that would be cut, on the worse side of the page. */
async function inCut(file) {
  const { data, info } = await sharp(file).greyscale().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const ink = (a, b) => {
    let n = 0;
    for (let y = Math.round(h * 0.05); y < h * 0.94; y++) for (let x = Math.round(w * a); x < Math.round(w * b); x++) if (data[y * w + x] < INK) n++;
    return n;
  };
  return Math.max(ink(EDGE, CUT), ink(1 - CUT, 1 - EDGE));
}

const names = (only.length ? only : Object.keys(counts)).filter((n) => /_(qp|ms|in)_/.test(n));
const uncut = [];
let missing = 0;
for (const name of names) {
  for (let page = 2; page <= counts[name]; page++) {
    const file = path.join(from, name, `${page}.jpg`);
    if (!fs.existsSync(file)) {
      // Not looked at, so not safe to cut.
      missing++;
      uncut.push(name);
      break;
    }
    const n = await inCut(file);
    if (n > SPECKS) {
      uncut.push(name);
      console.log(`${name}: print in the margin on page ${page}`);
      break;
    }
  }
}
console.log(`${names.length} files looked at, ${uncut.length} stay whole (${missing} with a picture missing here).`);
if (!only.length) fs.writeFileSync(OUT, `${JSON.stringify(uncut.sort(), null, 1)}\n`);
