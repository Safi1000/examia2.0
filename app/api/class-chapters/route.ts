import { type NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-auth";
import { serviceClient } from "@/lib/push-server";
import { REVISION, bookByKey, chapterInfo, setStart, sortBook, taughtSoFar } from "@/lib/class-chapters";
import { chaptersFromNotes, chaptersNotesHidden, mutateChapters, readChapters } from "@/lib/class-chapters-server";
import { checkKey } from "@/lib/notes-import-server";
import { pkDate } from "@/lib/timetable";

/**
 * Class chapters (teacher only; students get theirs with /api/recordings/student).
 *
 * GET: the chapters file. With the notes upload key instead of a sign in: only
 * which chapters each class has covered and since when (tools/ht.py covered).
 * POST { action }:
 *   start      { book, date, ch, key? }  this chapter from that class on (key: also drop that class's own setting)
 *   one        { key, ch }               just this one class (ch null = back to following the others)
 *   notes-on   { found: [{ book, ch, note }] }  notes switched on for students: move classes on, forward only
 *   notes-off  { notes: [id] }           those notes were hidden again: take back what they moved
 *   confirm    { book, rows: [{ key, ch }] }  Hamza went through the whole class: save its list in one go
 *   show       { on }                    students can see the sorted classes' chapters, or not
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "private, no-store" };
const ready = () => !!(process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.NEXT_PUBLIC_SUPABASE_URL);
const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isKey = (k: unknown): k is string => typeof k === "string" && /^\d{4}-\d{2}-\d{2}\|[A-Za-z0-9_-]{1,64}\|[A-Za-z0-9_-]{1,64}$/.test(k);
const isId = (v: unknown): v is string => typeof v === "string" && /^[\w-]{1,64}$/.test(v);

export async function GET(req: NextRequest) {
  const key = req.headers.get("x-notes-key");
  if (key && ready()) {
    const sb = serviceClient();
    if (!(await checkKey(sb, key))) return NextResponse.json({ error: "That upload key isn't valid. Make a new one in Settings." }, { status: 401, headers: noStore });
    return NextResponse.json({ taught: taughtSoFar(await readChapters(sb)) }, { headers: noStore });
  }
  if (!(await isAdminRequest(req))) return NextResponse.json({ error: "forbidden" }, { status: 403, headers: noStore });
  if (!ready()) return NextResponse.json({ file: null }, { headers: noStore });
  return NextResponse.json({ file: await readChapters(serviceClient()) }, { headers: noStore });
}

type Body = { action?: unknown; book?: unknown; date?: unknown; ch?: unknown; key?: unknown; found?: unknown; notes?: unknown; rows?: unknown; on?: unknown };

export async function POST(req: NextRequest) {
  if (!(await isAdminRequest(req))) return NextResponse.json({ error: "forbidden" }, { status: 403, headers: noStore });
  if (!ready()) return NextResponse.json({ error: "This isn't set up on the server yet." }, { status: 503, headers: noStore });
  const raw = await req.text().catch(() => "");
  if (raw.length > 80_000) return NextResponse.json({ error: "bad request" }, { status: 413, headers: noStore });
  let body: Body = {};
  try {
    body = JSON.parse(raw || "{}");
  } catch {
    return NextResponse.json({ error: "bad request" }, { status: 400, headers: noStore });
  }
  const bad = () => NextResponse.json({ error: "bad request" }, { status: 400, headers: noStore });
  const sb = serviceClient();
  try {
    switch (body.action) {
      case "start": {
        const book = typeof body.book === "string" ? bookByKey(body.book) : null;
        if (!book || !isDate(body.date) || typeof body.ch !== "string" || !chapterInfo(book, body.ch)) return bad();
        if (body.key !== undefined && !isKey(body.key)) return bad();
        const { file } = await mutateChapters(sb, (f) => {
          if (isKey(body.key)) delete f.one[body.key];
          setStart(f, book.key, body.date as string, body.ch as string, "tap");
        });
        return NextResponse.json({ file }, { headers: noStore });
      }
      case "one": {
        if (!isKey(body.key)) return bad();
        if (body.ch !== null && (typeof body.ch !== "string" || !(body.ch === REVISION || /^\d{1,2}(?:\.\d{1,2}){0,2}$/.test(body.ch)))) return bad();
        const { file } = await mutateChapters(sb, (f) => {
          if (body.ch === null) delete f.one[body.key as string];
          else f.one[body.key as string] = body.ch as string;
        });
        return NextResponse.json({ file }, { headers: noStore });
      }
      case "notes-on": {
        if (!Array.isArray(body.found) || body.found.length > 200) return bad();
        const found = (body.found as Array<Record<string, unknown>>)
          .filter((x) => x && typeof x.book === "string" && typeof x.ch === "string" && isId(x.note) && bookByKey(x.book) && chapterInfo(bookByKey(x.book)!, x.ch))
          .map((x) => ({ bookKey: x.book as string, ch: x.ch as string, note: x.note as string }));
        const moved = await chaptersFromNotes(sb, found);
        return NextResponse.json({ moved, file: await readChapters(sb) }, { headers: noStore });
      }
      case "notes-off": {
        if (!Array.isArray(body.notes) || body.notes.length > 500 || !body.notes.every(isId)) return bad();
        const changed = await chaptersNotesHidden(sb, body.notes as string[]);
        return NextResponse.json({ changed, file: await readChapters(sb) }, { headers: noStore });
      }
      case "confirm": {
        const book = typeof body.book === "string" ? bookByKey(body.book) : null;
        if (!book || !Array.isArray(body.rows) || !body.rows.length || body.rows.length > 400) return bad();
        const rows = (body.rows as Array<Record<string, unknown>>).map((r) => ({ key: r?.key, ch: r?.ch }));
        const fine = rows.every((r) => isKey(r.key) && (r.ch === null || r.ch === REVISION || (typeof r.ch === "string" && !!chapterInfo(book, r.ch))));
        if (!fine || new Set(rows.map((r) => r.key)).size !== rows.length) return bad();
        const { file } = await mutateChapters(sb, (f) => sortBook(f, book.key, rows as Array<{ key: string; ch: string | null }>, pkDate(Date.now())));
        return NextResponse.json({ file }, { headers: noStore });
      }
      case "show": {
        if (typeof body.on !== "boolean") return bad();
        const { file } = await mutateChapters(sb, (f) => {
          if (body.on) f.show = true;
          else delete f.show;
        });
        return NextResponse.json({ file }, { headers: noStore });
      }
    }
    return bad();
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[class chapters]", String(body.action).slice(0, 20), msg.slice(0, 300));
    return NextResponse.json({ error: /^Couldn't read/.test(msg) ? msg : "Couldn't save the chapter. Try again." }, { status: 500, headers: noStore });
  }
}

