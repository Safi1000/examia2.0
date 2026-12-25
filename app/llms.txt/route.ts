import { allArticles } from "@/lib/blog";
import { FAQS, LANDING } from "@/lib/landing";
import { PAPERS } from "@/lib/mcq-papers";
import { absolute } from "@/lib/seo";
import { ASKED_QUESTIONS, askedPath } from "@/lib/asked-questions";
import { LEVEL_PAGES, SUBJECT_PAGES, levelPath, tuitionPath } from "@/lib/subjects";
import { classDaysWords, classHours } from "@/lib/timetable";

/**
 * /llms.txt: a plain summary of the site for AI assistants (ChatGPT, Claude,
 * Perplexity, Google's AI answers), in the llmstxt.org format. Built from the
 * same data as the pages, so new articles appear here on their own.
 */
export const dynamic = "force-static";

export async function GET() {
  const articles = await allArticles();

  const body = `# Hamza Teaches

> Accounting, Business and Economics classes for Cambridge and Pearson Edexcel students at O Level, IGCSE, AS Level and A Level, taught by Hamza Sadakat: live online on Google Meet with cameras on, and in person in Rawalpindi and Islamabad, Pakistan. The first lesson is a free trial, booked on WhatsApp.

Key facts:
- Teacher: Hamza Sadakat, ACCA Affiliate, who got straight A's in these same subjects and teaches every class personally. 100+ students taught over 4+ years.
- Subjects: Accounting, Business Studies, Economics.
- Syllabuses: Cambridge IGCSE Accounting 0452, Business 0264 (replaces Business Studies 0450 from 2027 exams), Economics 0455; Cambridge O Level Accounting 7707, Business 7081 (replaces Business Studies 7115 from June 2027), Economics 2281; Cambridge International AS & A Level Accounting 9706, Business 9609, Economics 9708.
- Format: live online classes on Google Meet, every class recorded and the recording open for 48 hours, weekly tests marked by Hamza, and a personal student portal for notes, tests and marks.
- Current session: preparing students for the May/June 2027 Cambridge exams.
- Fees: shared privately on WhatsApp; they depend on level and number of subjects.
- Based in Rawalpindi, Pakistan. Teaches in person in Rawalpindi and Islamabad, and online for students anywhere.
- Teaching hours: ${classDaysWords()}, ${classHours().from} to ${classHours().to} Pakistan time. Teaching since 2022.
- Name: Hamza Sadakat (older pages may spell it Sadaqat; same person). Brand: Hamza Teaches.
- Contact: WhatsApp from the website, Instagram ${LANDING.instagram}, YouTube ${LANDING.youtube}, Facebook ${LANDING.facebook}, email ${LANDING.email}.

## Main pages

- [Home](${absolute("/")}): how the classes work, student reviews, and booking the free trial lesson.
${SUBJECT_PAGES.map((s) => `- [${s.subject} tuition](${absolute(tuitionPath(s.slug))}): ${s.seoDescription}`).join("\n")}
${LEVEL_PAGES.map((l) => `- [${l.h1}](${absolute(levelPath(l.subjectSlug, l.slug))}): ${l.seoDescription}`).join("\n")}
- [Grade predictor](${absolute("/tools/grade-predictor")}): free tool. Enter your marks and see your likely Cambridge grade using official grade thresholds, plus what to work on for May/June 2027.
${PAPERS.length ? `- [Past paper MCQ checker](${absolute("/tools/past-paper-mcq")}): free tool. Do a real Cambridge Paper 1 multiple-choice past paper (Accounting or Economics, IGCSE, O Level, AS or A Level) from the official PDF, then mark it instantly with a timer and a topic breakdown.\n` : ""}- [The Exam Room](${absolute("/blog")}): free articles on topics and exam technique.
- [Syllabus checklists](${absolute("/syllabus")}): the full Cambridge syllabus for O Level, IGCSE and A Level Accounting, Business and Economics (2027 exams), as an interactive checklist, plus a revision planner built from it.
- [Free tools](${absolute("/tools")}): accounting ratio, break-even, elasticity (PED, YED, XED), depreciation and investment appraisal calculators, each with the working.
- [Grade thresholds](${absolute("/grade-thresholds")}): official Cambridge grade thresholds for O Level, IGCSE, AS and A Level Accounting, Business and Economics, every variant, with 2027 targets.
- [Past papers](${absolute("/past-papers")}): free Cambridge past papers, mark schemes and inserts for Accounting, Business and Economics (0452, 7707, 0455, 2281, 0450, 7115, 9706, 9708, 9609), each paper on its own page with grade thresholds, and questions sorted by topic.
- [Examiner reports](${absolute("/past-papers/examiner-reports")}): what Cambridge examiners said about each paper, retold in plain words: common mistakes and what to do instead, paper by paper, for every syllabus.
- [Edexcel syllabus guides](${absolute("/syllabus/edexcel")}): Pearson Edexcel International GCSE and International A Level Accounting, Business and Economics: papers, marks and topics, checked against Pearson's specifications.
- [Formula sheets](${absolute("/tools/formula-sheet")}): every formula for each syllabus, free to print.
- [Economics diagrams](${absolute("/tools/economics-diagrams")}): every diagram to draw for IGCSE 0455, O Level 2281 and AS and A Level 9708.
- [Private candidate guide, Pakistan](${absolute("/private-candidates/pakistan")}): how to enter Cambridge exams through the British Council without a school, deadlines and a study plan.
- [Online classes](${absolute("/online-classes")}): live online classes for students in Pakistan, with pages for Karachi, Lahore and Islamabad / Rawalpindi.
- [Online classes for Gulf students](${absolute("/online-classes/gulf")}): the same live classes for students in the UAE, Saudi Arabia, Qatar, Oman, Kuwait and Bahrain, with class times in local time and pages for Dubai, Abu Dhabi, Riyadh, Jeddah and Doha.
- [Online classes for students in India](${absolute("/online-classes/india")}), [Bangladesh](${absolute("/online-classes/bangladesh")}), [Malaysia](${absolute("/online-classes/malaysia")}) and [Indonesia](${absolute("/online-classes/indonesia")}): the same live classes with times in local time (Indonesia in WIB), the exams as Cambridge and the British Council describe them, and how private candidates enter.
- [Private candidate guide, UAE](${absolute("/private-candidates/uae")}): how to enter Cambridge exams through the British Council in the UAE, documents, the No Objection Certificate and deadlines.
- [Private candidate guide, Saudi Arabia](${absolute("/private-candidates/saudi-arabia")}): how private candidates enter Cambridge exams through the British Council in Saudi Arabia.

## Articles

${articles.map((a) => `- [${a.title}](${absolute(`/blog/${a.slug}`)}): ${a.description}`).join("\n")}

## Common questions

${FAQS.map((f) => `- ${f.q} ${f.a}`).join("\n")}

Each question below has its own page with the full answer:

${ASKED_QUESTIONS.map((q) => `- [${q.question}](${absolute(askedPath(q.slug))}): ${q.description}`).join("\n")}

## Optional

- [Privacy policy](${absolute("/privacy")})
- [Terms](${absolute("/terms")})
`;

  return new Response(body, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
