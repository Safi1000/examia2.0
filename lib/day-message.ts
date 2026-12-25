/**
 * One message for the day (Hamza, 25 Dec 2026): at 2:30 pm a student gets one
 * notification with everything the day holds, in place of a separate one for
 * each homework, recording and test to come. Pure; lib/push-server.ts gathers
 * the parts and sends it.
 *
 * Still sent on their own, at their own moment: a class that has started, a
 * test about to close, a class change, results, notices, and a study time the
 * student picked. And anything whose time would pass before the next message.
 */

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Pakistan is five hours ahead all year. */
const PKT = 5 * HOUR;
/** 2:30 pm. */
const SEND_AT = 14.5 * HOUR;
/** Sent up to 5 pm, so a timer that was down for an hour doesn't lose the day's message. */
const SEND_UNTIL = 17 * HOUR;
/** Something due sooner than this after the next message is told before it. */
const LEAD = 2 * HOUR;

/** Midnight in Pakistan that day, ms. */
const dayStart = (now: number) => Math.floor((now + PKT) / DAY) * DAY - PKT;

export const inDayWindow = (now: number) => now >= dayStart(now) + SEND_AT && now < dayStart(now) + SEND_UNTIL;

/** When the next day message goes: today's if it is still to come, else tomorrow's. */
export function nextDayMessage(now: number): number {
  const today = dayStart(now) + SEND_AT;
  return now < today ? today : today + DAY;
}

/** True when the next day message comes in good time for this, so it needs no notification of its own. */
export const canWait = (deadline: number, now: number) => deadline >= nextDayMessage(now) + LEAD;

/** What today's message covers: up to the first moment tomorrow's could cover. */
export const dayHorizon = (now: number) => dayStart(now) + SEND_AT + DAY + LEAD;

/** One line of the message. */
export interface DayPart {
  /** For the order: the moment it is about. */
  at: number;
  /** A whole sentence: "Accounting homework is due today at 9 PM." */
  line: string;
  /** The title when it is the only thing: "Homework due today". */
  title: string;
  url: string;
  /** Today's classes: listed with the rest, never a reason to send on their own. */
  context?: boolean;
}

const WORDS = ["", "One thing", "Two things", "Three things", "Four things", "Five things", "Six things"];
/** More than this many lines and the rest are counted. */
const LINES = 4;

/** The notification, or null when the day has nothing to say. */
export function dayCopy(parts: DayPart[]): { title: string; body: string; url: string } | null {
  const usable = parts.filter((p) => p.line.trim() && !/\bundefined\b|\bnull\b|\bNaN\b|Invalid Date/.test(p.line));
  const own = usable.filter((p) => !p.context);
  if (!own.length) return null;
  const sorted = [...usable].sort((a, b) => a.at - b.at);
  if (sorted.length === 1) return { title: own[0].title, body: own[0].line, url: own[0].url };
  // Five lines cost the same as four and "one more".
  const shown = sorted.length <= LINES + 1 ? sorted : sorted.slice(0, LINES);
  const more = sorted.length - shown.length;
  return {
    title: `${WORDS[sorted.length] ?? `${sorted.length} things`} for today`,
    body: `${shown.map((p) => p.line).join(" ")}${more ? ` And ${more} more on your Home page.` : ""}`,
    url: own.length === 1 ? own[0].url : "/dashboard",
  };
}
