import { ImageResponse } from "next/og";
import { join } from "node:path";
import { readFile } from "node:fs/promises";
import { COMPANY_NAME } from "@/lib/config";
import { displayName, firstName } from "@/lib/display-name";
import { findReport } from "@/lib/report-link";

/**
 * The card WhatsApp shows when the report link is pasted into a chat.
 *
 * Rendered on the server so it needs no image asset. It names the student by
 * first name only and the month, so a parent sees what the link is before they
 * tap it. A link that never existed gets the plain card.
 */
export const runtime = "nodejs";
export const alt = "Monthly progress report";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// The gold handwritten logo (480 x 223), read once (Next's own pattern for local assets).
const logo = readFile(join(process.cwd(), "logo/logo-web.png")).then((b) => `data:image/png;base64,${b.toString("base64")}`);

export default async function Image({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;

  let studentName = "";
  let month = "";
  const report = await findReport(token);
  if (typeof report !== "string") {
    // First name only, never the raw username.
    studentName = displayName(report.student_name) ? firstName(report.student_name) : "";
    const [y, m] = report.month.split("-");
    month = new Date(Date.UTC(Number(y), Number(m) - 1, 1)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  }

  const logoSrc = await logo;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "80px",
          background: "#1a1f20",
          color: "#e9ecef",
          fontFamily: "sans-serif",
        }}
      >
        <img src={logoSrc} alt={COMPANY_NAME} width={430} height={200} style={{ marginLeft: -16 }} />
        <div style={{ fontSize: 68, fontWeight: 700, marginTop: 8 }}>
          {studentName ? `${studentName}\u2019s report` : "Monthly report"}
        </div>
        <div style={{ fontSize: 36, marginTop: 12, color: "#8a949a" }}>
          {month ? `Monthly progress report: ${month}` : "Monthly progress report"}
        </div>
        <div style={{ marginTop: 48, height: 6, width: 180, background: "#FBC159" }} />
      </div>
    ),
    size,
  );
}
