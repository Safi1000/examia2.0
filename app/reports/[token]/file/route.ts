import { type NextRequest, NextResponse } from "next/server";
import { firstName } from "@/lib/display-name";
import { findReport } from "@/lib/report-link";
import { signDownloadUrl } from "@/lib/signed-view";

/**
 * The PDF behind a parent's report link. The address never changes, so the
 * buttons still work on a page left open for days; each press gets its own
 * short signed link, and the stored file's address is never shown.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const report = await findReport(token);
  // The report page says in plain words what is wrong.
  if (typeof report === "string") return new NextResponse(null, { status: 307, headers: { Location: `/reports/${encodeURIComponent(token)}`, "Cache-Control": "private, no-store" } });
  const name = `report-${firstName(report.student_name).toLowerCase() || "student"}-${report.month.slice(0, 7)}.pdf`;
  const inline = req.nextUrl.searchParams.get("inline") === "1" ? "&inline=1" : "";
  return new NextResponse(null, { status: 307, headers: { Location: `${signDownloadUrl(report.pdf_url, name)}${inline}`, "Cache-Control": "private, no-store" } });
}
