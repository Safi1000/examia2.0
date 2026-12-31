/**
 * O Level and IGCSE papers that are the same paper, word for word, under two
 * codes. Compared on the question papers, 30 Dec 2026. The solution is printed on
 * one of the two pages and the other links to it, so no two pages in Google carry
 * the same words (31 Dec 2026).
 */
export const SAME_PAPER: Record<string, { stem: string; name: string; href: string }> = {
  "0452_s22_21": { stem: "7707_s22_21", name: "O Level Accounting 7707/21/M/J/22", href: "/past-papers/o-level-accounting-7707/may-june-2022-paper-21" },
  "7707_w24_22": { stem: "0452_w24_22", name: "IGCSE Accounting 0452/22/O/N/24", href: "/past-papers/igcse-accounting-0452/oct-nov-2024-paper-22" },
};

export const stemOf = (qpName: string) => qpName.replace(/\.pdf$/, "").replace("_qp_", "_");
