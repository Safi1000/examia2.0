import type { SupabaseClient } from "@supabase/supabase-js";
import { classNotesText } from "@/lib/google";
import { partsFromNotes, type ClassPart } from "@/lib/class-parts";

/**
 * A class's parts, kept once found: one tiny private file per class. Google's
 * notes arrive some minutes after the lesson, so "not there yet" is never kept.
 */
const BUCKET = "teacher";
const fileOf = (key: string) => `class-parts/${key.replaceAll("|", "_")}.json`;
/** Asked and not there: don't ask Google again for this class for ten minutes. */
const missed = new Map<string, number>();
const WAIT_MS = 10 * 60_000;

export async function classParts(sb: SupabaseClient, token: () => Promise<string | null>, key: string, eventId: string | null): Promise<ClassPart[]> {
  const kept = await sb.storage
    .from(BUCKET)
    .download(fileOf(key))
    .then(async ({ data }) => (data ? (JSON.parse(await data.text()) as ClassPart[]) : null))
    .catch(() => null);
  if (Array.isArray(kept)) return kept;
  if (!eventId || (missed.get(key) ?? 0) > Date.now()) return [];
  const pass = await token();
  const text = pass ? await classNotesText(pass, eventId) : null;
  if (!text) {
    missed.set(key, Date.now() + WAIT_MS);
    if (missed.size > 500) missed.delete(missed.keys().next().value as string);
    return [];
  }
  const parts = partsFromNotes(text);
  await sb.storage
    .from(BUCKET)
    .upload(fileOf(key), JSON.stringify(parts), { contentType: "application/json", upsert: true })
    .catch(() => {});
  return parts;
}
