import { type NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { notifyAnnouncement, notifyChosen, pushReady } from "@/lib/push-server";

/** Hamza chose to send a notice to phones too (quiet rules apply). Admin only. */
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  // Not set up on the server is not "no phones to notify": answered as a send that couldn't go out, so the console says so.
  if (!pushReady()) return NextResponse.json({ sent: 0, ready: false, error: "phone notifications are not set up" }, { status: 503 });
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!token) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data } = await sb.auth.getUser();
  // Owner only: the assistant never sends a notice to every phone.
  const meta = data.user?.app_metadata as { role?: string; staff?: string } | undefined;
  if (meta?.role !== "admin" || meta.staff === "ta") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const { id, cohortId, text, studentIds } = ((await req.json().catch(() => null)) ?? {}) as { id?: string; cohortId?: string | null; text?: string; studentIds?: unknown };
  if (typeof id !== "string" || !/^[\w-]{1,64}$/.test(id) || typeof text !== "string" || !text.trim()) return NextResponse.json({ error: "bad request" }, { status: 400 });
  try {
    // Chosen students (or online only, in person only): just their phones.
    if (Array.isArray(studentIds)) {
      const ids = studentIds.filter((x): x is string => typeof x === "string" && /^[\w-]{1,64}$/.test(x)).slice(0, 2000);
      const { sent, quiet } = await notifyChosen(id, ids, text.trim().slice(0, 2000));
      return NextResponse.json({ sent, quiet: !!quiet });
    }
    // Only the first lines reach a phone anyway; the rest is never needed here.
    const { sent, held } = await notifyAnnouncement(id, typeof cohortId === "string" ? cohortId : null, text.trim().slice(0, 2000));
    return NextResponse.json({ sent, held: !!held });
  } catch (e) {
    console.error("[notify] announcement", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "could not send" }, { status: 502 });
  }
}
