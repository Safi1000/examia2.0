import { type NextRequest, NextResponse } from "next/server";
import { staffWith } from "@/lib/admin-auth";
import { cloudinaryDirectUrl, isOwnCloudinary } from "@/lib/signed-view";

/**
 * The PDF behind a test's page pictures, for the marking screen to read its
 * questions from (once per paper: the list is then kept). Staff who mark only.
 * PDFs have no public address on our Cloudinary, so it comes through here.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const MAX = 25 * 1024 * 1024;
const no = (status: number) => NextResponse.json({ error: "Couldn't open the paper." }, { status, headers: { "Cache-Control": "private, no-store" } });

export async function GET(req: NextRequest) {
  if (!(await staffWith(req, "marking", "tests"))) return no(403);
  const page = req.nextUrl.searchParams.get("u") ?? "";
  // Only the page picture of a PDF: ".../upload/pg_3/v123/folder/id.jpg" becomes ".../upload/v123/folder/id.pdf".
  const m = page.split(/[?#]/)[0].match(/^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(?:[^/]+\/)*?pg_\d+\/(.+)\.\w+$/);
  if (!m || !isOwnCloudinary(page)) return no(400);
  const link = cloudinaryDirectUrl(`${m[1]}${m[2]}.pdf`, 120);
  if (!link) return no(503);
  try {
    const file = await fetch(link, { signal: AbortSignal.timeout(25_000), cache: "no-store" });
    if (!file.ok || Number(file.headers.get("content-length") ?? 0) > MAX) return no(502);
    return new NextResponse(file.body, { headers: { "Content-Type": "application/pdf", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch {
    return no(502);
  }
}
