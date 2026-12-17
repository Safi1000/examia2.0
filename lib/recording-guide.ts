export type GuideSlot = { level: string; subject: string; date: string };
type Point = readonly [string, string];
type Guide = { length: string; points: Point[] };

// Hand-checked navigation cues only. Lengths are approximate transcript end times.
const guides: Record<string, Guide> = {
  "A2|Accounting|2026-12-10": { length: "35:51", points: [
    ["00:00", "IAS 2: cost and net realisable value"],
    ["04:29", "Worked example: goods A, B and C"],
    ["10:38", "Inventory valuation methods"],
    ["14:38", "IAS 8: policy or estimate?"],
    ["17:19", "Changing a policy"],
    ["23:14", "Revising an estimate"],
    ["26:06", "Errors and materiality"],
    ["31:26", "IAS 10: events after the year end"],
    ["32:17", "Inventory after a shortage"],
    ["32:42", "Adjusting event or not?"],
  ] },
  "AS|Economics|2026-12-12": { length: "33:37", points: [
    ["00:00", "Recap"],
    ["01:46", "Government subsidies"],
    ["04:02", "Total subsidy on the diagram"],
    ["23:46", "Why set a maximum price below equilibrium?"],
    ["24:41", "What a legal ceiling means"],
    ["25:03", "Quantity demanded"],
    ["25:15", "Quantity supplied"],
    ["25:44", "Why a shortage develops"],
    ["30:01", "Applying a maximum price"],
  ] },
  "AS|Accounting|2026-12-09": { length: "38:25", points: [
    ["00:00", "Accruals and prepayments"],
    ["05:31", "Monthly charge and annual expense"],
    ["14:35", "Rent account and bank entry"],
    ["20:36", "Rent expense and closing accrual"],
    ["25:29", "Bank as the balancing figure"],
    ["27:10", "Opening prepayment"],
    ["36:35", "Checking the ledger using months"],
  ] },
  "A2|Economics|2026-12-10": { length: "35:59", points: [
    ["00:00", "Introduction"],
    ["01:09", "The shutdown point"],
    ["21:59", "Substitutes: the Apple example"],
    ["30:41", "Comparing types of efficiency"],
    ["32:11", "Productive efficiency"],
    ["32:21", "Allocative efficiency: price and marginal cost"],
    ["33:01", "Dynamic efficiency"],
    ["33:39", "X-inefficiency"],
  ] },
  "AS|Business Studies|2026-12-12": { length: "39:46", points: [
    ["00:00", "Cooperation at work"],
    ["08:06", "What is a trade union?"],
    ["09:04", "Managers and employee rights"],
    ["16:31", "Collective bargaining"],
  ] },
};

export function guideFor(slot: GuideSlot): Guide | undefined {
  const subject = slot.subject === "Business" ? "Business Studies" : slot.subject;
  return guides[[slot.level, subject, slot.date].join("|")];
}

export function secondsAt(value: string) {
  const match = /^(\d{1,3}):([0-5]\d)$/.exec(value.trim());
  return match ? Number(match[1]) * 60 + Number(match[2]) : -1;
}

// Keep the original access parameters. Never construct playback links from stored notes.
export function driveAt(raw: string, time: string) {
  const seconds = secondsAt(time);
  if (seconds < 0) return null;
  try {
    const url = new URL(raw);
    if (url.origin !== "https://drive.google.com" || !/^\/file\/d\/[\w-]+\/(view|preview)\/?$/.test(url.pathname)) return null;
    url.pathname = url.pathname.replace(/\/(preview|view)\/?$/, "/view");
    url.searchParams.set("t", String(seconds));
    return url.href;
  } catch { return null; }
}
