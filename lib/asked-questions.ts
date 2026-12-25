/**
 * One page per question families ask before joining (/questions/<slug>).
 *
 * AI assistants and Google answer a question with the page that answers that
 * exact question, so each one gets its own page, its answer in the first
 * paragraph. Facts come only from what the site already states (online classes
 * page, homepage FAQ, city pages, timetable) or from Cambridge syllabuses
 * (lib/syllabus-changes-2027.ts). No fees, no class size wording, no guarantees.
 *
 * In paragraph text, [words](/path) becomes a link.
 */

export interface AskedSection {
  title: string;
  paras?: string[];
  bullets?: string[];
  table?: { caption: string; head: string[]; rows: string[][] };
  /** Print the live weekly class times table (from lib/timetable.ts). */
  schedule?: boolean;
}

export interface AskedQuestion {
  slug: string;
  /** The question as people ask it; the page h1. */
  question: string;
  /** 60 characters or fewer. */
  seoTitle: string;
  /** About 140 to 155 characters, opening with the answer. */
  description: string;
  /** The answer in plain words, about 60 words or fewer. */
  answer: string;
  sections: AskedSection[];
  faq: Array<{ q: string; a: string }>;
  related: string[];
  /** Comparison pages are listed apart on the hub. */
  kind?: "comparison";
}

import { MORE_QUESTIONS } from "@/lib/asked-questions-more";
import { classDaysWords } from "@/lib/timetable";

export const ASKED_UPDATED = "2026-12-10";

