import { type NextRequest, NextResponse } from "next/server";
import { serviceClient } from "@/lib/push-server";
import { accessToken, fileIdOf } from "@/lib/google";
import { splitKey } from "@/lib/recording-access";
import { isClassKey, openToStudent } from "@/lib/recording-open-server";
import { studentCaller } from "@/lib/student-caller";
import { REC_RELAY, TICKET_MS, sealTicket } from "@/lib/recording-ticket";

/**
 * POST { key } from a signed-in student: a short-lived address that plays that
 * one recording in the portal's own player (rec-relay/ streams it from Drive).
 * The same rules decide it as decide the list: their own level and subject, and open to them
 * right now. No bytes pass through here.
 *
 * 501 when the relay is turned off: the player then shows Google's own player, as before.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "private, no-store" };
const no = (status: number, error: string) => NextResponse.json({ error }, { status, headers: noStore });

export async function POST(req: NextRequest) {
  if (!REC_RELAY) return no(501, "off");

  const me = await studentCaller(req);
  if (typeof me === "number") return no(me, me === 401 ? "unauthorized" : "forbidden");

  const { key } = ((await req.json().catch(() => null)) ?? {}) as { key?: unknown };
  if (!isClassKey(key)) return no(400, "bad request");
  const { date, classId, subjectId } = splitKey(key);

  const sb = serviceClient();
  const now = Date.now();
  try {
    const until = await openToStudent(sb, me, key, now);
    if (!until) return no(403, "closed");

    const { data: row } = await sb.from("class_links").select("recording_url").eq("on_date", date).eq("class_id", classId).eq("subject_id", subjectId).maybeSingle();
    const file = row?.recording_url ? fileIdOf(row.recording_url as string) : null;
    if (!file) return no(404, "no video");
    const pass = await accessToken(sb);
    if (!pass) return no(503, "google");
    const ends = Math.min(now + TICKET_MS, until);
    return NextResponse.json({ src: `${REC_RELAY}/v/${await sealTicket({ f: file, t: pass, x: ends })}`, ends }, { headers: noStore });
  } catch (e) {
    console.error("[recordings] stream", e);
    return no(503, "busy");
  }
}
