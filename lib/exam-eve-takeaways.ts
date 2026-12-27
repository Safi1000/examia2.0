/**
 * Exam eve (Home, the evening before a paper): three things the examiners
 * keep saying about each syllabus. Copied word for word from
 * lib/examiner-reports.json: the newest series for each code, the first
 * sentence of its first three takeaways (a takeaway with a hyphen or a dash
 * in that sentence is passed over, since visible text never carries one).
 * Kept here, not read from the JSON, so Home does not carry that 900 KB file.
 * When a newer report is added to the JSON, copy its lines here the same way.
 */
export const EXAM_EVE_TAKEAWAYS: Record<string, { series: string; lines: [string, string, string] }> = {
  "0450": {
    series: "m26",
    lines: [
      "Be precise in definitions.",
      "Give a different piece of context for each point.",
      "Develop each point differently to earn analysis.",
    ],
  },
  "0452": {
    series: "m26",
    lines: [
      "In written questions, use the facts in the scenario.",
      "Ledger accounts go wrong when double entry is shaky, so practise the basic entries until they are automatic.",
      "Do not put irrelevant items in an account or statement.",
    ],
  },
  "0455": {
    series: "m26",
    lines: [
      "Asked for the other side? Make a new point. Do not just flip your first sentence.",
      "Explain every point you list.",
      "Discussion questions need both sides and a conclusion.",
    ],
  },
  "9609": {
    series: "m26",
    lines: [
      "Answer the exact question set.",
      "Use the tables and figures in the case.",
      "Spell out every step of a chain of reasoning.",
    ],
  },
  "9706": {
    series: "m26",
    lines: [
      "On ledger accounts, label every entry with the name of the other account, not a description of the transaction.",
      "In decision questions, use the facts in the scenario, give both sides and then state a clear decision.",
      "Show supported workings whenever you adjust a figure in a financial statement, and use current accounting terms.",
    ],
  },
  "9708": {
    series: "m26",
    lines: [
      "Most wrong answers on multiple choice came from weak command of basic terms.",
      "Answer the exact question set.",
      "Draw diagrams carefully, label every curve and point, and tie each one to your written explanation.",
    ],
  },
};
