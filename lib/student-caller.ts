import type { NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { serviceClient } from "@/lib/push-server";
import { cleanLevels, type LevelSubjects } from "@/lib/levels";

/** The signed-in, current student behind a request, with their own levels. */
export interface StudentCaller {
  id: string;
  cohortId: string | null;
  createdAt: string;
  /** Level (class) ids they may see. */
  classIds: Set<string>;
  levels: LevelSubjects;
}

export const callerReady = () => !!(process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

/**
 * Who is asking. 401: not signed in (or a server that isn't set up, which can't
 * check). 403: no longer a current student (no record, or a switched-off cohort).
 */
export async function studentCaller(req: NextRequest): Promise<StudentCaller | 401 | 403> {
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!token || !callerReady()) return 401;
  let userId: string | null = null;
  let levels: LevelSubjects = {};
  try {
    const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data } = await anon.auth.getUser();
    userId = data.user?.id ?? null;
    levels = cleanLevels((data.user?.app_metadata as { levels?: unknown } | undefined)?.levels);
  } catch {}
  if (!userId) return 401;

  const sb = serviceClient();
  const { data: st } = await sb.from("students").select("id,cohort_id,created_at").eq("user_id", userId).maybeSingle();
  if (!st?.id) return 403;
  if (st.cohort_id) {
    const { data: cohort } = await sb.from("cohorts").select("active").eq("id", st.cohort_id).maybeSingle();
    if (cohort && cohort.active === false) return 403;
  }
  // Their levels: their own, or their cohort's when none are set (the same rule as the database's student_in_level).
  const { data: own } = await sb.from("student_classes").select("class_id").eq("student_id", st.id);
  let ids = (own ?? []).map((r) => r.class_id as string);
  if (!ids.length && st.cohort_id) {
    const { data: cc } = await sb.from("cohort_classes").select("class_id").eq("cohort_id", st.cohort_id);
    ids = (cc ?? []).map((r) => r.class_id as string);
  }
  return { id: st.id as string, cohortId: (st.cohort_id as string | null) ?? null, createdAt: st.created_at as string, classIds: new Set(ids), levels };
}
