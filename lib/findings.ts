/**
 * What the past papers on this site show when you count them. Every number
 * comes from lib/findings.json, which scripts/build-findings.mjs works out from
 * the topic and grade mark data. Nothing here is typed by hand.
 */
import data from "@/lib/findings.json";

export const FINDINGS = data;
export const PREDICTED_PATH = "/past-papers/predicted-papers";
/** The day the pages were first published, and the day the numbers last changed. */
export const FINDINGS_PUBLISHED = "2026-12-29";
export const FINDINGS_UPDATED = "2026-12-29";

export const lastYear = 2000 + Number(data.lastSeries.slice(1));
/** 41.0 → "41". */
export const whole = (n: number) => String(Math.round(n));
export const count = (n: number) => n.toLocaleString("en-GB");

/* ---------- June against November ---------- */

const jn = data.juneNovember;
/** "half a mark", "1.2 marks". */
export const marksWords = (n: number) => {
  const x = Math.abs(n);
  return x === 0.5 ? "half a mark" : x === 1 ? "1 mark" : `${x} marks`;
};

/** For the question page /questions/may-june-vs-october-november: its answer and its description. */
export const JUNE_NOVEMBER_ANSWER = `No. I compared ${jn.total.pairs} pairs: the same paper and variant, June against November of the same year, ${jn.from} to ${jn.to}. November needed a higher A mark ${jn.total.more} times, the same mark ${jn.total.same} times and a lower one ${jn.total.less} times. On average the gap was about ${marksWords(jn.total.gap)}.`;
export const JUNE_NOVEMBER_DESCRIPTION = `No. In ${jn.total.pairs} matched Cambridge past papers from ${jn.from} to ${jn.to}, the A mark was higher in November ${jn.total.more} times, the same ${jn.total.same} times and lower ${jn.total.less} times.`;
