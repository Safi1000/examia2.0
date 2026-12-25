/**
 * The second round of question pages (10 Dec 2026). Same rules as
 * lib/asked-questions.ts: answer first, facts only from the site, brand.md or
 * Cambridge and Pearson documents on disk, no fees, no class size wording.
 */
import type { AskedQuestion } from "@/lib/asked-questions";
import { classDaysWords } from "@/lib/timetable";

export const MORE_QUESTIONS: AskedQuestion[] = [
  // About me and the classes
  {
    slug: "who-is-hamza-teaches",
    question: "Who is Hamza Teaches?",
    seoTitle: "Who Is Hamza Teaches? Accounting, Business, Economics",
    description:
      "Hamza Teaches is Hamza Sadakat, ACCA Affiliate, who teaches O Level, IGCSE and A Level Accounting, Business and Economics in Rawalpindi, Islamabad and online.",
    answer:
      "Hamza Teaches is me, Hamza Sadakat, an ACCA Affiliate based in Rawalpindi. I teach three subjects and only three: Accounting, Business and Economics, for Cambridge O Level, IGCSE, AS and A Level and the Pearson Edexcel equivalents. I teach in person in Rawalpindi and Islamabad, and live online across Pakistan and the Gulf.",
    sections: [
      {
        title: "What do you teach, exactly?",
        bullets: [
          "Accounting: IGCSE 0452, O Level 7707, AS and A Level 9706.",
          "Business: IGCSE 0264, O Level 7081, AS and A Level 9609.",
          "Economics: IGCSE 0455, O Level 2281, AS and A Level 9708.",
          "Pearson Edexcel International GCSE and International A Level in the same three subjects.",
        ],
      },
      {
        title: "Who teaches the classes?",
        paras: [
          "I do. I am qualified in the subjects I teach. No rotating teachers: the person who teaches your class is the person who marks your test and answers your messages.",
          "I have taught more than 100 students over at least four years. More about me is on the [about page](/about).",
        ],
      },
      {
        title: "What is on this website?",
        paras: [
          "Free resources for students in my three subjects: [past papers](/past-papers) sorted by topic, [syllabus checklists](/syllabus), [grade thresholds](/grade-thresholds), [key terms](/key-terms), free [tools](/tools) and articles on how each paper is marked.",
        ],
      },
      {
        title: "Is Hamza Teaches the same as other teachers called Hamza?",
        paras: [
          "No. Hamza Teaches is only me, on hamzateaches.com and @hamzateaches on Instagram. My surname is spelled Sadakat.",
        ],
      },
    ],
    faq: [
      { q: "Where is Hamza Teaches based?", a: "Rawalpindi, Pakistan. I teach in person in Rawalpindi and Islamabad and online everywhere else." },
      { q: "Is Hamza Teaches an academy?", a: "No. It is one teacher. Not a franchise, not a lecture hall." },
      { q: "How do I contact Hamza Teaches?", a: "Message me on WhatsApp from any page on this site. I answer everything myself." },
    ],
    related: ["subjects-levels-exam-boards", "how-online-classes-work", "in-person-classes-rawalpindi-islamabad"],
  },
  {
    slug: "subjects-levels-exam-boards",
    question: "Which subjects, levels and exam boards do you teach?",
    seoTitle: "Subjects, Levels and Exam Boards I Teach",
    description:
      "Accounting, Business and Economics for Cambridge O Level, IGCSE, AS and A Level, and Pearson Edexcel International GCSE and A Level. Every code listed here.",
    answer:
      "Accounting, Business and Economics. For Cambridge, that is O Level, IGCSE, AS and A Level. For Pearson Edexcel, it is International GCSE and International A Level. I teach no other subjects, which is why I can go deep in these three.",
    sections: [
      {
        title: "Which Cambridge codes?",
        table: {
          caption: "Cambridge syllabus codes I teach",
          head: ["Subject", "IGCSE and O Level", "AS and A Level"],
          rows: [
            ["Accounting", "0452 and 7707", "9706"],
            ["Business", "0264 (was 0450) and 7081 (was 7115)", "9609"],
            ["Economics", "0455 and 2281", "9708"],
          ],
        },
      },
      {
        title: "Which Edexcel qualifications?",
        paras: [
          "Pearson Edexcel International GCSE Accounting 4AC1, Business 4BS1 and Economics 4EC1, and International A Level Accounting, Business and Economics. The checklists are on the [Edexcel syllabus page](/syllabus/edexcel). Send me your specification on WhatsApp before the trial so I can check the match.",
        ],
      },
      {
        title: "How are the classes split?",
        paras: [
          "By level: O Level and IGCSE together, AS, and A2. O Level and IGCSE sit the same papers in my three subjects, so they share a class. The weekly times are on the [online classes page](/online-classes).",
        ],
      },
    ],
    faq: [
      { q: "Do you teach maths or other subjects?", a: "No. Only Accounting, Business and Economics." },
      { q: "Do you teach the old 0450 and 7115 Business codes?", a: "They became 0264 and 7081 from 2027. I teach the new syllabus." },
      { q: "Not sure which board you are on?", a: "Read [Cambridge or Edexcel](/questions/cambridge-or-edexcel-which-board), or tell me your school and I will check." },
    ],
    related: ["cambridge-or-edexcel-which-board", "who-is-hamza-teaches", "how-online-classes-work"],
  },
  {
    slug: "is-the-free-trial-really-free",
    question: "Is the free trial lesson really free?",
    seoTitle: "Is the Free Trial Lesson Really Free? Yes, Here Is How",
    description:
      "Yes. You pick a subject, a level and a time, and take a full lesson free. If you like it, message me. If not, that is fine. I will not chase you.",
    answer:
      "Yes. You pick a subject, a level and a time, and take a full lesson in a real class at your level. There is nothing to pay and nothing to sign. If you like it, message me. If not, that is fine. I will not chase you.",
    sections: [
      {
        title: "What happens in the trial?",
        paras: [
          "You join a real class, not a sales call. You see how I teach, how the lesson is set out, and how the weekly tests work. You can ask anything before you decide.",
        ],
      },
      {
        title: "How do I book it?",
        bullets: [
          "Tap Book free trial on any page.",
          "Choose your subject and your level.",
          "Pick a time. The calendar shows times in your own time zone.",
        ],
      },
      {
        title: "What happens after?",
        paras: [
          "If you want to join, message me and I send you the fee for your subjects on WhatsApp. Fees depend on your level and how many subjects you take. If you do not message, you will not hear from me again.",
        ],
      },
    ],
    faq: [
      { q: "Can I try more than one subject?", a: "Message me and I will tell you what is possible." },
      { q: "Can my parents ask questions first?", a: "Yes. Read [can my parents talk to you first](/questions/parents-talk-to-teacher-first)." },
      { q: "Is the trial free for Edexcel students too?", a: "Send me your specification on WhatsApp first and I will tell you how the trial works for your board." },
    ],
    related: ["how-online-classes-work", "parents-talk-to-teacher-first", "join-for-one-subject"],
  },
  {
    slug: "join-for-one-subject",
    question: "Can I join your classes for just one subject?",
    seoTitle: "Can I Join O Level or A Level Classes for One Subject?",
    description:
      "Yes. You join only the subjects you need, at your level. Each subject is its own 40 minute class, so taking one subject means one class a day.",
    answer:
      `Yes. You join only the subjects you need. Each subject is its own 40 minute class at your level, so if you take one subject, you join one class a day, ${classDaysWords()}. You can add a subject later if you want to.`,
    sections: [
      {
        title: "Why do students take only one subject?",
        bullets: [
          "Their school teaches the other subjects well, and one is the problem.",
          "They are a private candidate who needs help with the subject they find hardest.",
          "They are retaking one subject.",
        ],
      },
      {
        title: "Does one subject get the full course?",
        paras: [
          "Yes. The full syllabus plus past papers, the recording of every class, the weekly test I mark, and a direct line to me. Nothing is cut because you take one subject.",
        ],
      },
      {
        title: "Which subject should I pick?",
        paras: [
          "The one where your marks are furthest from where you want them. If you are still choosing subjects, read [Accounting vs Business vs Economics](/questions/accounting-vs-business-vs-economics).",
        ],
      },
    ],
    faq: [
      { q: "Does the fee change with the number of subjects?", a: "Yes. Fees depend on your level and how many subjects you take. I send them privately on WhatsApp." },
      { q: "Can I add a second subject later?", a: "Yes. Message me and I will tell you what the class has covered so far." },
    ],
    related: ["is-the-free-trial-really-free", "how-online-classes-work", "private-candidates-join"],
  },
  {
    slug: "private-candidates-join",
    question: "Can private candidates join your classes?",
    seoTitle: "Classes for O Level and A Level Private Candidates",
    description:
      "Yes. Private candidates join the same live classes as school students, and every weekly test is marked by me with written feedback. Here is how it works.",
    answer:
      "Yes. Private candidates join the same live classes as school students. Many private candidates have no teacher to mark their written answers, which is exactly what my weekly tests are for: I mark each one myself, with written feedback on the mistakes that cost marks.",
    sections: [
      {
        title: "What does a private candidate need besides classes?",
        bullets: [
          "An exam entry through a registered exam centre. In Pakistan, the [private candidate guide](/private-candidates/pakistan) explains each step.",
          "The syllabus checklist for your code, from the [syllabus page](/syllabus).",
          "Past papers with mark schemes, sorted by topic, on the [past papers page](/past-papers).",
          "A weekly plan. The [self study plan](/blog/private-candidate-self-study-plan) shows one.",
        ],
      },
      {
        title: "Do you help with registration?",
        paras: [
          "I do not register you, but the guides on this site walk through it, and you can ask me anything about it on WhatsApp. Abroad, read the guides for the [UAE](/private-candidates/uae) and [Saudi Arabia](/private-candidates/saudi-arabia).",
        ],
      },
      {
        title: "Can I join only for exam practice?",
        paras: [
          "Message me. March and April are a dedicated past paper window before the May / June exams.",
        ],
      },
    ],
    faq: [
      { q: "Can I sit A Level as a private candidate?", a: "Yes. Cambridge syllabuses state that private candidates can enter." },
      { q: "Do private candidates get the same tests?", a: "Yes. The same weekly tests, marked by me." },
    ],
    related: ["teacher-or-self-study", "finish-syllabus-in-time", "join-for-one-subject"],
  },
  {
    slug: "how-to-choose-a-teacher",
    question: "How do I choose an O Level or A Level teacher?",
    seoTitle: "How to Choose an O Level or A Level Teacher",
    description:
      "Check four things: who marks your written answers, whether they teach your exact syllabus code, how they use past papers, and whether you can try a class first.",
    answer:
      "Check four things. Who marks your written answers, and how often. Whether they teach your exact syllabus code. How they use past papers and mark schemes. And whether you can sit in a real class before paying. One real lesson tells you a lot.",
    sections: [
      {
        title: "What should I ask before joining?",
        bullets: [
          "Do you teach my code, for example 7707 or 9708, and the current syllabus?",
          "Who marks my tests, and what feedback do I get?",
          "What happens if I miss a class?",
          "When do we start past papers?",
          "Can I try a class first?",
        ],
      },
      {
        title: "Why does marking matter most?",
        paras: [
          "Many marks are lost not on knowing the syllabus but between knowing it and writing the answer the examiner wants. You only find that gap when someone who knows the mark scheme marks your answers and shows you the exact mistake.",
        ],
      },
      {
        title: "What are the warning signs?",
        bullets: [
          "Promised grades. Nobody can promise a grade.",
          "Notes and lectures, but no marked practice.",
          "A different person teaching each week.",
          "No way to try before paying.",
        ],
      },
      {
        title: "How do I judge mine?",
        paras: [
          "Book the free trial lesson and judge it against this list. If it is not right for you, that is fine.",
        ],
      },
    ],
    faq: [
      { q: "Is an academy better than a single teacher?", a: "Not by default. Read [online classes vs an academy](/questions/online-classes-vs-academy)." },
      { q: "Are recorded courses enough?", a: "Read [live classes vs recorded courses](/questions/live-classes-vs-recorded-courses)." },
    ],
    related: ["teacher-or-self-study", "online-classes-vs-academy", "is-the-free-trial-really-free"],
  },

  // Studying and exams
  {
    slug: "how-many-past-papers-should-i-do",
    question: "How many past papers should I do for O Level or A Level?",
    seoTitle: "How Many Past Papers Should I Do for O Level or A Level?",
    description:
      "Enough to stop repeating the same mistake, which matters more than a number. Start topic by topic early, then full papers under time in the last two months.",
    answer:
      "Fewer than you think, marked better than you think. The number matters less than what you do after each paper. Start with past paper questions topic by topic as soon as you finish each topic, then sit full papers under time in the last two months. Mark every one against the mark scheme.",
    sections: [
      {
        title: "When should I start past papers?",
        paras: [
          "As soon as you finish a topic, do the past paper questions on that topic. The [past papers by topic](/past-papers/topics) pages group them for you. Full papers under time come later, once most of the syllabus is covered. In my classes that is March and April.",
        ],
      },
      {
        title: "What do I do after each paper?",
        bullets: [
          "Mark it against the mark scheme, line by line.",
          "Write down every mark you lost and why, in one line each.",
          "Read the examiner report for that paper. They are on the [examiner reports page](/past-papers/examiner-reports).",
          "Redo the questions you lost marks on a week later.",
        ],
      },
      {
        title: "How do I know I have done enough?",
        paras: [
          "When the mistakes you write down stop being new. If the same mistake keeps coming back, more papers will not fix it. Someone needs to show you what the examiner wanted.",
        ],
      },
    ],
    faq: [
      { q: "Should I do the oldest papers first?", a: "Use older papers for topic practice and keep the newest ones for full timed papers near the exam." },
      { q: "Are old papers still useful for the 2027 syllabus?", a: "Mostly yes. Read [are old past papers still useful](/questions/old-past-papers-2027-syllabus)." },
      { q: "Which topics come up most?", a: "Each paper's most repeated topics are listed on its [past papers page](/past-papers)." },
    ],
    related: ["last-week-before-the-exam", "finish-syllabus-in-time", "old-past-papers-2027-syllabus"],
  },
  {
    slug: "last-week-before-the-exam",
    question: "What should I do in the last week before my O Level or A Level exam?",
    seoTitle: "The Last Week Before Your O Level or A Level Exam",
    description:
      "Do timed past papers, go through your list of lost marks, learn the definitions and formats, and sleep. Do not start new notes or new topics now.",
    answer:
      "Do timed past papers, go back over the marks you have lost before, learn your definitions and formats until they are automatic, and sleep properly. Do not start new notes or new resources in the last week. The marks now come from fixing mistakes you already know about.",
    sections: [
      {
        title: "What should each day look like?",
        bullets: [
          "One full past paper under exam time, or two for a short paper.",
          "Mark it straight away against the mark scheme.",
          "Go through your list of lost marks from earlier papers.",
          "Learn key terms and formats: the [key terms](/key-terms) and [formula sheets](/tools/formula-sheet) help here.",
        ],
      },
      {
        title: "What should I stop doing?",
        bullets: [
          "Making new notes.",
          "Watching long videos on topics you already know.",
          "Comparing yourself with friends.",
          "Studying late the night before.",
        ],
      },
      {
        title: "What about the exam day itself?",
        paras: [
          "Check your exam time and centre the day before; your dates are on the [exam timetable](/tools/exam-timetable). Read every question twice, look at the marks for each part, and write as much as the marks ask for, no more.",
        ],
      },
    ],
    faq: [
      { q: "I get 60s in my mocks. Can I still improve in a week?", a: "Yes, a little, by fixing the mistakes you repeat. Big jumps come from weeks of marked practice, not one week." },
      { q: "Should I memorise mark scheme answers?", a: "Learn the definitions and formats. For longer answers, learn the structure, because the questions change." },
    ],
    related: ["how-many-past-papers-should-i-do", "how-many-hours-should-i-study", "finish-syllabus-in-time"],
  },
  {
    slug: "how-many-hours-should-i-study",
    question: "How many hours a day should I study for O Level or A Level?",
    seoTitle: "How Many Hours a Day Should I Study for O or A Level?",
    description:
      "There is no magic number. Short, focused sessions every day beat long weekends, and answering questions beats reading notes. Here is how to plan a week.",
    answer:
      "There is no magic number. What works is a little every day, focused, with questions rather than reading. A student who answers past paper questions for a focused hour a day usually gains more than one who reads notes for five hours on Sunday. Plan by tasks finished, not hours sat.",
    sections: [
      {
        title: "How do I plan a week?",
        bullets: [
          "List the topics for each subject from your [syllabus checklist](/syllabus).",
          "Give each study session one task, for example \"20 multiple choice questions on elasticity, marked\".",
          "Keep one session a week to redo questions you got wrong.",
          "Use the [revision planner](/tools/revision-planner) to spread topics up to your exam date.",
        ],
      },
      {
        title: "What counts as real study?",
        paras: [
          "Anything where you have to produce an answer and check it: past paper questions, writing out a format from memory, explaining a diagram aloud, flashcards. Reading and highlighting feel like work but leave little behind.",
        ],
      },
      {
        title: "What if I fall behind?",
        paras: [
          "Do not try to catch up in one long day. Add one extra short session a day for a week or two. If you are far behind, read [can I finish the syllabus in time](/questions/finish-syllabus-in-time).",
        ],
      },
    ],
    faq: [
      { q: "Should I study more near the exam?", a: "Yes, but by adding timed past papers, not by studying late at night." },
      { q: "Is studying with music okay?", a: "Do whatever keeps you on the task. Test it: if you finish fewer questions, turn it off." },
    ],
    related: ["last-week-before-the-exam", "finish-syllabus-in-time", "how-many-past-papers-should-i-do"],
  },
  {
    slug: "when-are-cambridge-results",
    question: "When are Cambridge O Level and A Level results announced?",
    seoTitle: "When Are Cambridge O Level and A Level Results Out?",
    description:
      "November 2026 results: AS and A Level on 7 January 2027, O Level and IGCSE on 14 January 2027. Here is what to check on results day and what comes next.",
    answer:
      "For the November 2026 series, Cambridge releases AS and A Level results on 7 January 2027, and O Level and IGCSE results on 14 January 2027. Cambridge publishes these dates in its key dates document for each series. Your school or exam centre gives you your results.",
    sections: [
      {
        title: "November 2026 results days",
        table: {
          caption: "Cambridge results days for the November 2026 series",
          head: ["Qualification", "Results day"],
          rows: [
            ["AS and A Level", "7 January 2027"],
            ["O Level and IGCSE", "14 January 2027"],
          ],
        },
        paras: [
          "Source: Cambridge International, key dates for the November 2026 series.",
        ],
      },
      {
        title: "What should I check on results day?",
        bullets: [
          "Your grade for each subject, and for A Level whether it is an AS or a full A Level result.",
          "The grade thresholds for your paper, to see how close you were to the next grade. They are on the [grade thresholds page](/grade-thresholds).",
          "Any deadline your school or centre gives for a review of marking.",
        ],
      },
      {
        title: "What if my grade is lower than I expected?",
        paras: [
          "First check how many marks you were from the next grade. If it is very close, read [is a Cambridge remark worth it](/blog/cambridge-remark-review-of-marking-is-it-worth-it). If you are thinking of retaking, ask your centre about the next series. I wrote one calm page with [all three choices and their dates](/results-day).",
        ],
      },
    ],
    faq: [
      { q: "When are grade thresholds published?", a: "On results day. Cambridge says the grade thresholds for a series go on its School Support Hub for teachers on the day results are issued." },
      { q: "Can I get my results online?", a: "Ask your school or exam centre how they share results." },
    ],
    related: ["may-june-vs-october-november", "how-many-past-papers-should-i-do", "as-level-vs-a-level"],
  },

  // Is it hard?
  {
    slug: "is-accounting-hard",
    question: "Is O Level and A Level Accounting hard?",
    seoTitle: "Is O Level and A Level Accounting Hard? An Honest Answer",
    description:
      "Accounting feels hard at first because it is new, then becomes one of the most learnable subjects. Marks come from formats and practice, not talent.",
    answer:
      "Accounting feels hard for the first few weeks because almost everything is new: the words, the layouts, the rules. Then it becomes one of the most learnable subjects, because the same formats come back every year. Marks come from practice on those formats, not from talent or being good at maths.",
    sections: [
      {
        title: "Why does Accounting feel hard?",
        bullets: [
          "Double entry is a new way of thinking, and everything after it depends on it.",
          "One wrong figure early in a question can carry through the rest.",
          "Layouts matter: headings, labels and dates all earn marks.",
          "Theory questions ask you to explain in words, which surprises students who expected only numbers.",
        ],
      },
      {
        title: "Which topics do students find hardest?",
        paras: [
          "At O Level and IGCSE, many students find these harder: partnership accounts, clubs and societies, incomplete records, manufacturing accounts and limited companies. Each has its own format, and each is learnable with a worked example. The [accounting formats article](/blog/igcse-o-level-accounting-formats) sets them out.",
        ],
      },
      {
        title: "How do I make it easier?",
        bullets: [
          "Get double entry solid before anything else. The [double entry article](/blog/igcse-o-level-accounting-double-entry-0452-7707) starts from zero.",
          "Write formats from memory until they are automatic.",
          "Practise past paper questions topic by topic, marked against the mark scheme.",
          "Learn how the own figure rule works, so one slip does not cost the whole question: [how Paper 2 is marked](/blog/igcse-o-level-accounting-own-figure-rule-how-paper-2-is-marked).",
        ],
      },
    ],
    faq: [
      { q: "Do I need to be good at maths for Accounting?", a: "No. You need adding, subtracting, percentages and care. There is no algebra in the formats." },
      { q: "Is A Level Accounting harder than O Level?", a: "It goes further, with more topics and cost and management accounting. Read [O Level to A Level](/blog/o-level-to-a-level-accounting-business-economics)." },
    ],
    related: ["starting-from-zero", "accounting-vs-business-vs-economics", "is-economics-hard"],
  },
  {
    slug: "is-economics-hard",
    question: "Is O Level and A Level Economics hard?",
    seoTitle: "Is O Level and A Level Economics Hard? An Honest Answer",
    description:
      "Economics is easy to understand and hard to score in, because marks come from a full chain of reasoning and a judgement. Here is where the marks go.",
    answer:
      "Economics is easy to understand and harder to score in. Most students follow the ideas in class. The difficulty is writing them the way examiners mark: a full chain of reasoning, a correct diagram, and a judgement at the end. Once you learn that structure, Economics becomes very steady.",
    sections: [
      {
        title: "Why do students lose marks in Economics?",
        bullets: [
          "Skipping steps: jumping from cause to final effect without the links in between.",
          "Diagrams with missing labels, or not explained in the answer.",
          "Listing points instead of developing two or three properly.",
          "No judgement at the end of a discuss question.",
        ],
      },
      {
        title: "How are longer answers marked?",
        paras: [
          "Longer answers are marked for knowledge, analysis and evaluation. The articles on [IGCSE and O Level answers](/blog/how-to-answer-igcse-o-level-economics-questions) and [AS Level 8 and 12 mark answers](/blog/as-level-economics-9708-8-and-12-mark-answers) show the structure step by step.",
        ],
      },
      {
        title: "How do I make it easier?",
        bullets: [
          "Learn the key terms with their exact exam definitions: [key terms](/key-terms).",
          "Practise each diagram until you can draw and label it from memory: [economics diagrams](/tools/economics-diagrams).",
          "Write one answer a week and get it marked.",
        ],
      },
    ],
    faq: [
      { q: "Is there a lot of maths in Economics?", a: "Some: percentages, reading graphs and simple calculations like elasticity. The [elasticity calculator](/tools/elasticity-calculator) shows the working." },
      { q: "Why are Economics grade thresholds sometimes high?", a: "Thresholds depend on how hard each paper was. Read [grade thresholds explained](/blog/cambridge-grade-thresholds-explained)." },
    ],
    related: ["accounting-vs-business-vs-economics", "is-accounting-hard", "is-business-hard"],
  },
  {
    slug: "is-business-hard",
    question: "Is O Level and A Level Business hard?",
    seoTitle: "Is O Level and A Level Business Hard? An Honest Answer",
    description:
      "Business is often the easiest of the three to understand and easy to lose marks in, because answers must be about the business in the question.",
    answer:
      "Business is often the easiest of my three subjects to understand, and the easiest to lose marks in. The ideas are familiar from everyday life. The marks, though, go to answers that apply those ideas to the exact business in the question, then make a judgement. General answers score low however true they are.",
    sections: [
      {
        title: "Why do students lose marks in Business?",
        bullets: [
          "Answers that never mention the business, its numbers or its situation.",
          "Explaining a point without saying what it means for this business.",
          "Advantages and disadvantages, but no final recommendation.",
          "Calculations left without units or a comment.",
        ],
      },
      {
        title: "What are application marks?",
        paras: [
          "Marks for using the case: the business's product, its figures, its problem. The [application marks article](/blog/igcse-o-level-business-application-marks) shows how to earn them, and the [justify and evaluate article](/blog/igcse-business-0450-justify-evaluate-questions) covers the final parts.",
        ],
      },
      {
        title: "How do I make it easier?",
        bullets: [
          "In every answer, use at least one fact from the case.",
          "End every longer answer with a clear choice and a reason.",
          "Learn the formulas, such as break even: the [break even calculator](/tools/break-even-calculator) shows the working.",
        ],
      },
    ],
    faq: [
      { q: "Is A Level Business much harder than O Level?", a: "It asks for more evaluation and longer answers, especially in the A Level essays." },
      { q: "Is there maths in Business?", a: "A little: break even, ratios, investment appraisal at A Level. All are learnable formulas." },
    ],
    related: ["accounting-vs-business-vs-economics", "is-economics-hard", "is-accounting-hard"],
  },

  // Comparisons that need no exam figures
  {
    slug: "online-classes-vs-academy",
    kind: "comparison",
    question: "Online classes vs a local academy: which is better for O Level and A Level?",
    seoTitle: "Online Classes vs Academy for O Level and A Level",
    description:
      "Neither is better by default. Compare who teaches, who marks your work, travel time and recordings. Here is an honest side by side comparison.",
    answer:
      "Neither is better by default. What decides it is who teaches you, who marks your written answers, and how much time travel costs you. A good online class gives you the same live teaching without the commute, plus a recording. A good academy gives you a room and a routine. A weak one of either does neither.",
    sections: [
      {
        title: "How do they compare?",
        table: {
          caption: "Online classes compared with a local academy",
          head: ["", "Online classes", "Local academy"],
          rows: [
            ["Travel", "None", "Daily"],
            ["Missed class", "Watch the recording", "Depends: ask about recordings"],
            ["Who teaches", "Depends on the class: ask", "Depends: ask who teaches"],
            ["Marking", "Depends: ask who marks", "Depends: ask who marks"],
            ["Routine", "You need to show up on time at home", "The building gives you one"],
          ],
        },
      },
      {
        title: "Who does better online?",
        paras: [
          "Students with long commutes, students in cities with few good options, private candidates, and anyone who wants to rewatch a class. Online works when the class is live and you keep your camera and attention on it.",
        ],
      },
      {
        title: "Who does better in a room?",
        paras: [
          "Students who cannot focus at home. If that is you, I also teach in person in Rawalpindi and Islamabad: read [in person classes](/questions/in-person-classes-rawalpindi-islamabad).",
        ],
      },
      {
        title: "What matters more than the format?",
        paras: [
          "Marked practice. Ask any teacher, online or in an academy, who marks your answers and how often. Read [how to choose a teacher](/questions/how-to-choose-a-teacher).",
        ],
      },
    ],
    faq: [
      { q: "Are online classes as good as in person?", a: "They can be, if they are live and your work is marked. The teaching is the same; the room is different." },
      { q: "Can I try online first?", a: "Yes. Book the free trial lesson and see a real class." },
    ],
    related: ["how-to-choose-a-teacher", "live-classes-vs-recorded-courses", "in-person-classes-rawalpindi-islamabad"],
  },
  {
    slug: "live-classes-vs-recorded-courses",
    kind: "comparison",
    question: "Live classes vs recorded courses: which is better for O Level and A Level?",
    seoTitle: "Live Classes vs Recorded Courses for O and A Level",
    description:
      "Recorded courses explain topics well. Live classes add questions, pace and marking. Here is what each does, and which one suits which student.",
    answer:
      "Recorded courses are good at explaining a topic, and you can watch them any time. Live classes add three things a recording cannot: you can ask a question the moment you are lost, someone keeps you on pace, and your written answers get marked. For most students, the marking is what moves the grade.",
    sections: [
      {
        title: "How do they compare?",
        table: {
          caption: "Live classes compared with recorded courses",
          head: ["", "Live classes", "Recorded courses"],
          rows: [
            ["Ask questions", "In the class", "Usually not"],
            ["Pace", "Set for you, to the exam", "Up to you"],
            ["Marking of your answers", "Depends on the class: ask", "Usually not"],
            ["Watch any time", "Only the recording", "Yes"],
          ],
        },
      },
      {
        title: "Who suits recorded courses?",
        paras: [
          "Disciplined students who mostly need topics explained and already know how to write exam answers. They are also good for revising a topic you have already been taught.",
        ],
      },
      {
        title: "Who suits live classes?",
        paras: [
          "Students starting from zero, students whose marks have stopped rising, and anyone who struggles to keep a schedule alone. My classes are live, and every class is also recorded for 48 hours, so you get both.",
        ],
      },
    ],
    faq: [
      { q: "Is YouTube enough for O Level?", a: "It is enough to understand topics. It cannot mark your answers. Read [teacher or self study](/questions/teacher-or-self-study)." },
      { q: "Can I use both?", a: "Yes. Many students learn in class and use videos to revise." },
    ],
    related: ["online-classes-vs-academy", "teacher-or-self-study", "how-to-choose-a-teacher"],
  },

  // Exam structure and Cambridge rules (facts from the 2026 to 2028 syllabuses, lib/edexcel.ts, lib/grade-thresholds.ts)
  {
    slug: "as-level-vs-a-level",
    kind: "comparison",
    question: "AS Level vs A Level: what is the difference?",
    seoTitle: "AS Level vs A Level: What Is the Difference?",
    description:
      "AS Level is the first half of the A Level: Papers 1 and 2, graded a to e. The full A Level adds Papers 3 and 4 and is graded A* to E. Here is how it works.",
    answer:
      "AS Level is the first half of the A Level. In Accounting 9706, Business 9609 and Economics 9708 you sit Papers 1 and 2 for AS, graded a to e. The full A Level adds Papers 3 and 4, and is graded A* to E. You can stop at AS, or carry your AS result forward and finish the A Level later.",
    sections: [
      {
        title: "How do the papers split?",
        table: {
          caption: "AS and A Level papers in 9706, 9609 and 9708",
          head: ["Subject", "AS Level (Papers 1 and 2)", "A Level adds (Papers 3 and 4)"],
          rows: [
            ["Accounting 9706", "Multiple choice, 1 hour; Fundamentals of Accounting, 1 hour 45 minutes", "Financial Accounting, 1 hour 30 minutes; Cost and Management Accounting, 1 hour"],
            ["Business 9609", "Business Concepts 1, 1 hour 15 minutes; Business Concepts 2, 1 hour 30 minutes", "Business Decision Making, 1 hour 45 minutes; Business Strategy, 1 hour 15 minutes"],
            ["Economics 9708", "Multiple choice, 1 hour; Data Response and Essays, 2 hours", "Multiple choice, 1 hour 15 minutes; Data Response and Essays, 2 hours"],
          ],
        },
        paras: ["From the Cambridge syllabuses for 2026 to 2028. The AS papers make up half of the A Level in all three subjects."],
      },
      {
        title: "How are they graded?",
        paras: [
          "Cambridge grades AS Level from a to e, and A Level from A* to E. There is no A* at AS. Cambridge suggests about 180 guided learning hours for an AS Level and about 360 for a full A Level.",
        ],
      },
      {
        title: "What is A2?",
        paras: [
          "A2 is the name schools use for the second year: Papers 3 and 4. It is not a separate qualification. A2 papers assume you know the AS content.",
        ],
      },
      {
        title: "Can I stop at AS?",
        paras: [
          "Yes. AS Level is a qualification of its own. If you continue, Cambridge lets you carry your AS forward and complete the A Level within 13 months. An AS from November 2026 works up to November 2027. Read [can I do A Level in one year](/questions/a-level-in-one-year) for the three routes.",
        ],
      },
    ],
    faq: [
      { q: "Is AS Level worth half an A Level?", a: "In these three syllabuses, the AS papers carry half of the A Level marks." },
      { q: "Can I retake AS to improve my A Level?", a: "Yes, but a new AS on its own doesn't change an A Level you already have. You sit the A2 papers again too. If your old AS is less than 13 months old, ask your school for the best of both entry, so Cambridge counts whichever AS marks are better." },
    ],
    related: ["a-level-in-one-year", "a-level-without-o-level", "a-level-accounting-vs-economics"],
  },
  {
    slug: "a-level-in-one-year",
    question: "Can I do A Level in one year?",
    seoTitle: "Can I Do A Level in One Year? The Three Cambridge Routes",
    description:
      "Yes, Cambridge allows all four A Level papers in one exam series. Most students stage it over two years. Here are the three routes and who each suits.",
    answer:
      "Yes. Cambridge allows you to sit all four A Level papers in the same exam series. Many students take the staged route instead: AS papers in the first year, then Papers 3 and 4 the next year. A one year A Level is possible, but it means learning about 360 guided hours of content in one go.",
    sections: [
      {
        title: "What are the three routes?",
        table: {
          caption: "Cambridge routes for 9706, 9609 and 9708",
          head: ["Route", "What you sit", "Result"],
          rows: [
            ["AS Level only", "Papers 1 and 2 in the same series", "AS Level, a to e"],
            ["Staged A Level", "Papers 1 and 2 in year one, Papers 3 and 4 in year two", "A Level, A* to E"],
            ["A Level in one series", "All four papers in the same series", "A Level, A* to E"],
          ],
        },
        paras: ["From the Cambridge syllabuses for Accounting 9706, Business 9609 and Economics 9708, 2026 to 2028."],
      },
      {
        title: "Who suits the one year route?",
        bullets: [
          "Private candidates who already know part of the content.",
          "Students retaking after a weaker result, who have covered everything once.",
          "Students with the full year free to study and a clear weekly plan.",
        ],
      },
      {
        title: "What are the risks?",
        paras: [
          "All four papers in one series is a lot of exams in a few weeks, and one bad paper pulls down the whole A Level. If you miss an A Level grade, Cambridge can still award you an AS grade, but only if your marks in Papers 1 and 2 are good enough. If you are starting from zero, the staged route is usually safer.",
          "Cambridge offers June and November series for these syllabuses (and March for schools in India), so a one year plan often aims at a June or November sitting.",
        ],
      },
    ],
    faq: [
      { q: "How many hours does an A Level take?", a: "Cambridge suggests about 360 guided learning hours for a full A Level, and about 180 for AS." },
      { q: "Can I take A2 papers without AS?", a: "On the staged route you carry forward an AS result. To sit Papers 3 and 4 without one, you take all four papers in the same series." },
    ],
    related: ["as-level-vs-a-level", "private-candidates-join", "finish-syllabus-in-time"],
  },
  {
    slug: "a-level-without-o-level",
    question: "Can I take A Level Accounting, Business or Economics without doing it at O Level?",
    seoTitle: "A Level Accounting, Business or Economics Without O Level?",
    description:
      "Yes. Cambridge does not require the O Level first. 9609 says no earlier Business study is expected; 9706 and 9708 recommend O Level standard maths.",
    answer:
      "Yes. Many students start A Level Accounting, Business or Economics with no O Level in the subject. Cambridge says it does not expect earlier study of Business for 9609. For Accounting 9706 and Economics 9708, it recommends maths to IGCSE Extended or O Level standard, not the subject itself.",
    sections: [
      {
        title: "What does each syllabus say?",
        table: {
          caption: "Earlier study Cambridge expects for each A Level",
          head: ["Syllabus", "What Cambridge says"],
          rows: [
            ["Business 9609", "No earlier study of Business expected"],
            ["Accounting 9706", "Maths equivalent to IGCSE Extended or O Level recommended"],
            ["Economics 9708", "Maths equivalent to IGCSE Extended or O Level recommended"],
          ],
        },
      },
      {
        title: "Which one is hardest to start fresh?",
        paras: [
          "Accounting, because AS Paper 2 asks you to prepare statements in set formats, and O Level students arrive already knowing them. It is very doable, but plan the first weeks around double entry and the basic statements. The plan is in [A Level Accounting from zero](/blog/a-level-accounting-9706-from-zero-what-to-learn-first).",
          "Economics and Business start from first ideas at AS, so new students can start on equal footing.",
        ],
      },
      {
        title: "What should I do before AS starts?",
        bullets: [
          "Read the syllabus checklist for your code on the [syllabus page](/syllabus).",
          "Learn the first topic's key terms from the [key terms pages](/key-terms).",
          "For Accounting, learn double entry and the income statement layout first.",
        ],
      },
    ],
    faq: [
      { q: "Will I be behind students who did O Level?", a: "For the first few weeks, a little, mostly in Accounting. Steady practice closes the gap." },
      { q: "Can I join your AS classes without O Level?", a: "Yes. Book the free trial lesson and tell me you are new to the subject." },
    ],
    related: ["starting-from-zero", "as-level-vs-a-level", "a-level-accounting-vs-economics"],
  },
  {
    slug: "a-level-accounting-vs-economics",
    kind: "comparison",
    question: "A Level Accounting vs A Level Economics: which should I take?",
    seoTitle: "A Level Accounting vs Economics: Which Should I Take?",
    description:
      "Accounting 9706 is calculation in set formats; Economics 9708 is data response and essays. Compare the papers, the skills and where each leads.",
    answer:
      "Take Accounting 9706 if you like calculation, rules and a clear right answer: most marks come from preparing statements and figures. Take Economics 9708 if you like reading data and arguing a case: two thirds of the A Level marks come from data response and essays. Both lead well into finance and business degrees, and many students take both.",
    sections: [
      {
        title: "How do the papers compare?",
        table: {
          caption: "9706 and 9708 papers",
          head: ["Paper", "Accounting 9706", "Economics 9708"],
          rows: [
            ["Paper 1 (AS)", "30 multiple choice, 1 hour, 14% of A Level", "30 multiple choice, 1 hour, 17% of A Level"],
            ["Paper 2 (AS)", "Four structured questions, 1 hour 45 minutes, 36%", "Data response and two essays, 2 hours, 33%"],
            ["Paper 3 (A Level)", "Financial Accounting, 1 hour 30 minutes, 30%", "30 multiple choice, 1 hour 15 minutes, 17%"],
            ["Paper 4 (A Level)", "Cost and Management Accounting, 1 hour, 20%", "Data response and two essays, 2 hours, 33%"],
          ],
        },
        paras: ["From the Cambridge syllabuses for 2026 to 2028."],
      },
      {
        title: "What skills does each need?",
        table: {
          caption: "Skills for 9706 and 9708",
          head: ["", "Accounting 9706", "Economics 9708"],
          rows: [
            ["Main skill", "Accurate statements and calculations", "Reasoning in writing, with diagrams"],
            ["Writing", "Short comments on figures", "Essays with evaluation"],
            ["Practice that works", "Formats and timed questions", "Marked essays and diagrams"],
          ],
        },
      },
      {
        title: "Where do they lead?",
        paras: [
          "Accounting suits accounting, ACCA and finance routes. Economics suits economics, finance and many social science degrees. Check the entry rules of the course you want, since they change by university.",
        ],
      },
    ],
    faq: [
      { q: "Which is easier, A Level Accounting or Economics?", a: "Neither in general. Accounting rewards practice on formats; Economics rewards clear writing. Pick the one that suits how you think." },
      { q: "Can I take both?", a: "Yes. They share ideas such as costs, revenue and profit, so each helps the other." },
    ],
    related: ["a-level-business-vs-economics", "accounting-vs-business-vs-economics", "as-level-vs-a-level"],
  },
  {
    slug: "a-level-business-vs-economics",
    kind: "comparison",
    question: "A Level Business vs A Level Economics: which should I take?",
    seoTitle: "A Level Business vs Economics: Which Should I Take?",
    description:
      "Business 9609 is case studies and decisions for one company; Economics 9708 is markets, the whole economy and essays. Compare the papers and the skills.",
    answer:
      "Take Business 9609 if you like decisions inside one company: half the A Level marks come from case study papers. Take Economics 9708 if you like how markets and whole economies work, with diagrams, data and essays. Business has no multiple choice paper; Economics has two. Both need clear evaluation.",
    sections: [
      {
        title: "How do the papers compare?",
        table: {
          caption: "9609 and 9708 papers",
          head: ["Paper", "Business 9609", "Economics 9708"],
          rows: [
            ["Paper 1 (AS)", "Short answers and one essay, 1 hour 15 minutes, 20% of A Level", "30 multiple choice, 1 hour, 17% of A Level"],
            ["Paper 2 (AS)", "Two data response questions, 1 hour 30 minutes, 30%", "Data response and two essays, 2 hours, 33%"],
            ["Paper 3 (A Level)", "Five questions on a case study, 1 hour 45 minutes, 30%", "30 multiple choice, 1 hour 15 minutes, 17%"],
            ["Paper 4 (A Level)", "Two essays on a case study, 1 hour 15 minutes, 20%", "Data response and two essays, 2 hours, 33%"],
          ],
        },
        paras: ["From the Cambridge syllabuses for 2026 to 2028."],
      },
      {
        title: "What is the real difference?",
        paras: [
          "Business looks at one organisation and asks what it should do. Economics looks at markets and the whole economy and asks why things happen and what government should do. Business answers must use the case; Economics answers must follow a chain of reasoning and often a diagram.",
        ],
      },
      {
        title: "Which should I pick?",
        bullets: [
          "Business, if you like real companies, people and decisions.",
          "Economics, if you like theory, graphs and big questions such as inflation and trade.",
          "Both, if you can: they overlap on costs, markets and pricing.",
        ],
      },
    ],
    faq: [
      { q: "Is Business easier than Economics at A Level?", a: "Business is usually easier to understand and just as hard to score in, because every answer must use the case." },
      { q: "Do universities prefer Economics?", a: "It depends on the course. Check the entry rules of the degree you want." },
    ],
    related: ["a-level-accounting-vs-economics", "accounting-vs-business-vs-economics", "is-business-hard"],
  },
  {
    slug: "cambridge-vs-edexcel-international-a-level",
    kind: "comparison",
    question: "Cambridge A Level vs Edexcel International A Level: what is the difference?",
    seoTitle: "Cambridge A Level vs Edexcel International A Level",
    description:
      "Cambridge sits four papers, AS then A Level, in June or November. Edexcel IAL is modular units you can bank, sat in October, January or June. Compare them.",
    answer:
      "Both are full A Levels graded A* to E. The main difference is the shape. Cambridge 9706, 9609 and 9708 have four papers, sat in June or November. Edexcel International A Level is modular: you sit units in October, January or June, bank each result, and get a grade when your school enters the cash in code.",
    sections: [
      {
        title: "How do they compare?",
        table: {
          caption: "Cambridge A Level compared with Edexcel International A Level",
          head: ["", "Cambridge A Level", "Edexcel International A Level"],
          rows: [
            ["Shape", "Four papers: two AS, two A Level", "Units: Accounting has two, Business and Economics four"],
            ["Exam series", "June and November (March in India)", "October, January and June"],
            ["AS grade", "a to e", "A to E"],
            ["A Level grade", "A* to E", "A* to E"],
          ],
        },
      },
      {
        title: "How are the subjects split into units?",
        bullets: [
          "Accounting: Unit 1 (WAC11) gives the AS; Units 1 and 2 (WAC12) give the A Level. Each unit is 3 hours and 200 marks.",
          "Business: Units 1 and 2 (WBS11, WBS12) give the AS; all four units give the A Level. Each unit is 2 hours and 80 marks.",
          "Economics: Units 1 and 2 (WEC11, WEC12) give the AS; Units 3 and 4 (WEC13, WEC14) complete the A Level.",
        ],
        paras: ["From Pearson's specifications, as listed on the [Edexcel syllabus page](/syllabus/edexcel)."],
      },
      {
        title: "Which one should I take?",
        paras: [
          "Usually the one your school or exam centre offers. If you have a choice, Edexcel's unit structure and three series suit students who want to spread exams out; Cambridge's two series and one main sitting suit students who prefer to take all their exams together. I teach both.",
        ],
      },
    ],
    faq: [
      { q: "Is Edexcel IAL easier than Cambridge?", a: "Neither is simply easier. They test the same subjects in different shapes, so practise with your own board's papers." },
      { q: "Can I switch boards between AS and A Level?", a: "Ask your centre before switching boards, since each board has its own rules." },
    ],
    related: ["cambridge-or-edexcel-which-board", "igcse-vs-edexcel-international-gcse", "as-level-vs-a-level"],
  },
  {
    slug: "igcse-vs-edexcel-international-gcse",
    kind: "comparison",
    question: "Cambridge IGCSE vs Edexcel International GCSE: what is the difference?",
    seoTitle: "Cambridge IGCSE vs Edexcel International GCSE",
    description:
      "Same level, different papers and grades. Cambridge IGCSE grades A* to G; Edexcel International GCSE grades 9 to 1. Compare Accounting, Business and Economics.",
    answer:
      "Both are international qualifications at the same level. Cambridge describes IGCSE as for 14 to 16 year olds. The papers and grades differ. Cambridge IGCSE grades A* to G in my subjects; Edexcel International GCSE grades 9 to 1. In Accounting, Business and Economics both have two papers, but they are built differently.",
    sections: [
      {
        title: "How do the papers compare?",
        table: {
          caption: "Cambridge IGCSE and Edexcel International GCSE papers",
          head: ["Subject", "Cambridge IGCSE (from 2027)", "Edexcel International GCSE"],
          rows: [
            ["Accounting", "0452: 40 multiple choice in 1 hour 30 minutes, then a 1 hour 45 minute written paper", "4AC1: a 2 hour paper (100 marks) and a 1 hour 15 minute paper (50 marks)"],
            ["Business", "0264: short answer and data response, then a case study, 1 hour 30 minutes each", "4BS1: small businesses, then large businesses, 1 hour 30 minutes each"],
            ["Economics", "0455: 40 multiple choice in 1 hour, then a 2 hour written paper", "4EC1: microeconomics, then macroeconomics, 1 hour 30 minutes each"],
          ],
        },
        paras: ["From the Cambridge 2027 to 2029 syllabuses and Pearson's specifications."],
      },
      {
        title: "What else differs?",
        bullets: [
          "Grades: A* to G for Cambridge IGCSE, 9 to 1 for Edexcel International GCSE.",
          "Multiple choice: Cambridge Accounting and Economics have a full multiple choice paper; Edexcel Accounting has 10 multiple choice questions inside Paper 1.",
          "Edexcel Business is changing: a new specification is first taught from September 2027.",
        ],
      },
      {
        title: "Which should I take?",
        paras: [
          "The one your school or centre offers. The subjects cover similar ground, so good teaching and marked practice matter more than the board. Checklists for both are on the [syllabus page](/syllabus) and the [Edexcel syllabus page](/syllabus/edexcel).",
        ],
      },
    ],
    faq: [
      { q: "Is IGCSE the same as O Level?", a: "Cambridge IGCSE and O Level are two Cambridge qualifications at the same level. Read [IGCSE vs O Level](/blog/igcse-vs-o-level-difference)." },
      { q: "Do you teach Edexcel International GCSE?", a: "Yes, Accounting 4AC1, Business 4BS1 and Economics 4EC1." },
    ],
    related: ["cambridge-or-edexcel-which-board", "cambridge-vs-edexcel-international-a-level", "subjects-levels-exam-boards"],
  },
  {
    slug: "may-june-vs-october-november",
    kind: "comparison",
    question: "Is October/November harder than May/June?",
    seoTitle: "Is October/November Harder Than May/June? The Real Data",
    description:
      "No series is always harder. Cambridge sets grade thresholds for each paper, and the real figures go both ways. June 2026 and November 2025 side by side.",
    answer:
      "No. Neither series is always harder. Cambridge sets grade thresholds for each paper after marking, so a harder paper gets a lower threshold. In the real figures, the A grade boundary is sometimes higher in June and sometimes in November, depending on the subject. Choose the series that gives you enough preparation time.",
    sections: [
      {
        title: "What do the real thresholds show?",
        table: {
          caption: "Marks needed for an A, variant 2 papers (the ones sat in Pakistan)",
          head: ["Syllabus (out of)", "June 2026", "November 2025"],
          rows: [
            ["IGCSE Accounting 0452 (143)", "88", "87"],
            ["IGCSE Economics 0455 (150)", "97", "105"],
            ["A Level Accounting 9706 (250)", "162", "158"],
            ["A Level Business 9609 (200)", "143", "146"],
            ["A Level Economics 9708 (180)", "106", "109"],
          ],
        },
        paras: [
          "From Cambridge grade threshold tables, as listed on the [grade thresholds page](/grade-thresholds). A higher threshold usually means the paper was easier, not that the series was harder.",
        ],
      },
      {
        title: "So which series should I sit?",
        bullets: [
          "The one that gives you time to finish the syllabus and do timed past papers.",
          "For retakes, November gives you a quicker second try after a June result.",
          "Check that your centre offers your syllabus in that series.",
        ],
      },
      {
        title: "Do the series cover the same syllabus?",
        paras: [
          "Yes. The same syllabus is examined in June and November. Past papers from both series are useful practice; they are all on the [past papers page](/past-papers).",
        ],
      },
    ],
    faq: [
      { q: "Do universities care which series I sat?", a: "Grades from either series are the same Cambridge grades." },
      { q: "When are November results?", a: "For November 2026: 7 January 2027 for AS and A Level, 14 January 2027 for O Level and IGCSE." },
    ],
    related: ["when-are-cambridge-results", "which-cambridge-zone-am-i-in", "how-many-past-papers-should-i-do"],
  },
  {
    slug: "marks-for-points-not-in-mark-scheme",
    question: "Will I get marks for a point that is not in the mark scheme?",
    seoTitle: "Marks for a Point Not in the Mark Scheme? Cambridge Rules",
    description:
      "Often yes, if it is valid and answers the question. Cambridge mark schemes tell examiners to mark positively and credit other valid answers. Here is how.",
    answer:
      "Often, yes, if the point is valid and answers the question. Cambridge mark schemes tell examiners to award marks positively and to credit other valid answers, including ones beyond the mark scheme. Marks are not taken off for mistakes. A mark scheme is a guide to what deserves credit, not a full list.",
    sections: [
      {
        title: "What do Cambridge mark schemes say?",
        paras: [
          "The general marking principles at the front of Cambridge mark schemes, for example June 2026 Economics 0455, Business 0450 and A Level Economics 9708, say examiners \"must award marks positively\". They list two things this means: marks are not deducted for errors or omissions, and valid answers beyond the mark scheme get credit.",
        ],
      },
      {
        title: "What about Accounting?",
        paras: [
          "Accounting has the own figure rule. If you make a mistake early, you still earn later marks when your method is correct and complete, using your own figures. A valid method not shown in the mark scheme earns equivalent marks too. Read [how 0452 and 7707 Paper 2 is marked](/blog/igcse-o-level-accounting-own-figure-rule-how-paper-2-is-marked).",
        ],
      },
      {
        title: "So why do my own points sometimes score zero?",
        bullets: [
          "The point does not answer the question as asked.",
          "It is stated but not explained.",
          "In Business, it is not applied to the business in the case.",
          "It repeats a point you already made in different words.",
        ],
        paras: ["A valid, explained, relevant point earns credit. A true but general one often does not."],
      },
    ],
    faq: [
      { q: "Do I lose marks for wrong points?", a: "No. Cambridge marks positively: wrong points earn nothing but are not deducted. They do waste your time." },
      { q: "Should I learn the mark scheme answers?", a: "Learn the definitions and formats. For longer answers, learn the structure examiners reward." },
    ],
    related: ["how-many-past-papers-should-i-do", "is-business-hard", "is-economics-hard"],
  },
  {
    slug: "old-past-papers-2027-syllabus",
    question: "Are old past papers still useful for the 2027 O Level and IGCSE syllabus?",
    seoTitle: "Are Old Past Papers Useful for the 2027 Syllabus?",
    description:
      "Yes, mostly. In Accounting, Business and Economics, old questions are filed under the new 2027 topics. Here is what changed in each paper and what to skip.",
    answer:
      "Yes, mostly. In Accounting, Business and Economics, most old questions still match the 2027 syllabus, and on this site they are filed under the new topic numbers. What changed is mainly the shape of some papers and a few topics added or removed. Practise old questions topic by topic and use the specimen papers for the new shape.",
    sections: [
      {
        title: "What changed in each subject?",
        table: {
          caption: "Old past papers and the 2027 syllabuses",
          head: ["Subject", "What changed", "What to watch"],
          rows: [
            ["Accounting 0452 / 7707", "Paper 1 now has 40 questions, not 35; Paper 2 unchanged", "Two new topics; ratio formulas updated"],
            ["Business 0264 / 7081", "New codes (were 0450 and 7115); Paper 1 questions in four parts, not five", "Topics 4.2 and 4.3 are new"],
            ["Economics 0455 / 2281", "Paper 1 now 40 questions; Paper 2 out of 80, not 90", "Skip questions on removed topics"],
          ],
        },
      },
      {
        title: "How should I use old papers?",
        bullets: [
          "Topic by topic, using the [past papers by topic](/past-papers/topics) pages.",
          "Check ratio answers in Accounting against the formulas in the new syllabus.",
          "Sit the 2027 specimen papers under time to get used to the new shape.",
        ],
      },
      {
        title: "Where are the full details?",
        paras: [
          "Every change, topic by topic, is on the [2027 changes page](/past-papers/2027-changes). There are also articles on the specimen papers for [Accounting](/blog/7707-0452-specimen-paper-2027), [Economics](/blog/2281-0455-specimen-paper-2027) and [Business](/blog/0264-7081-business-specimen-paper-2027).",
        ],
      },
    ],
    faq: [
      { q: "Can I use 0450 papers for 0264?", a: "Yes, for most topics. Read [0450 past papers for 0264](/blog/igcse-business-0450-past-papers-for-0264)." },
      { q: "Does A Level change in 2027 too?", a: "The A Level syllabuses I teach are the 2026 to 2028 versions. Check them for any changes since the paper you are practising was set." },
    ],
    related: ["how-many-past-papers-should-i-do", "cambridge-or-edexcel-which-board", "last-week-before-the-exam"],
  },
  {
    slug: "which-cambridge-zone-am-i-in",
    question: "Which Cambridge administrative zone is Pakistan in?",
    seoTitle: "Which Cambridge Zone Is Pakistan In? Zone 4 Explained",
    description:
      "Pakistan is in Cambridge administrative zone 4, which sits the variant 2 papers (12, 22, 32, 42). Here is what zones are and why they matter for you.",
    answer:
      "Pakistan is in Cambridge administrative zone 4. Zone 4 sits the variant 2 papers, numbered 12, 22, 32 and 42, and has its own exam timetable. Your school is placed in a zone by its location, so every student at a Pakistani school or centre sits the zone 4 papers on the zone 4 dates.",
    sections: [
      {
        title: "What is an administrative zone?",
        paras: [
          "Cambridge writes different question papers for different parts of the world, to keep its exams secure. Each school is put in one administrative zone based on where it is, and each zone has its own timetable.",
        ],
      },
      {
        title: "Why does my zone matter?",
        bullets: [
          "It tells you which past paper variants match yours: in Pakistan, the 2 variants (12, 22, 32, 42).",
          "It sets your exam dates. The zone 4 dates for my subjects are on the [exam timetable](/tools/exam-timetable).",
          "Grade thresholds are set per variant, so look at the variant 2 row on the [grade thresholds page](/grade-thresholds).",
        ],
      },
      {
        title: "I study abroad. Which zone am I in?",
        paras: [
          "It depends on your school's location. Cambridge's zone lookup is at cambridgeinternational.org/adminzone. Your school or exam centre can also tell you.",
        ],
      },
    ],
    faq: [
      { q: "Should I only practise variant 2 papers?", a: "No. All variants test the same syllabus, so every variant is good practice. Use variant 2 to match your thresholds and timing." },
      { q: "Is O Level available in every zone?", a: "No. In 2027 O Level Accounting, Economics and Business are offered only in zones 3, 4 and 5, and from 2028 only in zone 4, which includes Pakistan. Elsewhere, take the matching IGCSE." },
    ],
    related: ["may-june-vs-october-november", "when-are-cambridge-results", "how-many-past-papers-should-i-do"],
  },
];
