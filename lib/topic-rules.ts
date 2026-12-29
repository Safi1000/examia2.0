/**
 * "Know these first" on a topic page: up to three short rules, word for word
 * from the reasons already written for that topic's questions. Like
 * lib/topic-insights.json, lib/topic-rules.json holds references only (question
 * ids), so correcting a reason corrects the rule here. A reference whose reason
 * has gone is dropped. The three were picked by reading, to cover the topic.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Reason } from "@/lib/mcq-practice";
import { reasonsById } from "@/lib/mcq-reasons";
import data from "@/lib/topic-rules.json";

const RULES = data as Record<string, Record<string, string[]>>;
const cache = new Map<string, Map<string, Reason>>();

/** The reasons in one topic file ("/mcq-reasons/7707/3-3.json"), by question id. Server only. */
export function topicReasons(file: string): Map<string, Reason> {
  const hit = cache.get(file);
  if (hit) return hit;
  const at = /^\/mcq-reasons\/(\d{4})\/([\w-]+\.json)$/.exec(file);
  let out = new Map<string, Reason>();
  if (at) {
    try {
      out = reasonsById(JSON.parse(readFileSync(path.join(process.cwd(), "public", "mcq-reasons", at[1], at[2]), "utf8")));
    } catch {
      /* no file: the page simply has no reasons */
    }
  }
  cache.set(file, out);
  return out;
}

export function topicRules(code: string, slug: string, reasonsFile?: string): string[] {
  const ids = RULES[code]?.[slug];
  if (!ids || !reasonsFile) return [];
  const reasons = topicReasons(reasonsFile);
  return ids.flatMap((id) => reasons.get(id)?.rule ?? []);
}
