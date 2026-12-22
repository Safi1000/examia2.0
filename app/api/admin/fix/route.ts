import { type NextRequest, NextResponse } from "next/server";
import { staffWith } from "@/lib/admin-auth";
import { DEMO } from "@/lib/demo";
import { isId } from "@/lib/mark-data";
import { allFixes, checkGo, closeFix, db, questionsFor, ready } from "@/lib/fix-server";

/**
 * The fix loop for Hamza and staff who mark (the To do board).
 *
 * GET: every student's topics being fixed, with the question behind any
 *   written answer still to check.
 * POST { student, test, go, ok }: a written answer checked.
 * POST { student, test, closed: true }: sorted out in class.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const say = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const allowed = async (req: NextRequest) => DEMO || !!(await staffWith(req, "marking", "tests"));

export async function GET(req: NextRequest) {
  if (!(await allowed(req))) return say({ error: "forbidden" }, 403);
  if (!ready()) return say({ fixes: {}, questions: {} });
  try {
    const fixes = await allFixes(db());
    const questions = Object.fromEntries(Object.values(fixes).flat().flatMap((f) => (f.kind === "written" ? questionsFor(f, f.goes.filter((g) => g.ok === undefined).flatMap((g) => g.ids)).map((q) => [q.id, q] as const) : [])));
    return say({ fixes, questions });
  } catch (err) {
    console.error("[fix] board", err instanceof Error ? err.message : err);
    return say({ error: "Couldn't load the topics being fixed." }, 500);
  }
}

export async function POST(req: NextRequest) {
  if (!(await allowed(req))) return say({ error: "forbidden" }, 403);
  if (!ready()) return say({ error: "This isn't set up on the server yet." }, 503);
  try {
    const b = (await req.json().catch(() => ({}))) as { student?: unknown; test?: unknown; go?: unknown; ok?: unknown; closed?: unknown };
    if (!isId(b.student) || !isId(b.test)) return say({ error: "bad request" }, 400);
    const fix = b.closed === true ? await closeFix(db(), b.student, b.test) : typeof b.go === "number" && typeof b.ok === "boolean" ? await checkGo(db(), b.student, b.test, b.go, b.ok) : null;
    return fix ? say({ fix }) : say({ error: "That answer isn't there any more. Load the page again." }, 409);
  } catch (err) {
    console.error("[fix] check", err instanceof Error ? err.message : err);
    return say({ error: "Couldn't save. Try again." }, 500);
  }
}
