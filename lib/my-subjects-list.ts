/**
 * The nine syllabuses a visitor can keep, small enough for the menu. The names
 * and addresses come from KNOWN_CODES; every address is compared
 * with the real pages when /my-subjects is built, which stops if they differ.
 */
import { KNOWN_CODES, type KnownCode } from "@/lib/known-codes";

export type SubjectWord = "Accounting" | "Business" | "Economics";
export interface MySubject extends KnownCode {
  subject: SubjectWord;
  level: "O Level" | "IGCSE" | "AS and A Level";
  /** /syllabus/{syllabus}, and the formula sheet and diagram pages of the same name. */
  syllabus: string;
}

const row = (c: KnownCode): MySubject => {
  const subject = (["Accounting", "Business", "Economics"] as const).find((s) => c.name.includes(s))!;
  return { ...c, subject, level: c.name.slice(0, c.name.indexOf(subject) - 1) as MySubject["level"], syllabus: c.next ? c.marks.replace(c.code, c.next) : c.marks };
};
export const MY_SUBJECTS: MySubject[] = KNOWN_CODES.map(row);
export const MY_LEVELS = ["O Level", "IGCSE", "AS and A Level"] as const;

/** The kept code for a printed one, old or new: 7081 is kept with 7115. */
export const keptCode = (code: string): string | null => MY_SUBJECTS.find((s) => s.code === code || s.next === code)?.code ?? null;

/** The one syllabus an address is about, or null when it names none or more than one. */
export function codeInPath(path: string): string | null {
  const codes = new Set((path.match(/\d{4}/g) ?? []).map(keptCode).filter((c): c is string => !!c));
  return codes.size === 1 ? [...codes][0] : null;
}
