/**
 * The reason behind each multiple choice answer, for the past paper topic pages.
 * Same small files as the practice page (public/mcq-reasons, made by
 * scripts/build-mcq-reasons.mjs). A question repeated in other papers is kept
 * once there; `s` in the file says which other question ids share that row, and
 * `x` holds the reason for a question the practice asks under another topic.
 */
import { readTopicFile, type Reason } from "@/lib/mcq-practice";

/** Every reason in a topic file by question id ("0452_m22_12#1"), repeats included. Empty when the file is not right. */
export function reasonsById(f: unknown): Map<string, Reason> {
  const out = new Map<string, Reason>();
  const items = readTopicFile(f);
  if (!items) return out;
  for (const q of items) if (q.id && q.reason) out.set(q.id, q.reason);
  const { s, x } = f as { s?: Record<string, number>; x?: Record<string, [string, Record<string, string>, string]> };
  for (const [id, at] of Object.entries(s ?? {})) {
    const reason = items[at]?.reason;
    if (reason) out.set(id, reason);
  }
  for (const [id, r] of Object.entries(x ?? {})) if (Array.isArray(r) && r[0] && r[2]) out.set(id, { why: r[0], not: r[1] ?? {}, rule: r[2] });
  return out;
}
