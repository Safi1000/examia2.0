/**
 * Calendar files (.ics) that a phone or computer opens in its own calendar.
 * Pure: events go in, the file's text comes out.
 */

/** Calendar files treat commas, semicolons and backslashes as separators: they have to be escaped in text. */
export const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1").replace(/\r?\n/g, "\\n");

/** A line may hold 75 bytes; a longer one carries on after a line break and a space. */
function fold(line: string): string {
  const parts = [line.slice(0, 70)];
  for (let i = 70; i < line.length; i += 70) parts.push(line.slice(i, i + 70));
  return parts.join("\r\n ");
}

export interface DayEvent {
  /** Stays the same for the same event, so adding it twice does not make two. */
  id: string;
  /** YYYY-MM-DD */
  date: string;
  title: string;
  note?: string;
  /** Remind this many days before. */
  remind?: number;
}

const day = (ymd: string, add = 0) => new Date(Date.parse(`${ymd}T00:00:00Z`) + add * 86_400_000).toISOString().slice(0, 10).replace(/-/g, "");

/** One file of events that each last a whole day. */
export function dayCalendar(events: DayEvent[], now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Hamza Teaches//Exam dates//EN",
    ...events.flatMap((e) => [
      "BEGIN:VEVENT",
      `UID:${e.id}@hamzateaches.com`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${day(e.date)}`,
      `DTEND;VALUE=DATE:${day(e.date, 1)}`,
      `SUMMARY:${icsText(e.title)}`,
      ...(e.note ? [`DESCRIPTION:${icsText(e.note)}`] : []),
      "TRANSP:TRANSPARENT",
      ...(e.remind ? ["BEGIN:VALARM", `TRIGGER:-P${e.remind}D`, "ACTION:DISPLAY", `DESCRIPTION:${icsText(e.title)}`, "END:VALARM"] : []),
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
    "",
  ]
    .map(fold)
    .join("\r\n");
}
