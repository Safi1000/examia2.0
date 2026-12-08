/**
 * Online class pages for students in Pakistan's cities: the three biggest
 * Cambridge cities written by hand, then eight more (onlineCity, December 2026).
 * Google treats near-identical city pages as doorway pages, so each one only
 * exists for what genuinely differs for that city (how students there search
 * and study, private-candidate paperwork at that British Council office),
 * and the shared offer lives once, on /online-classes.
 */
export interface CityPage {
  slug: string;
  city: string;
  /** The <title>: subject words plus "teacher" or "tutor", the words people type with a city. */
  seoTitle: string;
  /** The h1. */
  heading: string;
  description: string;
  intro: string;
  local: Array<{ title: string; body: string }>;
  faq: Array<{ q: string; a: string }>;
  /** What Cambridge's school finder showed for the city on SCHOOLS_CHECKED (one row per place on a shared page). */
  schools: Array<{ place: string; centres: number; privateOk: number }>;
}

/** Cambridge's public school finder, the source of every `schools` count below. */
export const SCHOOL_FINDER = "https://www.cambridgeinternational.org/why-choose-us/find-a-cambridge-school/";
/** The day the counts were read. They change, so the page always shows this date. */
export const SCHOOLS_CHECKED = "9 December 2026";

/**
 * A city with no page of its own until December 2026. Only three things are
 * true and different here: the city, what the school finder shows for it, and
 * that the British Council's listed offices are elsewhere. Nothing else is claimed.
 */
function onlineCity(slug: string, city: string, centres: number, privateOk: number): CityPage {
  return {
    slug,
    city,
    seoTitle: `O and A Level Accounting, Business, Economics Teacher in ${city}`,
    heading: `Online O Level and A Level Accounting, Business and Economics classes for ${city} students`,
    description: `Online O Level, IGCSE and A Level Accounting, Business and Economics classes for ${city} students: live, recorded, weekly marked tests. Free trial lesson.`,
    intro: `Live online Accounting, Business and Economics classes you join from home in ${city}, in the evening after school, with a test I mark myself every week.`,
    local: [
      {
        title: `Study from home in ${city}`,
        body: "Classes are live on Google Meet in the evening, Pakistan time, with cameras on, so you can stop me and ask anything. Every class is recorded and the recording stays open for 48 hours.",
      },
      {
        title: `Private candidates in ${city}`,
        body: "Private entries in Pakistan go through the British Council, which lists its offices in Islamabad, Karachi and Lahore. My private candidate guide explains registration, the deadlines and the documents step by step.",
      },
    ],
    faq: [
      {
        q: `Do you have an academy in ${city}?`,
        a: `No. For ${city} students every class is live online, and each lesson is recorded. I teach in person only in Rawalpindi and Islamabad.`,
      },
      {
        q: "Who is this for?",
        a: `${city} students sitting Cambridge O Level, IGCSE, AS or A2 in Accounting, Business or Economics, at school or as a private candidate.`,
      },
    ],
    schools: [{ place: city, centres, privateOk }],
  };
}

