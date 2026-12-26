import { secondsAt } from "@/lib/recording-guide";

/** A student's own notes on a class, each tied to a second of the video. Kept on this device, per student and class. */
export interface Moment {
  /** Seconds into the video. */
  s: number;
  text: string;
}

const keyOf = (studentId: string, recKey: string) => JSON.stringify(["ht-moments-v1", studentId, recKey]);

export function readMoments(studentId: string, recKey: string): Moment[] {
  try {
    const rows: unknown = JSON.parse(localStorage.getItem(keyOf(studentId, recKey)) ?? "[]");
    if (Array.isArray(rows))
      return rows
        .filter((n) => typeof n?.time === "string" && secondsAt(n.time) >= 0 && typeof n.text === "string")
        .map((n) => ({ s: secondsAt(n.time as string), text: n.text as string }))
        .sort((a, b) => a.s - b.s);
  } catch {}
  return [];
}

/** False when the browser won't keep them (private window, full storage). */
export function writeMoments(studentId: string, recKey: string, list: Moment[]): boolean {
  try {
    const two = (n: number) => String(n).padStart(2, "0");
    if (list.length) localStorage.setItem(keyOf(studentId, recKey), JSON.stringify(list.map((m) => ({ time: `${two(Math.floor(m.s / 60))}:${two(Math.floor(m.s % 60))}`, text: m.text }))));
    else localStorage.removeItem(keyOf(studentId, recKey));
    return true;
  } catch {
    return false;
  }
}
