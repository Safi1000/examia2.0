import { type NextRequest, NextResponse } from "next/server";
import { staffWith } from "@/lib/admin-auth";
import { serviceClient } from "@/lib/push-server";
import { ensureBucket, many, read, serial, storageReady, write } from "@/lib/teacher-files";
import { applyPatch, cleanList, cleanPatch, emptyHand, isId, type Hand, type PartList } from "@/lib/mark-data";

/**
 * Marking by question part (lib/mark-data.ts), for Hamza and staff who mark.
 *
 * POST { keys, students }: the part lists and student files asked for.
 * PUT { key, list }: saves one paper's part list.
 * PUT { studentId, patch }: one change to one student's file.
 *
 * Small JSON files in the private "teacher" bucket, one per paper
 * (parts/<key>.json) and one per student (hand/<id>.json), read and written
 * only here with the server key. No database change was needed.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const BODY_MAX = 60_000;
const LIST_MAX = 400;
const headers = { "Cache-Control": "private, no-store" };
const say = (body: unknown, status = 200) => NextResponse.json(body, { status, headers });

async function bodyOf(req: NextRequest): Promise<Record<string, unknown> | null> {
  const raw = await req.text().catch(() => "");
  if (raw.length > BODY_MAX) return null;
  try {
    const v: unknown = JSON.parse(raw);
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
const ids = (v: unknown) => [...new Set((Array.isArray(v) ? v : []).filter(isId))].slice(0, LIST_MAX);

export async function POST(req: NextRequest) {
  if (!(await staffWith(req, "marking", "tests"))) return say({ error: "forbidden" }, 403);
  if (!storageReady()) return say({ parts: {}, hands: {}, ready: false });
  const body = await bodyOf(req);
  if (!body) return say({ error: "bad request" }, 400);
  try {
    const sb = serviceClient();
    await ensureBucket(sb);
    const [parts, hands] = await Promise.all([many<PartList>(sb, "parts", ids(body.keys)), many<Hand>(sb, "hand", ids(body.students))]);
    return say({ parts, hands, ready: true });
  } catch (err) {
    console.error("[mark-data] read", err instanceof Error ? err.message : err);
    return say({ error: "Couldn't read the marks. Try again." }, 500);
  }
}

export async function PUT(req: NextRequest) {
  if (!(await staffWith(req, "marking", "tests"))) return say({ error: "forbidden" }, 403);
  if (!storageReady()) return say({ error: "Marking by question isn't set up on the server yet." }, 503);
  const body = await bodyOf(req);
  try {
    const sb = serviceClient();
    if (body && isId(body.key)) {
      const list = cleanList(body.list), key = body.key;
      if (!list) return say({ error: "bad request" }, 400);
      await ensureBucket(sb);
      await serial(`parts/${key}`, () => write(sb, `parts/${key}.json`, list));
      return say({ ok: true, list });
    }
    if (body && isId(body.studentId)) {
      const patch = cleanPatch(body.patch), id = body.studentId;
      if (!patch) return say({ error: "bad request" }, 400);
      await ensureBucket(sb);
      const hand = await serial(`hand/${id}`, async () => {
        const next = applyPatch((await read<Hand>(sb, `hand/${id}.json`)) ?? emptyHand(), patch);
        await write(sb, `hand/${id}.json`, next);
        return next;
      });
      return say({ ok: true, hand });
    }
    return say({ error: "bad request" }, 400);
  } catch (err) {
    console.error("[mark-data] save", err instanceof Error ? err.message : err);
    return say({ error: "Couldn't save. Try again." }, 500);
  }
}