export const CITY_PAGES: CityPage[] = [
  {
    slug: "karachi",
    city: "Karachi",
    seoTitle: "O and A Level Accounting, Business, Economics Teacher in Karachi",
    heading: "Online O Level and A Level Accounting, Business and Economics teacher for Karachi students",
    description:
      "Online O Level, IGCSE, AS and A Level Accounting, Business and Economics teacher for Karachi students: live evening classes after school. Free trial lesson.",
    intro:
      "Karachi students usually choose between a coaching centre across town and studying alone from past papers. These classes are a third option: a live online class at home in the evening, with every lesson recorded and every weekly test marked by me.",
    local: [
      {
        title: "No evening commute",
        body: "Classes start at 3:30 pm and finish by 9:30 pm Pakistan time, at home. The hours you would spend getting to and from a centre go into past papers instead.",
      },
      {
        title: "Private candidates in Karachi",
        body: "If you are entering without a school, your registration goes through the British Council, which has an office in Karachi. My private candidate guide walks through the registration system, the deadlines and the payment slip step by step.",
      },
      {
        title: "Load-shedding or a bad connection",
        body: "Every class is recorded and the recording stays open for 48 hours, so a power cut or a weak signal does not mean a missed lesson.",
      },
    ],
    faq: [
      {
        q: "Do you have a physical academy in Karachi?",
        a: "No. Every class is live online, so you study from home anywhere in Karachi, and each lesson is recorded.",
      },
      {
        q: "Who is this for?",
        a: "Karachi students sitting Cambridge O Level, IGCSE, AS or A2 in Accounting, Business or Economics, at school or as a private candidate.",
      },
    ],
    schools: [{ place: "Karachi", centres: 116, privateOk: 22 }],
  },
  {
    slug: "lahore",
    city: "Lahore",
    seoTitle: "O and A Level Accounting, Business, Economics Teacher in Lahore",
    heading: "Online O Level and A Level Accounting, Business and Economics teacher for Lahore students",
    description:
      "Online O Level, IGCSE, AS and A Level Accounting, Business and Economics teacher for Lahore students: live classes, recordings, weekly tests. Free trial lesson.",
    intro:
      "Lahore has no shortage of academies, which makes it hard to tell who will actually fix your written answers. These classes are live, and every weekly test is marked by me with feedback on the exact mistakes that cost you marks.",
    local: [
      {
        title: "Study after school, at home",
        body: "Classes run in the evening, Pakistan time, so they fit around a full school day without a drive across the city.",
      },
      {
        title: "Private candidates in Lahore",
        body: "Private entries go through the British Council, which has an office in Lahore. My private candidate guide covers registration, deadlines and what to keep ready.",
      },
      {
        title: "Questions answered in class",
        body: "You can stop me and ask in the class itself, instead of copying notes and hoping they make sense later.",
      },
    ],
    faq: [
      {
        q: "Do you have a physical academy in Lahore?",
        a: "No. Every class is live online, so you study from home anywhere in Lahore, and each lesson is recorded.",
      },
      {
        q: "Can I join if my school teaches the subject too?",
        a: "Yes. The classes focus on exam technique and past paper practice, so they work alongside what your school covers.",
      },
    ],
    schools: [{ place: "Lahore", centres: 97, privateOk: 26 }],
  },
  {
    slug: "islamabad-rawalpindi",
    city: "Islamabad and Rawalpindi",
    seoTitle: "O and A Level Accounting, Business, Economics Tutor in Islamabad",
    heading: "O Level and A Level Accounting, Business and Economics teacher in Islamabad and Rawalpindi",
    description:
      "O Level, IGCSE, AS and A Level Accounting, Business and Economics tutor in Rawalpindi: live online classes for Islamabad and Rawalpindi students. Free trial lesson.",
    intro:
      "I teach from Rawalpindi. Students across Islamabad and Rawalpindi join the same live online classes as students in the rest of Pakistan and the Gulf, in the evening after school.",
    local: [
      {
        title: "In person or online",
        body: "I teach in person in Rawalpindi and Islamabad, and live online for anyone who would rather not travel. Either way, you are learning from a teacher in your own city.",
      },
      {
        title: "Private candidates in Islamabad",
        body: "Private entries go through the British Council, which has an office in Islamabad. My private candidate guide explains registration and deadlines.",
      },
      {
        title: "Recorded the same night",
        body: "Miss a class for a school event or a family plan and you can watch the recording for 48 hours after.",
      },
    ],
    faq: [
      {
        q: "Can I attend in person in Rawalpindi or Islamabad?",
        a: "Yes. I teach in person in Rawalpindi and Islamabad, Monday to Friday between 3 pm and 9:30 pm, and live online too. Message me on WhatsApp to ask about in person classes.",
      },
      {
        q: "Who is this for?",
        a: "Students in Islamabad and Rawalpindi sitting Cambridge O Level, IGCSE, AS or A2 in Accounting, Business or Economics, at school or as a private candidate.",
      },
    ],
    schools: [
      { place: "Islamabad", centres: 59, privateOk: 10 },
      { place: "Rawalpindi", centres: 21, privateOk: 0 },
    ],
  },
  onlineCity("faisalabad", "Faisalabad", 17, 4),
  onlineCity("multan", "Multan", 9, 3),
  onlineCity("peshawar", "Peshawar", 13, 5),
  onlineCity("sialkot", "Sialkot", 4, 0),
  onlineCity("gujranwala", "Gujranwala", 9, 3),
  onlineCity("hyderabad", "Hyderabad", 3, 1),
  onlineCity("quetta", "Quetta", 5, 1),
  onlineCity("abbottabad", "Abbottabad", 4, 0),
];

export const cityPage = (slug: string) => CITY_PAGES.find((c) => c.slug === slug) ?? null;
