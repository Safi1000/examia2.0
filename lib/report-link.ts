import { createClient } from "@supabase/supabase-js";

/**
 * Finds the report behind a parent's link. Server only.
 *
 * A link never runs out (Hamza, 2026-12-31: parents opened theirs after the old
 * 7 days and found it dead). The public lookup (`report_by_token`) still leaves
 * out rows past `expires_at`, so links sent under the old rule are found by a
 * second lookup with the server's key. The token is the proof of access either way.
 */
export interface ReportRow {
  student_name: string;
  month: string;
  pdf_url: string;
  teacher_note: string | null;
}

const TOKEN_SHAPE = /^[A-Za-z0-9]{8,64}$/;

/** The report, or why there is none: "gone" (no such link) or "error" (the lookup failed, so trying again may work). */
export async function findReport(address: string): Promise<ReportRow | "gone" | "error"> {
  // The name and month come first and are only for reading; links sent before 2026-12-31 are the code alone.
  const token = address.slice(address.lastIndexOf("-") + 1);
  if (!TOKEN_SHAPE.test(token)) return "gone";
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon) return "error";

  let failed = false;
  try {
    const { data, error } = await createClient(url, anon).rpc("report_by_token", { p_token: token });
    const row = data?.[0] as ReportRow | undefined;
    if (row) return row;
    failed = !!error;
  } catch {
    failed = true;
  }

  if (!service) return failed ? "error" : "gone";
  try {
    const { data, error } = await createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } })
      .from("reports")
      .select("month, pdf_url, teacher_note, students(username)")
      .eq("token", token)
      .maybeSingle();
    if (error) return "error";
    if (!data) return "gone";
    const row = data as unknown as Omit<ReportRow, "student_name"> & { students: { username: string } | null };
    return { student_name: row.students?.username ?? "", month: row.month, pdf_url: row.pdf_url, teacher_note: row.teacher_note };
  } catch {
    return "error";
  }
}
