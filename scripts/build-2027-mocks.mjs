/**
 * Builds the four 2027 Paper 1 mocks: lib/mocks-2027.json.
 *
 *   node scripts/build-2027-mocks.mjs           writes the file
 *   node scripts/build-2027-mocks.mjs --check   only checks that it is up to date
 *
 * Every past paper question was picked by hand and read against the 2027 to
 * 2029 syllabus. Only questions with typed wording and a written reason are
 * used, from papers of 2022 to 2025 (the 2026 pictures carry another site's
 * stamp). The questions in NEW are mine, for points the old papers do not test.
 *
 * Length, time and topic mix come from Cambridge: the syllabuses for 2027 to
 * 2029 (Paper 1 is 40 questions, 90 minutes in 0452 and 7707, 60 minutes in
 * 0455 and 2281) and the 2027 specimen papers (how many questions per topic).
 */
import fs from "node:fs";
import path from "node:path";

const SITE = path.join(import.meta.dirname, "..");
const OUT = path.join(SITE, "lib/mocks-2027.json");
const json = (f) => JSON.parse(fs.readFileSync(path.join(SITE, f), "utf8"));

/** How many questions each main topic has in the 2027 specimen paper. */
const MIX = {
  "0452": [2, 4, 7, 7, 9, 7, 4],
  "0455": [3, 8, 10, 12, 4, 3],
};

/** "m24_12#1" is 0452_m24_12#1 (Accounting) or 0455_m24_12#1 (Economics). "new:cloud" is in NEW. */
const PICKS = {
  "accounting-1": `
    m24_12#1 w22_12#2 w22_13#4 m24_12#6 s25_12#5 w24_11#6 m25_12#9 m22_12#10 w23_12#15 m24_12#10
    s24_11#11 s23_12#13 w25_13#13 m24_12#15 s22_11#17 m25_12#18 s23_11#18 w25_12#29 w23_12#18
    w23_12#19 w24_11#21 s24_12#21 s22_12#18 w23_12#22 w24_11#24 w25_13#25 m25_12#29 m22_12#28
    w25_12#31 s24_11#30 w24_11#32 m23_12#34 s23_12#33 w22_11#32 s24_12#34 s22_12#33 m23_12#35
    new:confidentiality new:cloud new:laptop`,
  "accounting-2": `
    m25_12#1 w22_12#1 m25_12#4 m23_12#6 w25_12#7 w25_13#6 w22_11#10 s22_11#9 m25_12#10 m23_12#12
    s24_12#10 m24_12#13 s24_12#13 w24_11#16 s22_12#12 w24_12#16 w24_12#17 w25_13#18 s22_11#20
    s24_12#19 s23_11#21 w22_12#18 m25_12#24 w25_12#23 s24_12#23 w24_12#25 s22_11#28 w22_11#27
    s25_11#29 w24_11#29 w23_11#34 s22_12#31 s24_12#33 w25_12#33 s25_12#32 w24_12#33 w25_12#35
    new:lender new:sustainable new:paper-files`,
  "economics-1": `
    w23_12#1 s25_13#2 s22_13#3 s22_12#6 m23_12#4 m23_12#8 s23_12#6 s24_12#8 w25_12#8 m24_12#8
    w24_11#8 s23_12#11 w23_11#12 w22_11#11 s25_12#2 w25_13#11 s24_11#15 s24_11#12 w24_11#13
    w23_12#16 w24_12#16 new:growth-environment s22_12#23 w25_11#18 w23_12#19 s24_12#20 w23_12#20
    s22_13#20 w24_12#17 w24_12#21 s25_11#23 s24_13#23 w23_11#23 s23_11#24 s24_13#25 m23_12#25
    s24_12#22 new:globalisation s25_12#27 m22_12#28`,
  "economics-2": `
    s25_11#2 s24_11#2 m22_12#3 w23_13#6 w23_13#9 w24_13#7 w25_11#7 w22_13#7 w23_11#8 w22_13#8
    s24_12#9 s23_12#12 s23_13#12 s24_12#11 s25_13#11 s24_11#10 w22_12#15 m25_12#14 s25_11#14
    w25_11#16 m24_12#16 s23_13#21 w25_12#19 w22_13#16 s23_11#18 s23_13#20 w25_13#21 w22_12#20
    s22_11#20 m24_12#22 new:seasonal w23_12#23 w22_11#22 w23_12#24 s23_13#24 w23_12#25 m23_12#22
    m24_12#28 s23_12#29 w25_12#30`,
};

