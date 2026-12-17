import type { Profile } from "./profile";

type Question = { prompt: string; options: string[]; answer: number; why: string; time: string };
export type LessonCheck = {
  level: string; subject: string; date: string; title: string; summary: string;
  questions: [Question, Question, Question];
};

// Curated pilot. No recording URLs, student names or raw transcripts.
export const checks: LessonCheck[] = [
  {
    level: "AS", subject: "Economics", date: "2026-12-12", title: "Maximum prices",
    summary: "Use the rent diagram to predict when a legal ceiling changes the market price and who misses out.",
    questions: [
      { time: "23:46", prompt: "Rent settles at Rs 30,000. A ceiling of Rs 35,000 is introduced. What happens to rent if nothing else changes?",
        options: ["It rises to Rs 35,000", "It stays at Rs 30,000", "It falls below Rs 30,000"], answer: 1,
        why: "A ceiling sets an upper limit. The original rent is already legal." },
      { time: "25:03", prompt: "The ceiling falls below equilibrium. What changes along the existing curves?",
        options: ["Both quantities rise", "Demand shifts right", "Quantity demanded rises and quantity supplied falls"], answer: 2,
        why: "The lower rent causes movements along both curves. More households want flats and fewer flats are offered." },
      { time: "25:44", prompt: "At the capped rent, 140 households each want one flat and 95 flats are offered. What is the gap?",
        options: ["A shortage of 45 flats", "A surplus of 45 flats", "A shortage of 95 flats"], answer: 0,
        why: "Quantity demanded exceeds quantity supplied by 140 − 95 = 45 flats." },
    ],
  },
  {
    level: "A2", subject: "Accounting", date: "2026-12-10", title: "Events after the reporting period",
    summary: "Use the year end date and the date of authorisation to decide which new information changes the accounts.",
    questions: [
      { time: "31:26", prompt: "The year ends on 31 December. The accounts are prepared in February and authorised for issue on 10 April. When does the IAS 10 review period end?",
        options: ["31 December", "The day preparation finishes", "10 April"], answer: 2,
        why: "Consider events up to the date the statements are authorised for issue." },
      { time: "32:17", prompt: "A new shortage in February pushes up the price of computer memory held in December. Should the December inventory be written up for this rise?",
        options: ["No, the shortage arose after year end", "Yes, use February prices", "Yes, recognise the expected gain as revenue"], answer: 0,
        why: "The new shortage gives no evidence of a condition existing at year end. Consider disclosure if material." },
      { time: "32:42", prompt: "Before authorisation, an inspection confirms goods were damaged in December. Their net realisable value at year end was below cost. What should change?",
        options: ["Only next year’s figures", "Reduce year end inventory to net realisable value", "Leave inventory at cost and add a note only"], answer: 1,
        why: "The inspection confirms a condition already present at year end. Adjust the inventory figure." },
    ],
  },
];

// Off for now (Hamza, 17 Dec): the player ships without the questions. With this off, no class
// has a check, so Recordings, Home, the reminder and the teacher page behave as before.
export const CHECKS_ON = false;

export function checkFor(slot: { level: string; subject: string; date: string }) {
  if (!CHECKS_ON) return undefined;
  return checks.find(c => c.date === slot.date && c.level === slot.level && c.subject === slot.subject);
}

export function gradeCheck(check: LessonCheck, answers: number[]) {
  if (answers.length !== check.questions.length || check.questions.some((q, i) =>
    !Number.isInteger(answers[i]) || answers[i] < 0 || answers[i] >= q.options.length)) return null;
  return check.questions.reduce((sum, q, i) => sum + Number(answers[i] === q.answer), 0);
}

export function checkPatch(key: string, score: number, at: number) {
  return (profile: Profile): Partial<Profile> => {
    const old = profile.recordingChecks ?? {};
    const result = { score, at, tries: (old[key]?.tries ?? 0) + 1 };
    const entries = Object.entries({ ...old, [key]: result }).sort((a, b) => b[1].at - a[1].at);
    return { recordingChecks: Object.fromEntries(entries.slice(0, 30)) };
  };
}

export function needsCatchUp(profile: Pick<Profile, "watched" | "recordingChecks">, key: string, hasCheck: boolean) {
  return hasCheck ? profile.recordingChecks?.[key]?.score !== 3 : !profile.watched?.includes(key);
}

export function checkLabel(score?: number) {
  if (score === undefined) return "Not tried yet";
  return score === 3 ? "3 of 3 right. Done." : score === 2 ? "2 of 3 right. Watch the part you missed." : score + " of 3 right. Watch those parts again.";
}
