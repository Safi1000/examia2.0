/**
 * O Level and IGCSE papers that are the same paper, word for word, under two
 * codes: one solution serves both pages. Compared on the question papers, 30 Dec 2026.
 */
export const SAME_PAPER: Record<string, { stem: string; note: string }> = {
  "0452_s22_21": { stem: "7707_s22_21", note: "This is the same paper as O Level Accounting 7707/21/M/J/22, so the examiner report points below come from the 7707 report." },
  "7707_w24_22": { stem: "0452_w24_22", note: "This is the same paper as IGCSE Accounting 0452/22/O/N/24." },
};

export const stemOf = (qpName: string) => qpName.replace(/\.pdf$/, "").replace("_qp_", "_");
