/**
 * The nine syllabuses in the smallest form, for the page a broken link opens.
 * All nine have questions by topic. scripts/check-my-result.mjs checks every link against the real lists.
 */
export interface KnownCode {
  code: string;
  /** The code that replaces it from 2027. */
  next?: string;
  name: string;
  /** /grade-thresholds/{marks} */
  marks: string;
  /** /past-papers/{papers} */
  papers: string;
}

export const KNOWN_CODES: KnownCode[] = [
  { code: "7707", name: "O Level Accounting 7707", marks: "o-level-accounting-7707", papers: "o-level-accounting-7707" },
  { code: "7115", next: "7081", name: "O Level Business 7115", marks: "o-level-business-7115", papers: "o-level-business-studies-7115" },
  { code: "2281", name: "O Level Economics 2281", marks: "o-level-economics-2281", papers: "o-level-economics-2281" },
  { code: "0452", name: "IGCSE Accounting 0452", marks: "igcse-accounting-0452", papers: "igcse-accounting-0452" },
  { code: "0450", next: "0264", name: "IGCSE Business 0450", marks: "igcse-business-0450", papers: "igcse-business-studies-0450" },
  { code: "0455", name: "IGCSE Economics 0455", marks: "igcse-economics-0455", papers: "igcse-economics-0455" },
  { code: "9706", name: "AS and A Level Accounting 9706", marks: "a-level-accounting-9706", papers: "a-level-accounting-9706" },
  { code: "9609", name: "AS and A Level Business 9609", marks: "a-level-business-9609", papers: "a-level-business-9609" },
  { code: "9708", name: "AS and A Level Economics 9708", marks: "a-level-economics-9708", papers: "a-level-economics-9708" },
];
