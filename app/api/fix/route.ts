import { CLOUDINARY_CLOUD } from "@/lib/config";
import { type NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import type { serviceClient } from "@/lib/push-server";
import { DEMO, DEMO_STUDENT_ID } from "@/lib/demo";
import { isId } from "@/lib/mark-data";
import { fixState } from "@/lib/fix-loop";
import { db, fixForResult, questionsFor, readFixes, ready, saveGo } from "@/lib/fix-server";

/**
 * The signed-in student's own fix loop (lib/fix-loop.ts).
 *
 * GET: every topic they are fixing, for Home.
 * GET ?test=<id>: the one for that result, made the first time it is opened.
 * GET ?test=<id>&go=1: the questions of the go that is ready now.
 * POST { test, go, picks } or { test, go, photos }: one finished go. Marked
 *   here, never in the browser. Sending it twice is harmless.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const say = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

async function studentOf(req: NextRequest, sb: ReturnType<typeof serviceClient> | null): Promise<string | null> {
  if (!sb) return DEMO ? DEMO_STUDENT_ID : null;
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!token) return null;
  const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false, autoRefreshToken: false } });
  const { data } = await anon.auth.getUser();
  if (!data.user) return null;
  const { data: row } = await sb.from("students").select("id").eq("user_id", data.user.id).maybeSingle();
  return (row?.id as string | undefined) ?? null;
}

export async function GET(req: NextRequest) {
  if (!ready()) return say({ fixes: [], fix: null });
  try {
    const sb = db(), student = await studentOf(req, sb);
    if (!student) return say({ error: "unauthorized" }, 401);
    const q = new URL(req.url).searchParams, test = q.get("test");
    if (!test) return say({ fixes: (await readFixes(sb, student)).fixes });
    if (!isId(test)) return say({ error: "bad request" }, 400);
    const fix = await fixForResult(sb, student, test);
    if (!q.has("go")) return say({ fix });
    const open = fix && ["start", "again"].includes(fixState(fix, Date.now()));
    return say({ fix, questions: open ? questionsFor(fix, fix.next) : [] });
  } catch (err) {
    console.error("[fix] read", err instanceof Error ? err.message : err);
    return say({ error: "Couldn't load this. Try again." }, 500);
  }
}

/** Only pictures from the portal's own upload. */
const isPhoto = (u: unknown): u is string => typeof u === "string" && u.length < 400 && u.startsWith(CLOUDINARY_CLOUD ? `https://res.cloudinary.com/${CLOUDINARY_CLOUD}/` : "https://res.cloudinary.com/");

export async function POST(req: NextRequest) {
  if (!ready()) return say({ error: "This isn't set up yet." }, 503);
  try {
    const sb = db(), student = await studentOf(req, sb);
    if (!student) return say({ error: "You've been signed out. Sign in again." }, 401);
    const raw = await req.text().catch(() => "");
    if (raw.length > 8000) return say({ error: "bad request" }, 400);
    const b = JSON.parse(raw || "{}") as { test?: unknown; go?: unknown; picks?: unknown; photos?: unknown };
    const picks = Array.isArray(b.picks) && b.picks.length <= 10 && b.picks.every((p) => typeof p === "string" && /^[A-D]$/.test(p)) ? (b.picks as string[]) : undefined;
    const photos = Array.isArray(b.photos) && b.photos.length <= 6 && b.photos.every(isPhoto) ? (b.photos as string[]) : undefined;
    if (!isId(b.test) || typeof b.go !== "number" || (!picks && !photos)) return say({ error: "bad request" }, 400);
    const fix = await saveGo(sb, student, b.test, b.go, { picks, photos });
    return fix ? say({ fix }) : say({ error: "This one isn't open right now. Go back and open it again." }, 409);
  } catch (err) {
    console.error("[fix] save", err instanceof Error ? err.message : err);
    return say({ error: "Couldn't save. Check your internet and try again." }, 500);
  }
}
