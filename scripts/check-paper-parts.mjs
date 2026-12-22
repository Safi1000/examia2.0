/**
 * Tries lib/paper-parts.ts on every written past paper on this Mac and checks
 * the marks it finds against the total printed on the front.
 *   node scripts/check-paper-parts.mjs [word in the file name] [--all] [--show]
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { getDocumentProxy } from "unpdf";
import { linesFrom, readPaperParts, marksOf } from "../lib/paper-parts.ts";

const args = process.argv.slice(2), word = args.find((a) => !a.startsWith("--")) ?? "", show = args.includes("--show");
const files = (args.find((a) => a.startsWith("--in="))?.slice(5) ?? "../past-papers").split(",").flatMap((d) => readdirSync(d, { recursive: true }).map((f) => join(d, f)))
  .filter((f) => f.endsWith(".pdf") && (args.includes("--all") || f.includes("_qp_")) && f.includes(word));
export async function readFile(f) {
  const pdf = await getDocumentProxy(new Uint8Array(readFileSync(f)), { verbosity: 0 });
  const pages = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const p = await pdf.getPage(n), h = p.getViewport({ scale: 1 }).height;
    pages.push(linesFrom((await p.getTextContent()).items.filter((i) => i.str).map((i) => ({ str: i.str, x: i.transform[4], y: h - i.transform[5], w: i.width, size: Math.hypot(i.transform[2], i.transform[3]) || 10 }))));
  }
  await pdf.destroy?.();
  return readPaperParts(pages);
}
let ok = 0, mcq = 0;
const bad = [];
let at = 0;
await Promise.all(Array.from({ length: 4 }, async () => {
  while (at < files.length) {
    const f = files[at++], r = await readFile(f);
    if (show) console.log(f, r.paper, r.printed, marksOf(r), JSON.stringify(r.choices), r.parts.map((p) => `${p.label}=${p.marks}`).join(" "), r.problems.join(" "));
    if (r.mcq) mcq++;
    if (r.printed && !r.problems.length) ok++;
    else bad.push(`${f.split("/").pop()} ${r.printed} ${marksOf(r)} ${r.problems.join(" ")}`);
  }
}));
console.log(`${files.length} papers, ${ok} add up (${mcq} multiple choice), ${bad.length} to look at`);
for (const b of bad.slice(0, 70)) console.log("  ", b);
