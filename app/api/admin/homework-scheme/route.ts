import { type NextRequest, NextResponse } from "next/server";
import { staffWith } from "@/lib/admin-auth";
import { serviceClient } from "@/lib/push-server";
import { copyPdf, ensureBucket, pdfNames, readPdf, storageReady, writePdf } from "@/lib/teacher-files";
import { isId } from "@/lib/mark-data";

/**
 * The mark scheme of a homework, for Hamza and staff with Homework or Marking.
 * Never for students: it is a PDF in the private "teacher" bucket
 * (scheme/<homework id>.pdf), and the homework they load says nothing about it.
 *
 * GET            { ids }: the homework that has one.
 * GET ?id=       the PDF, or 404 { missing: true }.
 * PUT ?id=       saves the PDF sent as the body (replaces an older one).
 * PUT ?id=&from= copies another homework's.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** The server takes at most 4.5 MB in one request. */
const MAX = 4 * 1024 * 1024;
const headers = { "Cache-Control": "private, no-store" };
const say = (body: unknown, status = 200) => NextResponse.json(body, { status, headers });

export async function GET(req: NextRequest) {
  if (!(await staffWith(req, "homework", "marking"))) return say({ error: "Not allowed" }, 403);
  if (!storageReady()) return say({ error: "Mark schemes aren't set up on the server yet." }, 503);
  const id = req.nextUrl.searchParams.get("id");
  if (id !== null && !isId(id)) return say({ error: "bad request" }, 400);
  try {
    const sb = serviceClient();
    await ensureBucket(sb);
    if (id === null) return say({ ids: await pdfNames(sb, "scheme") });
    const file = await readPdf(sb, `scheme/${id}.pdf`);
    if (!file) return say({ missing: true }, 404);
    return new NextResponse(file, { headers: { ...headers, "Content-Type": "application/pdf", "X-Content-Type-Options": "nosniff" } });
  } catch (err) {
    console.error("[homework-scheme] read", err instanceof Error ? err.message : err);
    return say({ error: "Couldn't open the mark scheme. Try again." }, 500);
  }
}

export async function PUT(req: NextRequest) {
  if (!(await staffWith(req, "homework"))) return say({ error: "Not allowed" }, 403);
  if (!storageReady()) return say({ error: "Mark schemes aren't set up on the server yet." }, 503);
  const id = req.nextUrl.searchParams.get("id"), from = req.nextUrl.searchParams.get("from");
  if (!isId(id) || (from !== null && !isId(from))) return say({ error: "bad request" }, 400);
  try {
    const sb = serviceClient();
    await ensureBucket(sb);
    if (from !== null) {
      const ok = await copyPdf(sb, `scheme/${from}.pdf`, `scheme/${id}.pdf`);
      return ok ? say({ ok: true }) : say({ missing: true }, 404);
    }
    if (Number(req.headers.get("content-length") ?? 0) > MAX) return say({ error: "That PDF is over 4 MB. Save a smaller copy and try again." }, 413);
    const file = await req.arrayBuffer();
    if (file.byteLength > MAX) return say({ error: "That PDF is over 4 MB. Save a smaller copy and try again." }, 413);
    if (new TextDecoder().decode(file.slice(0, 5)) !== "%PDF-") return say({ error: "The mark scheme has to be a PDF." }, 400);
    await writePdf(sb, `scheme/${id}.pdf`, file);
    return say({ ok: true });
  } catch (err) {
    console.error("[homework-scheme] save", err instanceof Error ? err.message : err);
    return say({ error: "The mark scheme didn't save. Try again." }, 500);
  }
}
