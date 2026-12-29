import { resultData } from "@/lib/my-result-data";
import { THRESHOLD_PAGES } from "@/lib/threshold-pages";

/** One syllabus's rows for "How close were you?" on /results-day. Built once at deploy. */
export const dynamic = "force-static";
export const dynamicParams = false;
export const generateStaticParams = () => THRESHOLD_PAGES.map((p) => ({ code: p.code }));

export async function GET(_: Request, { params }: { params: Promise<{ code: string }> }) {
  const data = resultData((await params).code);
  if (!data) return new Response(null, { status: 404 });
  return Response.json(data, { headers: { "Cache-Control": "public, max-age=600, s-maxage=86400", "X-Robots-Tag": "noindex" } });
}
