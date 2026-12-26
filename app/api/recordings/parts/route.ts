import { type NextRequest, NextResponse } from "next/server";
import { serviceClient } from "@/lib/push-server";
import { accessToken } from "@/lib/google";
import { splitKey } from "@/lib/recording-access";
import { isClassKey, openToStudent } from "@/lib/recording-open-server";
import { studentCaller } from "@/lib/student-caller";
import { classParts } from "@/lib/class-parts-server";

/**
 * GET ?key=<class> from a signed-in student: the parts of that class (topic
 * names and times), read from the notes Google writes after each lesson. Only
 * for a class that is open to them. An empty list when there are none: the player works the same.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const say = (body: unknown, status = 200, keep = "private, no-store") => NextResponse.json(body, { status, headers: { "Cache-Control": keep } });
  const me = await studentCaller(req);
  if (typeof me === "number") return say({ error: me === 401 ? "unauthorized" : "forbidden" }, me);
  const key = req.nextUrl.searchParams.get("key") ?? "";
  if (!isClassKey(key)) return say({ error: "bad request" }, 400);
  const { date, classId, subjectId } = splitKey(key);
  const sb = serviceClient();
  try {
    // The same door as the video: their own subject, and open to them now.
    if (!(await openToStudent(sb, me, key, Date.now()))) return say({ error: "closed" }, 403);
    const { data: row } = await sb.from("class_links").select("event_id,recording_url").eq("on_date", date).eq("class_id", classId).eq("subject_id", subjectId).maybeSingle();
    if (!row?.recording_url) return say({ parts: [] });
    const parts = await classParts(sb, () => accessToken(sb), key, (row.event_id as string | null) ?? null);
    return say({ parts }, 200, parts.length ? "private, max-age=86400" : "private, no-store");
  } catch (e) {
    console.error("[recordings] parts", e);
    return say({ parts: [] });
  }
}
