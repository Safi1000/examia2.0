/**
 * Parts of a class, read out of the notes Google writes after every lesson. The
 * notes list each topic with the time it began ("Shutdown points: ... (00:06:01).").
 * Only the topic names and their times are used: never the text under them,
 * which names students and isn't checked.
 */
export interface ClassPart {
  /** Seconds into the recording. */
  s: number;
  label: string;
}

/** Words that keep their capital inside a sentence. */
const NAMES =
  /^(Ansoff|Porter|Maslow|Herzberg|Taylor|Mayo|McClelland|Vroom|Boston|Matrix|Keynesian|Keynes|Lorenz|Gini|Pareto|Giffen|Veblen|Engel|Fisher|Phillips|Laffer|Kuznets|Marshall|Lerner|Nash|Cambridge|Pakistan|Pakistani|Karachi|Lahore|China|India|America|American|Britain|British|Europe|European|Africa|Asia|English|Urdu|Excel|Apple|Google|Tesla|Toyota|Nike|Uber|Careem|Foodpanda|McDonald's|January|February|March|April|May|June|July|August|September|October|November|December|O|A|AS|A2|I)$/;
const BRITISH: Array<[RegExp, string]> = [
  [/\b(maxim|minim|organ|util|special|central|decentral|national|privat|capital|summar|global|industrial|standard|real|recogn|general|optim|external|internal|amort)i?z(e|es|ed|ing|ation|ations|ational)\b/gi, "$1is$2"],
  [/\banalyz(e|es|ed|ing)\b/gi, "analys$1"],
  [/\blabor\b/gi, "labour"],
  [/\bbehavior(s|al)?\b/gi, "behaviour$1"],
  [/\bfavor(s|able)?\b/gi, "favour$1"],
  [/\bprogram\b/g, "programme"],
  [/\bcenter(s|ed)?\b/gi, "centre$1"],
];
/** Not a part of the lesson, or not for others to read. */
const SKIP = /\b(attendance|absen\w*|fees?|payments? (from|by|due) \w+|personal|health|illness|sick\w*|technical|audio|microphone|mic|connection|internet|screen shar\w*|greet\w*|goodbye|farewell|casual|small talk|student (concerns?|issues?|performance|results?|marks?|grades?)|parents?|discipline|scold\w*)\b/i;

/** "Shutdown Points and Profit-Maximizing Objectives" becomes "Shutdown points and profit maximising objectives". */
export function partLabel(title: string): string {
  const words = title
    .replace(/[\u2010-\u2015]/g, "-")
    .replace(/([A-Za-z])-(?=[A-Za-z])/g, "$1 ")
    .replace(/\s+-\s+/g, ", ")
    .replace(/(^|\s)&(?=\s)/g, "$1and")
    .replace(/[.:;,\s]+$/, "")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ");
  const out = words
    .map((w, i) => {
      const bare = w.replace(/[^A-Za-z0-9&']/g, "").replace(/'s$/, "");
      // Short forms stay as they are: MC, R&D, IAS, PED, 2.5, GDPs.
      if (/^[A-Z0-9&]{2,}s?$/.test(bare) || /\d/.test(bare) || /[a-z][A-Z]/.test(bare)) return w;
      if (/^X$/.test(bare) || (NAMES.test(bare) && !(i > 0 && /^(A|May|March)$/.test(bare)))) return w;
      return i === 0 ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w.toLowerCase();
    })
    .join(" ");
  const neat = BRITISH.reduce((s, [a, b]) => s.replace(a, b), out).replace(/, and /g, " and ");
  return neat.charAt(0).toUpperCase() + neat.slice(1);
}

const seconds = (h: string, m: string, s: string) => Number(h) * 3600 + Number(m) * 60 + Number(s);

/** The parts, in order. Empty when the notes hold no usable list (then the panel simply has no parts). */
export function partsFromNotes(raw: string): ClassPart[] {
  const text = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  // Everyone who spoke, from the transcript at the end: a topic that names one of them is left out.
  const talk = text.split(/^.*- Transcript\s*$/m)[1] ?? "";
  const people = new Set([...talk.matchAll(/^([^\n:]{2,40}):\s/gm)].flatMap((m) => m[1].toLowerCase().split(/[^\p{L}]+/u)).filter((w) => w.length > 2 && w !== "sir"));
  const from = text.search(/^\s*Details\s*$/m);
  if (from < 0) return [];
  const rest = text.slice(from);
  const end = rest.search(/^\s*(You should review Gemini|Suggested next steps|Next steps|.*- Transcript)\b/m);
  const body = end > 0 ? rest.slice(0, end) : rest;
  const items = body.matchAll(/^\s*(?:[*•]\s*)?([^\n:]{4,110}):\s[^\n]*?\((?:(\d{1,2}):)?(\d{1,2}):(\d{2})\)\.?\s*$/gm);
  const out: ClassPart[] = [];
  for (const m of items) {
    const title = m[1].trim();
    if (SKIP.test(title) || title.toLowerCase().split(/[^\p{L}]+/u).some((w) => people.has(w))) continue;
    const s = seconds(m[2] ?? "0", m[3], m[4]);
    const label = partLabel(title);
    if (label.length < 4 || out.some((p) => p.label === label)) continue;
    const last = out.at(-1);
    if (last && s <= last.s) {
      // Two topics at the same time: one part, both names, as long as it stays short.
      if (s === last.s && last.label.length + label.length < 70) last.label += `, then ${label.charAt(0).match(/[A-Z]/) && !/^[A-Z0-9&]{2}/.test(label) ? label.charAt(0).toLowerCase() + label.slice(1) : label}`;
      continue;
    }
    out.push({ s, label });
  }
  // The first part always starts the class.
  if (out.length && out[0].s < 90) out[0].s = 0;
  return out.length >= 2 ? out.slice(0, 16) : [];
}