export const ASKED_QUESTIONS: AskedQuestion[] = [
  {
    slug: "how-online-classes-work",
    question: "How do your online O Level and A Level classes work?",
    seoTitle: "How My Online O Level and A Level Classes Work",
    description:
      `Live classes on Google Meet, ${classDaysWords()}, 40 minutes per subject. Every class is recorded and every weekly test is marked by me. Here is a full week.`,
    answer:
      `Classes are live on Google Meet, ${classDaysWords()}. Each subject is a 40 minute class, and your level has its own time block in the afternoon or evening, Pakistan time. Every class is recorded and stays open for 48 hours. Every week you sit a test that I make and mark myself, with written feedback.`,
    sections: [
      {
        title: "When are the classes?",
        paras: [`${classDaysWords()}, Pakistan time. You join the classes for your level and your subjects only.`],
        schedule: true,
      },
      {
        title: "What happens in a class?",
        paras: [
          "I teach live, the way I would in a room. I explain why a topic exists first, then the steps, then how the examiner marks it. You can ask questions at any point.",
          "I cover the full syllabus plus past papers. In March and April there is a dedicated past paper window, so the last weeks before May / June go on exam questions, not new content.",
        ],
      },
      {
        title: "What do I get besides the live class?",
        bullets: [
          "A recording of every class, open for 48 hours.",
          "A weekly test made and marked by me, with written feedback on the exact mistakes that cost you marks.",
          "A direct line to me for questions between classes. I answer everything myself.",
          "The student portal and app, with notes, flashcards and past papers sorted by topic.",
        ],
      },
      {
        title: "How do I start?",
        paras: [
          "Book the free trial lesson. You join a real class at your level, see how lessons and tests work, and ask anything before you decide. Everything else about the classes is on the [online classes page](/online-classes).",
        ],
      },
    ],
    faq: [
      { q: "Which app do you use for live classes?", a: "Google Meet. It works in a browser on a laptop or on the Google Meet app on a phone." },
      { q: "How long is each class?", a: "40 minutes per subject. If you take three subjects at one level, you join three classes back to back." },
      { q: "Do you teach Cambridge or Edexcel?", a: "Both, in Accounting, Business and Economics. For Edexcel, send me your specification on WhatsApp before the trial." },
    ],
    related: ["what-if-i-miss-a-class", "join-from-outside-pakistan", "parents-talk-to-teacher-first"],
  },
  {
    slug: "what-if-i-miss-a-class",
    question: "What happens if I miss a class?",
    seoTitle: "Missed an O Level or A Level Class? What Happens Next",
    description:
      "You watch the recording. Every class is recorded and stays open for 48 hours, and you can message me about anything you did not follow. Here is how it works.",
    answer:
      "You watch the recording. Every class is recorded and stays open for 48 hours after it ends, so a school event, a family plan or a late school day does not leave a gap. If something in the recording does not make sense, message me and I explain it.",
    sections: [
      {
        title: "Where do I find the recording?",
        paras: [
          "In the student portal and the app, under Recordings. Each recording sits under its class, so you can find the one you missed by the day.",
        ],
      },
      {
        title: "Why only 48 hours?",
        paras: [
          "So that recordings are a way to catch up, not a reason to fall behind. Two days is enough to watch a missed class, even on a busy school week, and it keeps you in step with the class and the weekly test.",
        ],
      },
      {
        title: "What if I miss the weekly test?",
        paras: [
          "Tell me on WhatsApp. The test is there so I can see your mistakes and mark them, so I would rather you sit it late than skip it.",
        ],
      },
      {
        title: "What if I miss a lot of classes?",
        paras: [
          "Message me early. It is much easier to plan a catch up for two missed weeks than for two missed months. I would rather know.",
        ],
      },
    ],
    faq: [
      { q: "Is every class recorded?", a: "Yes. Every live class is recorded and posted for students in that class." },
      { q: "I am in A2 and school finishes late. Can I still keep up?", a: "Yes. The recording stays open for 48 hours, so you can watch it the same evening or the next day." },
    ],
    related: ["how-online-classes-work", "join-in-the-middle-of-the-year", "finish-syllabus-in-time"],
  },
  {
    slug: "in-person-classes-rawalpindi-islamabad",
    question: "Do you teach in person in Rawalpindi and Islamabad?",
    seoTitle: "In Person O Level and A Level Classes, Rawalpindi Islamabad",
    description:
      "Yes. I teach O Level, IGCSE, AS and A Level Accounting, Business and Economics in person in Rawalpindi and Islamabad, and live online too.",
    answer:
      "Yes. I teach in person in Rawalpindi and Islamabad, and live online for anyone who would rather not travel. Same subjects, same syllabus, same weekly tests marked by me. Message me on WhatsApp for the in person days and times.",
    sections: [
      {
        title: "Which subjects and levels?",
        paras: [
          "Accounting, Business and Economics, for Cambridge O Level, IGCSE, AS and A Level, and the Pearson Edexcel equivalents.",
        ],
      },
      {
        title: "In person or online: which should I pick?",
        table: {
          caption: "In person compared with online",
          head: ["", "In person", "Online"],
          rows: [
            ["Where", "Rawalpindi and Islamabad", "Anywhere, on Google Meet"],
            ["Days", "Message me for the days", classDaysWords()],
            ["Weekly tests marked by me", "Yes", "Yes"],
            ["Travel time", "Yes", "None"],
          ],
        },
        paras: [
          "Pick in person if you study better in a room and the travel is easy for you. Pick online if the travel would eat the time you need for revision. The teaching is the same.",
        ],
      },
      {
        title: "Where exactly are the classes?",
        paras: [
          "I share the place and timings privately on WhatsApp, along with what the class is covering this week. More about students in the twin cities is on the [Islamabad and Rawalpindi page](/online-classes/islamabad-rawalpindi).",
        ],
      },
    ],
    faq: [
      { q: "Can I switch from in person to online later?", a: "Message me. The syllabus and pace are the same, so moving between the two is simple to plan." },
      { q: "Do in person students get recordings?", a: "Ask me on WhatsApp. Recordings are mainly for online students, and I can switch them on for in person students too." },
      { q: "Is there a free trial for in person classes?", a: "Ask on WhatsApp. The free trial lesson is the first step for every new student." },
    ],
    related: ["how-online-classes-work", "parents-talk-to-teacher-first", "accounting-vs-business-vs-economics"],
  },
  {
    slug: "join-from-outside-pakistan",
    question: "I live outside Pakistan. Can I join your classes?",
    seoTitle: "Online O Level and A Level Classes From Outside Pakistan",
    description:
      "Yes. Classes are live online, so you can join from anywhere. The booking calendar shows times in your time zone, and every class is recorded for 48 hours.",
    answer:
      "Yes. Classes are live online on Google Meet, so you can join from anywhere. The booking calendar shows class times in your own time zone, and every class is recorded and stays open for 48 hours, so a time difference never means a missed lesson.",
    sections: [
      {
        title: "What time would the classes be for me?",
        paras: [
          `Classes run ${classDaysWords()} on Pakistan time. In the Gulf that is one hour earlier on your clock in the UAE and Oman, and two hours earlier in Saudi Arabia, Qatar, Kuwait and Bahrain. The [Gulf page](/online-classes/gulf) lists each class on your local clock.`,
          "Elsewhere, the booking calendar converts every time for you when you book the free trial.",
        ],
      },
      {
        title: "Is it the same syllabus abroad?",
        paras: [
          "The content of each syllabus is the same everywhere, but O Level is not offered everywhere. Cambridge puts every school in an administrative zone, which sets your exam timetable and decides whether you can sit O Level. In 2027 my O Level subjects are offered only in zones 3, 4 and 5, and from 2028 only in zone 4, which includes Pakistan. If O Level is not offered where you live, take the matching IGCSE. Your school or exam centre tells you which zone you are in.",
        ],
      },
      {
        title: "Can I join as a private candidate abroad?",
        paras: [
          "Yes. Private candidates join the same live classes as school students. There are guides for entering without a school in the [UAE](/private-candidates/uae) and [Saudi Arabia](/private-candidates/saudi-arabia).",
        ],
      },
    ],
    faq: [
      { q: "Which countries do your students join from?", a: "Classes are open to students anywhere. There are pages with local class times for the Gulf, India, Bangladesh, Malaysia and Indonesia." },
      { q: "Do you teach Edexcel too?", a: "Yes, Pearson Edexcel International GCSE and International A Level in Accounting, Business and Economics." },
      { q: "Can my parents talk to you before I join?", a: "Of course. Message me on WhatsApp and I will arrange a short call." },
    ],
    related: ["how-online-classes-work", "what-if-i-miss-a-class", "cambridge-or-edexcel-which-board"],
  },
  {
    slug: "starting-from-zero",
    question: "I am starting O Level or A Level Accounting, Business or Economics from zero. Is that okay?",
    seoTitle: "Starting O Level or A Level Accounting From Zero?",
    description:
      "Yes. Starting from zero is easier than fixing shaky basics. Here is how I teach a new subject from the first lesson, and what to do in your first two weeks.",
    answer:
      "Yes. Starting from zero is easier than fixing shaky basics, because there is nothing wrong to unlearn. I start every topic with why it exists, then the steps, then how the examiner marks it. Students do switch to Accounting, Business or Economics late, and at O Level and IGCSE Cambridge does not expect earlier study of them. For A Level Accounting and Economics, it recommends finishing O Level or IGCSE Extended Mathematics first.",
    sections: [
      {
        title: "Do I need to know anything before I start?",
        paras: [
          "Not the subject itself. The Cambridge IGCSE and O Level syllabuses say they do not expect students to have studied the subject before, and A Level Business says the same. For A Level Accounting and Economics, Cambridge recommends that you have finished O Level or IGCSE Extended Mathematics first. Accounting needs basic arithmetic: adding, subtracting and percentages. Economics and Business need clear English sentences, which I teach you to write in the shape examiners reward.",
        ],
      },
      {
        title: "What should I do in my first two weeks?",
        bullets: [
          "Get the syllabus checklist for your code, so you can see the whole course on one page. They are all on the [syllabus page](/syllabus).",
          "Learn the key terms of the first topic properly. The [key terms pages](/key-terms) give the exam definition of each one.",
          "Look at one past paper, not to answer it, just to see what the questions look like. They are on the [past papers page](/past-papers).",
          "Book the free trial lesson and sit in a real class at your level.",
        ],
      },
      {
        title: "Which subject is hardest to start from zero?",
        paras: [
          "Accounting feels the most new, because it has its own layouts and rules. It is also the most learnable: once the formats click, the marks follow practice. If you are still choosing, read [Accounting vs Business vs Economics](/questions/accounting-vs-business-vs-economics).",
          "For A Level Accounting, there is a full plan in [what to learn first in 9706](/blog/a-level-accounting-9706-from-zero-what-to-learn-first).",
        ],
      },
    ],
    faq: [
      { q: "Can I still get an A if I start from zero?", a: "It is possible, and students do. It depends on steady weekly work and practice on past papers, not on where you start." },
      { q: "My school told me to take Accounting and I never wanted to. Am I going to fail?", a: "No. Not wanting a subject at the start is common. Most of the fear goes once the first formats make sense." },
      { q: "Is it too late to start in the middle of the year?", a: "Read [joining in the middle of the year](/questions/join-in-the-middle-of-the-year). Message me with your level and exam date and I will tell you honestly." },
    ],
    related: ["finish-syllabus-in-time", "accounting-vs-business-vs-economics", "teacher-or-self-study"],
  },
  {
    slug: "finish-syllabus-in-time",
    question: "Can I finish the O Level or A Level syllabus in time for my exam?",
    seoTitle: "Can I Finish the O Level or A Level Syllabus in Time?",
    description:
      "Usually yes, with a weekly plan. My classes cover the whole syllabus from 2 November to February, then March and April go to past papers before May / June.",
    answer:
      "Usually yes, if you follow a steady weekly plan. My live classes start on 2 November and cover the whole syllabus before March, then March and April go to past papers before the May / June exams. So the full content fits in about four months of live classes, with two months left for exam practice.",
    sections: [
      {
        title: "How is the year planned?",
        table: {
          caption: "How my class year runs for the May / June 2027 exams",
          head: ["When", "What happens"],
          rows: [
            ["2 November to the end of February", "The full syllabus, topic by topic, with a weekly test"],
            ["March and April", "Dedicated past paper window"],
            ["May and June", "Cambridge exams"],
          ],
        },
      },
      {
        title: "What if I have less time than that?",
        paras: [
          "Then order matters more than speed. Learn the topics that carry the most marks first, and practise past paper questions on each topic as soon as you finish it. The [most repeated topics](/past-papers) for each paper show where to start.",
          "Make a week by week plan with the free [revision planner](/tools/revision-planner), and check your exam dates on the [exam timetable](/tools/exam-timetable).",
        ],
      },
      {
        title: "What slows students down most?",
        bullets: [
          "Reading notes again instead of answering questions.",
          "Leaving past papers until the end.",
          "Nobody marking their written answers, so the same mistake repeats every week.",
        ],
        paras: ["The weekly test in my classes exists for that last one: I mark it and show you the exact mistake."],
      },
    ],
    faq: [
      { q: "Can I finish the IGCSE Accounting syllabus in 10 months?", a: "Yes, comfortably, if you work every week. My classes cover it in about four months, with past papers after." },
      { q: "When should I start past papers?", a: "Topic by topic, as soon as you finish each topic. Full papers under time in March and April." },
      { q: "I am a private candidate. Can I keep up?", a: "Yes. Private candidates join the same classes. The [self study plan](/blog/private-candidate-self-study-plan) helps too." },
    ],
    related: ["starting-from-zero", "join-in-the-middle-of-the-year", "teacher-or-self-study"],
  },
  {
    slug: "join-in-the-middle-of-the-year",
    question: "Can I join your classes in the middle of the year?",
    seoTitle: "Can I Join O Level or A Level Classes Mid Year?",
    description:
      "Often yes. Message me with your level, subjects and exam date, and I will tell you where the class is in the syllabus and what you would need to catch up on.",
    answer:
      "Often, yes. Classes for the May / June 2027 exams started on 2 November. If you want to join later, message me on WhatsApp with your level, your subjects and your exam date. I will tell you where the class is in the syllabus, what you would need to catch up on, and whether joining now makes sense for you.",
    sections: [
      {
        title: "What do I need to tell you?",
        bullets: [
          "Your level: O Level / IGCSE, AS or A2.",
          "Your subjects and syllabus codes.",
          "Your exam series: May / June or October / November.",
          "What you have covered so far, at school or on your own.",
        ],
      },
      {
        title: "How would I catch up?",
        paras: [
          "Usually by joining the live class where it is now, and covering the earlier topics alongside it with the notes, flashcards and past papers by topic in the portal. I tell you which earlier topics matter most for your paper.",
        ],
      },
      {
        title: "Is it ever too late?",
        paras: [
          "Sometimes the honest answer is to sit a later exam series. If that is the case for you, I will say so, and tell you why.",
        ],
      },
    ],
    faq: [
      { q: "Is the free trial open mid year too?", a: "Yes. Book it the same way and sit in the class at your level." },
      { q: "Can I join just for past paper practice?", a: "Message me. March and April are a dedicated past paper window." },
    ],
    related: ["finish-syllabus-in-time", "what-if-i-miss-a-class", "starting-from-zero"],
  },
  {
    slug: "parents-talk-to-teacher-first",
    question: "Can my parents talk to you before I join?",
    seoTitle: "Can Parents Talk to the Teacher Before Joining?",
    description:
      "Of course. Most families start that way. Your parents can message me on WhatsApp for a short call before you decide anything, and ask whatever they want.",
    answer:
      "Of course. Most families start that way. Your parents can message me on WhatsApp and I am happy to have a short call before you decide anything. They can ask about the classes, the weekly tests, the fees for your subjects, or anything else. I answer everything myself.",
    sections: [
      {
        title: "What do parents usually ask?",
        bullets: [
          "How the classes run, and when.",
          "How the weekly tests are marked, and what feedback looks like.",
          "What happens if a class is missed.",
          "The fee for their child's level and subjects. I share it privately on WhatsApp.",
        ],
      },
      {
        title: "How do parents see progress?",
        paras: [
          "Through the weekly tests. Each one is marked by me, with written feedback on the mistakes that cost marks, so progress is something you can see, not a guess. Parents can message me at any time to ask how things are going.",
        ],
      },
      {
        title: "Can a parent sit in on the trial?",
        paras: ["Ask me when you book. The trial is a real class, so it shows exactly how lessons work."],
      },
    ],
    faq: [
      { q: "Who will my child be talking to?", a: "Me. I teach every class and mark every test myself. No rotating teachers." },
      { q: "Can we talk in Urdu?", a: "Yes. English, Urdu, or a mix of both, whatever is easier." },
    ],
    related: ["how-online-classes-work", "in-person-classes-rawalpindi-islamabad", "join-from-outside-pakistan"],
  },
  {
    slug: "cambridge-or-edexcel-which-board",
    question: "Cambridge or Edexcel: how do I know which exam board I am on?",
    seoTitle: "Cambridge or Edexcel? How to Tell Which Board You Sit",
    description:
      "Look at your syllabus code. Cambridge codes are four numbers, like 0452 or 9706. Edexcel International GCSE codes start with 4 (4AC1), A Level units with W.",
    answer:
      "Look at the code on your school timetable, statement of entry or textbook. Cambridge codes are four numbers, such as 0452, 7707 or 9706. Pearson Edexcel codes mix letters and numbers, starting with 4 for International GCSE (4AC1) or W for International A Level units (WAC11). I teach both.",
    sections: [
      {
        title: "Which codes are which?",
        table: {
          caption: "Exam board codes for Accounting, Business and Economics",
          head: ["Subject", "Cambridge", "Pearson Edexcel"],
          rows: [
            ["Accounting", "IGCSE 0452, O Level 7707, AS and A Level 9706", "International GCSE 4AC1"],
            ["Business", "IGCSE 0264 (was 0450), O Level 7081 (was 7115), AS and A Level 9609", "International GCSE 4BS1"],
            ["Economics", "IGCSE 0455, O Level 2281, AS and A Level 9708", "International GCSE 4EC1"],
          ],
        },
        paras: [
          "International A Level units are coded by subject, such as WAC11 for Accounting and WEC11 for Economics.",
        ],
      },
      {
        title: "Is IGCSE the same as O Level?",
        paras: [
          "They are two separate Cambridge qualifications at the same level, and in my three subjects the 2027 papers are identical. The full answer is in [IGCSE vs O Level](/blog/igcse-vs-o-level-difference).",
        ],
      },
      {
        title: "Where are the syllabus checklists?",
        paras: [
          "Cambridge checklists are on the [syllabus page](/syllabus) and Edexcel ones on the [Edexcel syllabus page](/syllabus/edexcel).",
        ],
      },
    ],
    faq: [
      { q: "Still not sure which board you are on?", a: "Tell me your school on WhatsApp and I will check." },
      { q: "Is Edexcel easier than Cambridge?", a: "Neither is simply easier. The papers are built differently, so practise with your own board's past papers." },
    ],
    related: ["how-online-classes-work", "starting-from-zero", "accounting-vs-business-vs-economics"],
  },
  {
    slug: "teacher-or-self-study",
    question: "Do I need a teacher for O Level or A Level, or can I self study?",
    seoTitle: "Do I Need a Teacher for O Level, or Can I Self Study?",
    description:
      "You can self study, and many private candidates do. What you cannot easily do alone is mark your own written answers. Here is what to use, and when to get help.",
    answer:
      "You can self study, and many private candidates do. The syllabus, past papers and mark schemes are all free. What is hard to do alone is mark your own written answers honestly, so the same mistakes repeat. If your marks stop rising, that is usually the reason, and it is what a teacher fixes.",
    sections: [
      {
        title: "What do I need to self study?",
        bullets: [
          "The syllabus checklist for your code, from the [syllabus page](/syllabus).",
          "Past papers with mark schemes, sorted by topic, on the [past papers page](/past-papers).",
          "The [examiner reports](/past-papers/examiner-reports), which say where students lose marks.",
          "A week by week plan from the [revision planner](/tools/revision-planner).",
        ],
      },
      {
        title: "Where does self study usually go wrong?",
        paras: [
          "In the written answers. In Economics and Business, the marks are for the chain of reasoning and for applying it to the question. In Accounting, they are for the layout as well as the figures. A mark scheme lists what to include, but it cannot tell you what you missed in your own words.",
          "If you study alone, compare every answer to the mark scheme line by line, and read the examiner report for that paper.",
        ],
      },
      {
        title: "When is a teacher worth it?",
        bullets: [
          "Your marks have stayed the same for a few weeks.",
          "You understand the topic but lose marks in the answers.",
          "You are starting a subject from zero with limited time.",
        ],
        paras: [
          "That is what my weekly tests are for: I mark them myself and show you the exact mistake. You can try a class first with the free trial lesson.",
        ],
      },
    ],
    faq: [
      { q: "Can I sit Cambridge exams without a school?", a: "Yes, as a private candidate through a registered exam centre. The [private candidate guide](/private-candidates/pakistan) explains how in Pakistan." },
      { q: "Is YouTube enough?", a: "It is enough to understand topics. It cannot mark your answers." },
    ],
    related: ["starting-from-zero", "finish-syllabus-in-time", "how-online-classes-work"],
  },
  {
    slug: "accounting-vs-business-vs-economics",
    kind: "comparison",
    question: "Accounting vs Business vs Economics: which subject should I take?",
    seoTitle: "Accounting vs Business vs Economics: Which to Take?",
    description:
      "Accounting is numbers and formats, Economics is diagrams and reasoning, Business is applying ideas to a case. Compare the 2027 papers and pick the right one.",
    answer:
      "Pick Accounting if you like numbers, rules and getting a right answer. Pick Economics if you like explaining why things happen, with diagrams and chains of reasoning. Pick Business if you like applying ideas to a real company in a case study. All three work well together, and at IGCSE and O Level none needs earlier study.",
    sections: [
      {
        title: "How are the IGCSE and O Level papers different?",
        paras: ["These come from the Cambridge syllabuses for 2027 to 2029. IGCSE and O Level sit the same papers in each subject."],
        table: {
          caption: "IGCSE and O Level papers from 2027",
          head: ["Subject", "Paper 1", "Paper 2"],
          rows: [
            ["Accounting 0452 / 7707", "40 multiple choice questions, 1 hour 30 minutes, 30%", "Structured written paper, 100 marks, 1 hour 45 minutes, 70%"],
            ["Economics 0455 / 2281", "40 multiple choice questions, 1 hour, 30%", "Structured questions, 80 marks, 2 hours, 70%"],
            ["Business 0264 / 7081", "Short answer and data response, 80 marks, 1 hour 30 minutes, 50%", "Case study, 80 marks, 1 hour 30 minutes, 50%"],
          ],
        },
      },
      {
        title: "What is each subject like day to day?",
        table: {
          caption: "What each subject asks of you",
          head: ["", "What you do", "Where marks are lost"],
          rows: [
            ["Accounting", "Prepare statements in set formats, calculate, then comment on the figures", "Layout, labels and one wrong figure carried through"],
            ["Economics", "Explain causes and effects step by step, with diagrams, then judge", "Skipped steps in the reasoning, unlabelled diagrams"],
            ["Business", "Apply ideas to the company in the question, then recommend", "General answers that never mention the case"],
          ],
        },
      },
      {
        title: "Which one is easiest?",
        paras: [
          "None of them is easy, and the hardest is the one that does not suit how you think. If you like maths, Accounting usually feels most natural. If you like writing and arguing, Economics or Business will. Business has no multiple choice paper, so every mark comes from written answers.",
        ],
      },
      {
        title: "Which is best for A Level and university?",
        paras: [
          "All three continue at AS and A Level (9706, 9609 and 9708). Economics leads naturally to economics degrees, Accounting to accounting, ACCA and finance routes, and Business to business and management. Check the entry rules of the course you want, since they change by university. More on the jump in [O Level to A Level](/blog/o-level-to-a-level-accounting-business-economics).",
        ],
      },
      {
        title: "Can I take all three?",
        paras: [
          "Yes, and many students do. They share ideas, such as costs, revenue and profit, so each one helps the others. My classes run all three at each level.",
        ],
      },
    ],
    faq: [
      { q: "Is Accounting harder than Economics?", a: "Not harder, just different. Accounting rewards practice on formats; Economics rewards clear reasoning in writing." },
      { q: "Do I need maths for Economics?", a: "Basic maths: percentages, reading graphs and simple calculations." },
      { q: "Can I switch subject after starting?", a: "Usually early in the course, depending on your school. Ask your school first, then message me about the classes." },
      { q: "Can I try a class before I choose?", a: "Yes. Book the free trial lesson in any of the three subjects." },
    ],
    related: ["starting-from-zero", "cambridge-or-edexcel-which-board", "teacher-or-self-study"],
  },
];

ASKED_QUESTIONS.push(...MORE_QUESTIONS);

export const askedQuestion = (slug: string) => ASKED_QUESTIONS.find((q) => q.slug === slug) ?? null;
export const askedPath = (slug: string) => `/questions/${slug}`;