/** Questions I wrote. `page` is the page of the syllabus document (the same page in both codes). */
const NEW = {
  confidentiality: {
    sub: "7.2",
    page: 20,
    stem: "An accountant told a friend how much profit a client had made. The client had not agreed to this.\nWhich fundamental principle did the accountant fail to follow?",
    options: ["confidentiality", "integrity", "objectivity", "professional competence and due care"],
    answer: "A",
    why: "A client's figures are private. An accountant must not share them without permission.",
    not: {
      B: "This means being honest and straightforward. The accountant did not lie. The fault was sharing private figures.",
      C: "This means not letting a personal interest or another person change your judgement. No judgement was changed here.",
      D: "This means having the skill to do the work and doing it with care. The work itself was not the problem.",
    },
    rule: "Private information stays private unless the client agrees.",
  },
  cloud: {
    sub: "7.3",
    page: 20,
    stem: "A trader keeps his accounting records with a cloud service instead of in paper files.\nWhat is an advantage of this?",
    options: [
      "Each transaction no longer has to be recorded.",
      "The records can be opened from any place with internet access.",
      "The records can never be stolen.",
      "The records no longer need to be kept private.",
    ],
    answer: "B",
    why: "The records are kept online. The trader can reach them from the shop, from home or while travelling.",
    not: {
      A: "Cloud storage is only a place to keep records. The transactions still have to be recorded.",
      C: "Online records can still be stolen, for example by someone who gets the password.",
      D: "Accounting data is private wherever it is kept. Online records still need a password.",
    },
    rule: "Cloud storage: easy to reach, but it needs the internet and a good password.",
  },
  laptop: {
    sub: "7.3",
    page: 20,
    stem: "A trader keeps the only copy of her accounting records on a laptop. The laptop has no password.\nWhat are the risks of storing the records in this way?\n1 Each transaction can no longer have a debit entry and a credit entry.\n2 Another person could change the records.\n3 The records could be lost if the laptop breaks.\n4 A trial balance can no longer be prepared.",
    options: ["1 and 2", "1 and 4", "2 and 3", "3 and 4"],
    answer: "C",
    why: "With no password, anyone who picks up the laptop can change the records. With only one copy, a broken laptop could mean losing them all.",
    not: {
      A: "Statement 2 is a risk. Statement 1 is not, because double entry works the same way on a laptop.",
      B: "Neither is a risk. Double entry and a trial balance can both be done on a laptop.",
      D: "Statement 3 is a risk. Statement 4 is not, because a trial balance can still be made from records on a laptop.",
    },
    rule: "Safe storage needs a password and a second copy.",
  },
  lender: {
    sub: "7.2",
    page: 20,
    stem: "A business has asked a bank for a loan. The bank is reading the financial statements of the business.\nWhy does it matter to the bank that the accountant followed an ethical framework?",
    options: [
      "The bank can be certain that the loan will be repaid.",
      "The bank can have more trust in the figures it is using.",
      "The business will have made a higher profit.",
      "The business will not have to pay interest.",
    ],
    answer: "B",
    why: "An ethical framework asks accountants to be honest, fair and careful. That gives the bank a good reason to trust the figures when it decides.",
    not: {
      A: "Honest figures help the bank to decide, but no figures can promise that a loan will be repaid.",
      C: "Ethics is about how the figures are prepared. It does not make the business earn more.",
      D: "Interest depends on the loan agreement, not on how the accountant behaved.",
    },
    rule: "Ethics in accounting helps people to trust the figures they use.",
  },
  sustainable: {
    sub: "7.3",
    page: 20,
    stem: "Which action helps a business to store its accounting data more sustainably?",
    options: [
      "adding a printed copy of every digital file",
      "buying a new storage device every month",
      "leaving all its computers switched on overnight",
      "removing copies of files that it no longer needs",
    ],
    answer: "D",
    why: "Storing data uses equipment and electricity. Keeping only what is needed uses less of both.",
    not: {
      A: "Printing files that are already stored uses more paper and ink.",
      B: "Each new device uses materials to make, and the old ones may be thrown away.",
      C: "Computers left on all night use electricity for no reason.",
    },
    rule: "Sustainable storage: keep what is needed and use less power and fewer materials.",
  },
  "paper-files": {
    sub: "7.3",
    page: 20,
    stem: "A business keeps its only accounting records in paper files in one office.\nWhat is a disadvantage of this storage system?",
    options: [
      "A computer virus could damage the files.",
      "A power failure could wipe the files.",
      "The files cannot be opened without the internet.",
      "The files could be destroyed by a fire at the office.",
    ],
    answer: "D",
    why: "Paper burns, and there is no second copy anywhere else. One fire could destroy every record.",
    not: {
      A: "A virus attacks computers. It cannot reach paper.",
      B: "Paper does not need electricity to keep what is written on it.",
      C: "Paper files can be read without the internet. Cloud storage is what needs it.",
    },
    rule: "Paper files need no power or internet, but fire, water or theft can remove the only copy.",
  },
  "growth-environment": {
    sub: "4.1",
    page: 19,
    stem: "A government wants both economic growth and environmental sustainability.\nWhich change shows a conflict between these two aims?",
    options: [
      "Factories produce more goods and cause more air pollution.",
      "Firms produce more goods by wasting fewer raw materials.",
      "The general price level becomes more stable.",
      "Workers find jobs in firms that repair and recycle goods.",
    ],
    answer: "A",
    why: "Higher output helps economic growth. More pollution harms the environment. One aim gets closer while the other gets further away.",
    not: {
      B: "Output rises and less is wasted. This helps both aims, so there is no conflict.",
      C: "This is about the aim of stable prices. It is not one of the two aims in the question.",
      D: "More jobs can raise output, and recycling saves resources. This can help both aims.",
    },
    rule: "Two aims conflict when moving closer to one moves you away from the other.",
  },
  seasonal: {
    sub: "4.6",
    page: 21,
    stem: "A hotel at a beach resort needs fewer workers every winter. Some of its workers lose their jobs until the summer.\nWhich type of unemployment is this?",
    options: ["cyclical", "frictional", "seasonal", "structural"],
    answer: "C",
    why: "The jobs go at the same time every year and come back when visitors return. The time of year is the cause.",
    not: {
      A: "This is caused by a fall in total demand, as in a recession.",
      B: "This is the short gap while people move from one job to another.",
      D: "This is caused by a lasting change in an industry or in the skills it needs. These jobs come back every summer.",
    },
    rule: "Jobs that go and come back with the time of year: seasonal.",
  },
  globalisation: {
    sub: "6.2",
    page: 24,
    stem: "What is most likely to cause an increase in globalisation?",
    options: [
      "a fall in the cost of communicating with other countries",
      "a rise in the cost of moving goods by sea",
      "a rise in the use of embargoes",
      "a rise in the use of tariffs",
    ],
    answer: "A",
    why: "When it costs less to talk to people abroad, firms can find customers, suppliers and workers in other countries more easily.",
    not: {
      B: "Higher transport costs make goods from abroad dearer, so countries tend to trade less.",
      C: "An embargo bans trade in a good or with a country, so it reduces trade.",
      D: "A tariff makes imports dearer, so it tends to reduce trade between countries.",
    },
    rule: "Cheaper transport, cheaper communication and fewer trade restrictions all increase globalisation.",
  },
};

