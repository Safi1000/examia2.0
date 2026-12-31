import type { Metadata } from "next";
import { headers } from "next/headers";
import { COMPANY_NAME } from "@/lib/config";
import { displayName, firstName } from "@/lib/display-name";
import { findReport } from "@/lib/report-link";
import { OpenReportLink, ReportPicture, ReportPreview } from "./ReportPreview";

/**
 * The parent's view of a monthly report.
 *
 * No login: the link itself is the credential, it is unguessable, and it never
 * runs out. findReport returns that one report and nothing else, so anonymous
 * visitors never get a readable view of the reports table.
 */
export const dynamic = "force-dynamic";

// Fixed locale and time zone: the server's own would decide otherwise.
function monthLabel(month: string): string {
  const [y, m] = month.split("-");
  return new Date(Date.UTC(Number(y), Number(m) - 1, 1)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}

/** "Amelia's", or "Your child's" when the username gives no usable name. Never the raw username. */
function whose(username: string): string {
  const name = displayName(username) ? firstName(username) : "";
  return name ? `${name}\u2019s` : "Your child\u2019s";
}

/**
 * Android browsers and in-app browsers (WhatsApp, Instagram, Facebook) mostly
 * show an inline PDF as an empty box, and most parents open the link there.
 * There the preview and the Open button are left out and Download does the job.
 */
const INLINE_PDF_UNRELIABLE = /Android|; wv\)|WhatsApp|FBAN|FBAV|FB_IAB|Instagram|Line\/|Snapchat|TikTok|musical_ly/i;

const NO_INDEX: Metadata["robots"] = { index: false, follow: false, nocache: true };

export async function generateMetadata({
  params,
}: {
  params: Promise<{ token: string }>;
}): Promise<Metadata> {
  const { token } = await params;
  const report = await findReport(token);
  // A private page either way: never in search results, even when the link no longer works.
  if (typeof report === "string") return { title: `Report: ${COMPANY_NAME}`, robots: NO_INDEX };

  // WhatsApp reads these to build the preview card on the link.
  const title = `${whose(report.student_name)} report for ${monthLabel(report.month)}`;
  const description = `Monthly progress report from ${COMPANY_NAME}. Open to read or download.`;
  return {
    title,
    description,
    openGraph: { title, description, siteName: COMPANY_NAME, type: "article" },
    twitter: { card: "summary_large_image", title, description },
    robots: NO_INDEX,
  };
}

/** The quiet page for every state without a report: brand, one heading, one line. */
function NoReport({ title, line }: { title: string; line: string }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-5 text-center">
      <p className="text-sm font-semibold text-brand">{COMPANY_NAME}</p>
      <h1 className="mt-3 text-balance font-display text-title font-bold tracking-[-0.025em] text-ink">{title}</h1>
      <p className="mt-3 text-pretty text-base leading-relaxed text-ink-2">{line}</p>
    </main>
  );
}

export default async function ReportPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const report = await findReport(token);

  if (report === "error") return <NoReport title={"The report didn’t load"} line="Please try again in a few minutes." />;
  if (report === "gone")
    return (
      <NoReport
        title={"This link isn’t working"}
        line="It may have been cut short when it was copied. Please ask Hamza to send it again."
      />
    );

  const downloadHref = `/reports/${token}/file`;
  // Decided here first, so an Android phone never paints the empty preview box at all.
  const preview = !INLINE_PDF_UNRELIABLE.test((await headers()).get("user-agent") ?? "");
  const inlineHref = `${downloadHref}?inline=1`;

  return (
    <main className="mx-auto min-h-dvh max-w-2xl px-5 py-10 md:py-16">
      <header className="border-b border-hairline pb-6">
        <p className="text-sm font-semibold text-brand">{COMPANY_NAME}</p>
        <h1 className="mt-2 text-balance break-words font-display text-title font-bold tracking-[-0.025em] text-ink sm:text-title-lg">
          {whose(report.student_name)} monthly report
        </h1>
        <p className="mt-2 text-lg tabular-nums text-ink-2">{monthLabel(report.month)}</p>
      </header>

      {report.teacher_note && (
        <section className="surface mt-8 rounded-card p-5 sm:p-6">
          <h2 className="label-quiet text-ink-3">A note from Hamza</h2>
          <p className="mt-2 max-w-[68ch] whitespace-pre-wrap break-words text-base leading-relaxed text-ink">{report.teacher_note}</p>
        </section>
      )}

      <section className="mt-8">
        {/* Download first, Open the report centred below it (Hamza, 2026-12-01). */}
        <div className="flex flex-col items-center gap-3">
          <a
            href={downloadHref}
            className="inline-flex h-12 w-full select-none items-center justify-center rounded-full bg-brand px-7 text-base sm:w-72 font-semibold text-on-brand transition-[filter,transform] duration-150 ease-[var(--ease-out)] hover:brightness-110 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            Download the report
          </a>
          {preview && <OpenReportLink href={inlineHref} />}
        </div>
      </section>

      <ReportPreview src={`${inlineHref}#toolbar=0`} initialShow={preview} />
      <ReportPicture src={inlineHref} alt={`${whose(report.student_name)} monthly report for ${monthLabel(report.month)}`} />
    </main>
  );
}
