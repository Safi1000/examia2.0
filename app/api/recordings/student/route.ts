import { type NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { serviceClient } from "@/lib/push-server";
import { isInPerson, readAccess } from "@/lib/recordings-server";
import { noAccess, splitKey, studentView, viewOf } from "@/lib/recording-access";
import { readChapters } from "@/lib/class-chapters-server";
import { chaptersOpenTo, noChapters, studentChaptersView } from "@/lib/class-chapters";
import { levelOf, subjectOf } from "@/lib/timetable";
import { missedFor } from "@/lib/missed-class-server";
import { cleanLevels, type LevelSubjects } from "@/lib/levels";

/**
 * GET (a signed-in, current student): whether a catch-up window is open and
 * until when, which single recordings Hamza opened or closed by hand, and the
 * classes they missed (open to them for a week, sent as overrides so the phone
 * app follows it too), for that student's own levels only. Never any links: the list itself comes from
 * class_links, which a student can read only for their own levels.
 *
 * Refused (403) for anyone who isn't a current student: no student record
 * (removed), or a switched-off cohort (a past student).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "private, no-store" };
const ready = () => !!(process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

export async function GET(req: NextRequest) {
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!token) return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: noStore });
  // A server that isn't set up can't check who is asking: it answers "not allowed".
  if (!ready()) return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: noStore });
  let userId: string | null = null;
  let levelSubjects: LevelSubjects = {};
  try {
    const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data } = await anon.auth.getUser();
    userId = data.user?.id ?? null;
    levelSubjects = cleanLevels((data.user?.app_metadata as { levels?: unknown } | undefined)?.levels);
  } catch {}
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: noStore });

  const sb = serviceClient();
  const { data: st } = await sb.from("students").select("id,cohort_id,created_at").eq("user_id", userId).maybeSingle();
  if (!st?.id) return NextResponse.json({ error: "forbidden" }, { status: 403, headers: noStore });
  if (st.cohort_id) {
    const { data: cohort } = await sb.from("cohorts").select("active").eq("id", st.cohort_id).maybeSingle();
    if (cohort && cohort.active === false) return NextResponse.json({ error: "forbidden" }, { status: 403, headers: noStore });
  }
  // Their levels: their own, or their cohort's when none are set (the same rule as the database's student_in_level).
  const { data: own } = await sb.from("student_classes").select("class_id").eq("student_id", st.id);
  let levels = (own ?? []).map((r) => r.class_id as string);
  if (!levels.length && st.cohort_id) {
    const { data: cc } = await sb.from("cohort_classes").select("class_id").eq("cohort_id", st.cohort_id);
    levels = (cc ?? []).map((r) => r.class_id as string);
  }
  const mine = new Set(levels);

  try {
    const now = Date.now();
    const a = await readAccess(sb);
    const v = viewOf(a, now);
    const keep = (k: string) => mine.has(splitKey(k).classId);
    const inPerson = await isInPerson(sb, st.id as string);
    const me = studentView(a, st.id as string, now, inPerson);
    // In-person students never tap Join, so nothing of theirs can be called missed. A failed read: the normal 48 hours.
    const missed =
      inPerson || me.off
        ? {}
        : await missedFor(sb, { id: st.id as string, cohortId: (st.cohort_id as string | null) ?? null, createdAt: st.created_at as string, levels: levelSubjects, classIds: mine }, a, now).catch((e) => {
            console.error("[recordings] missed", e);
            return {} as Record<string, number>;
          });
    const overrides = Object.fromEntries(Object.entries(v.overrides).filter(([k]) => keep(k)));
    for (const [k, until] of Object.entries(missed)) overrides[k] = Math.max(until, overrides[k] ?? 0);
    // Each recording's chapter, for their levels (names included: the app has no chapter list of its own).
    // Only the subjects Hamza has sorted, and only once the switch on Sort by chapter is on.
    let chapters = noChapters;
    try {
      const file = await readChapters(sb);
      const any = Object.keys(file.ok ?? {}).some((book) => chaptersOpenTo(file, book));
      const [cls, subj] = any ? await Promise.all([sb.from("classes").select("id,name"), sb.from("subjects").select("id,name")]) : [{ data: [] }, { data: [] }];
      const classes = ((cls.data ?? []) as Array<{ id: string; name: string }>).filter((c) => mine.has(c.id));
      const subjects = (subj.data ?? []) as Array<{ id: string; name: string }>;
      chapters = studentChaptersView(
        file,
        classes.flatMap((c) => subjects.map((s) => ({ classId: c.id, subjectId: s.id, level: levelOf(c), subject: subjectOf(s) }))),
      );
    } catch {}
    return NextResponse.json(
      {
        catchUpUntil: v.catchUpUntil,
        upTo: v.upTo,
        from: v.from ?? null,
        overrides,
        missed: Object.keys(missed),
        hidden: v.hidden.filter(keep),
        own: me.own ? { ...me.own, hidden: me.own.hidden.filter(keep) } : null,
        off: me.off,
        live: me.live,
        chapters,
      },
      { headers: noStore },
    );
  } catch {
    return NextResponse.json(noAccess, { headers: noStore });
  }
}
