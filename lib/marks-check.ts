/**
 * "Where am I losing marks?" (/losing-marks): the subject and level choices,
 * and the past paper syllabus and multiple choice papers each one draws from.
 * Kept free of the big question files so the page's browser code stays small;
 * the questions themselves come from /api/marks-check.
 *
 * Business has no multiple choice papers at any level, so it is not offered.
 * A Level Accounting has no multiple choice paper either: its students pick AS Level.
 */
export type CheckSubject = "Accounting" | "Economics";
export type CheckLevel = "O Level" | "IGCSE" | "AS Level" | "A Level";

export interface CheckChoice {
  key: string;
  subject: CheckSubject;
  level: CheckLevel;
  /** Past paper syllabus code. */
  code: string;
  /** Multiple choice paper numbers to draw from. */
  papers: string[];
  /**
   * Only the AS Level half of the syllabus. Some AS paper questions are filed
   * under A Level subtopics (costs, for example), which an AS student may not
   * have met yet, so those stay out.
   */
  asOnly?: boolean;
}

export const CHECKS: CheckChoice[] = [
  { key: "7707", subject: "Accounting", level: "O Level", code: "7707", papers: ["1"] },
  { key: "0452", subject: "Accounting", level: "IGCSE", code: "0452", papers: ["1"] },
  { key: "9706", subject: "Accounting", level: "AS Level", code: "9706", papers: ["1"], asOnly: true },
  { key: "2281", subject: "Economics", level: "O Level", code: "2281", papers: ["1"] },
  { key: "0455", subject: "Economics", level: "IGCSE", code: "0455", papers: ["1"] },
  { key: "9708-as", subject: "Economics", level: "AS Level", code: "9708", papers: ["1"], asOnly: true },
  { key: "9708-a", subject: "Economics", level: "A Level", code: "9708", papers: ["1", "3"] },
];

export const CHECK_SUBJECTS: CheckSubject[] = ["Accounting", "Economics"];

export const checkFor = (subject: CheckSubject, level: CheckLevel) => CHECKS.find((c) => c.subject === subject && c.level === level) ?? null;

/** Ten questions: five topics from across the syllabus, two questions on each. */
export const CHECK_TOPICS = 5;
export const CHECK_PER_TOPIC = 2;

export interface CheckQuestion {
  id: string;
  /** "0455/12/M/J/24", for the picture's description only. */
  c: string;
  n: number;
  segs: Array<{ img: string; t: number; b: number; r: number }>;
  a: string;
  /** Subtopic number and name ("2.6", "Price elasticity of demand (PED)"). */
  sub: string;
  name: string;
  /** Every past paper question on this subtopic. */
  href: string;
}
