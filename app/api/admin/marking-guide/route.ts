import { type NextRequest, NextResponse } from "next/server";
import { staffWith } from "@/lib/admin-auth";
import { serviceClient } from "@/lib/push-server";
import { accessToken, GoogleBusy } from "@/lib/google";

/**
 * The marking guide for a test, read from Google Drive and passed straight
 * through, for Hamza and staff who mark. Never for students.
 *
 * The guide lives in the connected Google account's Drive, named exactly
 * "<test title> Marking guide.pdf" (for example "A2 Accounting Class Test #4
 * Marking guide.pdf"). Nothing is shared by link: only this route can read it.
 *
 *   GET ?test=<test id>   the PDF, or 404 { missing: true } when Drive has none.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const noStore = { "Cache-Control": "private, no-store" };

export async function GET(req: NextRequest) {
  if (!(await staffWith(req, "marking", "tests"))) return NextResponse.json({ error: "Not allowed" }, { status: 403, headers: noStore });
  const testId = req.nextUrl.searchParams.get("test")?.trim();
  if (!testId) return NextResponse.json({ error: "No test" }, { status: 400, headers: noStore });

  const sb = serviceClient();
  const { data: test } = await sb.from("tests").select("title").eq("id", testId).maybeSingle();
  const title = typeof test?.title === "string" ? test.title.trim() : "";
  if (!title) return NextResponse.json({ missing: true }, { status: 404, headers: noStore });

  let token: string | null;
  try {
    token = await accessToken(sb);
  } catch (e) {
    if (e instanceof GoogleBusy) return NextResponse.json({ error: "Google is busy. Try again in a minute." }, { status: 503, headers: noStore });
    throw e;
  }
  if (!token) return NextResponse.json({ error: "Google is not connected (Classes, Connect Google)." }, { status: 503, headers: noStore });

  const name = `${title} Marking guide.pdf`.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  const q = `name = '${name}' and trashed = false and mimeType = 'application/pdf'`;
  const list = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,modifiedTime)&orderBy=modifiedTime desc&pageSize=1&supportsAllDrives=true&includeItemsFromAllDrives=true`,
    { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" },
  );
  if (!list.ok) return NextResponse.json({ error: "Drive did not answer. Try again in a minute." }, { status: 502, headers: noStore });
  const id = ((await list.json()) as { files?: Array<{ id: string }> }).files?.[0]?.id;
  if (!id) return NextResponse.json({ missing: true }, { status: 404, headers: noStore });

  const file = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?alt=media&supportsAllDrives=true`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!file.ok || !file.body) return NextResponse.json({ error: "Drive did not send the file. Try again in a minute." }, { status: 502, headers: noStore });

  return new Response(file.body, {
    headers: {
      ...noStore,
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${title.replace(/[^\w #.-]/g, "")} Marking guide.pdf"`,
    },
  });
}