const problems = [];
const must = (ok, what) => ok || problems.push(what);

const typed = json("lib/past-paper-mcq.json").q;
const keys = json("lib/past-paper-meta.json").k;
const tags = json("lib/past-paper-tags.json");
const qtext = json("lib/past-paper-qtext.json");
const dups = json("lib/past-paper-dups.json").d;

/** Every explained question of a syllabus: id -> its row, topic and place on the page. */
function explained(code) {
  const out = new Map();
  const dir = `public/mcq-reasons/${code}`;
  for (const f of fs.readdirSync(path.join(SITE, dir))) {
    const { p, q, c } = json(`${dir}/${f}`);
    q.forEach((row, i) => row[4] && out.set(`${p[row[0]]}#${row[1]}`, { row, at: c?.[i], sub: f.replace(".json", "").replace("-", ".") }));
  }
  return out;
}

/** Questions filed under a neighbouring topic on the topic pages, with the 2027 syllabus point they test. */
const POINT = {
  "0455_w24_11#13": "3.4", // economies of scale is 3.4.3
  "0455_s25_11#14": "3.4",
  "0455_s24_12#9": "2.10", // indirect taxes, maximum and minimum prices are 2.10.3
  "0452_s25_12#32": "6.3", // limits of comparing two businesses
};

