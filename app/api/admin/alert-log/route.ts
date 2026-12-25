import { type NextRequest, NextResponse } from "next/server";
import { adminIdFromRequest } from "@/lib/admin-auth";
import { allRows, serviceClient } from "@/lib/push-server";

/**
 * Hamza only: every phone alert of the last 8 days that asks a student to do
 * something, for "Alerts this week" and the list of who to speak to
 * (lib/alert-results.ts). Only student, kind, ref and time go back. Never staff.
 *
 *   GET   { rows: [[studentId, kind, ref, sentAt]] }
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "private, no-store" };
const KINDS = ["classes", "tests", "assignments", "recordings", "nudge"];
const DAYS = 8;

export async function GET(req: NextRequest) {
  if (!(await adminIdFromRequest(req))) return NextResponse.json({ error: "forbidden" }, { status: 403, headers: noStore });
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.NEXT_PUBLIC_SUPABASE_URL) return NextResponse.json({ error: "This isn't set up on the server yet." }, { status: 503, headers: noStore });
  try {
    const sb = serviceClient();
    const from = new Date(Date.now() - DAYS * 86_400_000).toISOString();
    const { data, error } = await allRows((a, b) =>
      sb.from("notify_log").select("student_id,kind,ref,sent_at").in("kind", KINDS).gte("sent_at", from).order("student_id").order("kind").order("ref").range(a, b),
    );
    if (error) throw new Error(error.message);
    return NextResponse.json({ rows: (data ?? []).map((r) => [r.student_id, r.kind, r.ref, r.sent_at]) }, { headers: noStore });
  } catch (e) {
    console.error("[alert log]", e);
    return NextResponse.json({ error: "Couldn't load. Try again." }, { status: 502, headers: noStore });
  }
}