/** Old content that is not in the 2027 syllabus. A picked question must not be about it. */
const GONE = {
  "0452": /accounting standards|comparability|understandability|\brelevance\b|\breliability\b/i,
  "0455": /claimant|population pyramid|fixed exchange|devalu|revalu|principles? of taxation|\bmicroeconomic|\bmacroeconomics\b|mobility of (capital|land|enterprise)|internal growth|external growth/i,
};
/** My own wording follows the site's rules: no dashes, dots or arrows, never we or us. */
const HOUSE = [/[-\u2010-\u2015\u2212\u00b7\u2022\u2190-\u21ff!]/, /\b(we|us|our|ours|tuition)\b/i];

const seen = new Map();
const mocks = {};
for (const [mock, list] of Object.entries(PICKS)) {
  const code = mock.startsWith("accounting") ? "0452" : "0455";
  const stock = explained(code);
  const syllabus = json(`lib/syllabus-data/${code}.json`);
  const subs = new Set(syllabus.flatMap((t) => t.subs.map((s) => s.num)));
  const mix = MIX[code].map(() => 0);
  let last = 0;
  mocks[mock] = list.trim().split(/\s+/).map((pick, i) => {
    const at = `${mock} ${i + 1} ${pick}`;
    let q;
    if (pick.startsWith("new:")) {
      const key = pick.slice(4);
      const n = NEW[key];
      if (!n) return void problems.push(`${at}: not in NEW`);
      const letters = "ABCD".split("");
      must(n.options.length === 4 && new Set(n.options).size === 4, `${at}: needs four different answers`);
      must(letters.filter((l) => l !== n.answer).join() === Object.keys(n.not).join(), `${at}: a reason is needed for each wrong letter`);
      for (const text of [n.stem, ...n.options, n.why, ...Object.values(n.not), n.rule]) for (const re of HOUSE) must(!re.test(text), `${at}: wording: ${text}`);
      q = { sub: n.sub, a: n.answer, t: [n.stem, n.options], r: [n.why, n.not, n.rule], mine: n.page };
      must(!seen.has(pick), `${at}: used twice`);
      seen.set(pick, at);
    } else {
      const id = `${code}_${pick}`;
      const [paper, n] = id.split("#");
      const hit = stock.get(id);
      const words = typed[paper]?.[n - 1]?.slice(7, 9);
      if (!hit || !words?.[0]) return void problems.push(`${at}: no reason or no typed wording`);
      const [, num, page, letter, reason] = hit.row;
      must(!/_[msw]26_/.test(id), `${at}: a 2026 paper`);
      must(keys[paper][num - 1] === letter, `${at}: the official answer is ${keys[paper][num - 1]}`);
      must(tags[id]?.[0] === hit.sub, `${at}: filed under ${tags[id]}`);
      must(words[1].length === 4 && Object.keys(reason[1]).length === 3 && reason[2], `${at}: a reason is missing`);
      must(!GONE[code].test([words[0], ...words[1]].join(" ")), `${at}: not in the 2027 syllabus`);
      for (const same of new Set([dups[id] ?? id, (qtext[id] ?? id).replace(/^\d+/, "")])) {
        must(!seen.has(same), `${at}: the same question as ${seen.get(same)}`);
        seen.set(same, at);
      }
      q = { id: [paper, num, page], c: hit.at, sub: POINT[id] ?? hit.sub, a: letter, t: words, r: reason };
    }
    must(subs.has(q.sub), `${at}: no topic ${q.sub} in the syllabus`);
    const topic = Number(q.sub.split(".")[0]);
    must(topic >= last || code === "0452", `${at}: out of syllabus order`);
    last = topic;
    mix[topic - 1]++;
    return q;
  });
  must(mocks[mock].length === 40, `${mock}: ${mocks[mock].length} questions`);
  must(mix.join() === MIX[code].join(), `${mock}: topic mix is ${mix}, the specimen has ${MIX[code]}`);
}

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
const text = `${JSON.stringify(mocks)}\n`;
if (process.argv.includes("--check")) {
  if (fs.readFileSync(OUT, "utf8") !== text) {
    console.error("lib/mocks-2027.json is out of date. Run node scripts/build-2027-mocks.mjs");
    process.exit(1);
  }
  console.log("4 mocks, 160 questions, all checks passed");
} else {
  fs.writeFileSync(OUT, text);
  console.log(`lib/mocks-2027.json: ${Object.keys(mocks).length} mocks, ${Math.round(text.length / 1024)} KB`);
}
