import { type NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { allRows, pushReady, serviceClient } from "@/lib/push-server";
import { currentStats, levelFor } from "@/lib/focus";
import { displayName, isTestAccount } from "@/lib/display-name";
import { AVATARS, type Profile } from "@/lib/profile";

/**
 * This week's top 3 study hours in the signed-in student's cohort: first
 * names and hours only (never marks). Cached for 5 minutes per cohort.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_WEEK_MIN = 70 * 60; // anything above this isn't real study time
type Row = { id: string; name: string; avatar?: string; minutes: number; level: number };
const cache = new Map<string, { at: number; rows: Row[] }>();
// One scan per cohort at a time: students opening Home together share it.
const inflight = new Map<string, Promise<{ at: number; rows: Row[] }>>();

export async function GET(req: NextRequest) {
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!token || !pushReady()) return NextResponse.json({ top: [], me: null });
  const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: who } = await anon.auth.getUser();
  if (!who.user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const sb = serviceClient();
  const { data: me } = await sb.from("students").select("id,cohort_id").eq("user_id", who.user.id).maybeSingle();
  if (!me?.cohort_id) return NextResponse.json({ top: [], me: null });
  // A switched-off class: no names or hours for a student who has left it.
  const { data: cohort } = await sb.from("cohorts").select("active").eq("id", me.cohort_id).maybeSingle();
  if (cohort && cohort.active === false) return NextResponse.json({ top: [], me: null });

  let entry = cache.get(me.cohort_id);
  if (!entry || Date.now() - entry.at > 10 * 60_000) {
    const cohortId = me.cohort_id as string;
    let job = inflight.get(cohortId);
    if (!job) {
      job = buildRows(sb, cohortId).finally(() => inflight.delete(cohortId));
      inflight.set(cohortId, job);
    }
    entry = await job;
    cache.set(cohortId, entry);
  }
  // Equal minutes share a place: 1 + everyone with more. The list itself breaks ties by name.
  const placeOf = (minutes: number) => 1 + entry.rows.filter((r) => r.minutes > minutes).length;
  const mine = entry.rows.find((r) => r.id === me.id);
  return NextResponse.json(
    {
      top: entry.rows.slice(0, 3).map(({ name, avatar, minutes, level }) => ({ name, avatar, minutes, level, rank: placeOf(minutes) })),
      // inTop: shown in the list above (a tie can share 3rd place yet sort 4th by name).
      me: mine ? { rank: placeOf(mine.minutes), minutes: mine.minutes, inTop: entry.rows.indexOf(mine) < 3 } : null,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

/** Everyone in the cohort with study time this week, most first. */
async function buildRows(sb: ReturnType<typeof serviceClient>, cohortId: string): Promise<{ at: number; rows: Row[] }> {
  const { data: mates } = await allRows((a, b) => sb.from("students").select("id,user_id,username").eq("cohort_id", cohortId).order("id").range(a, b));
  // Hamza's own test account never shows up in a real student's top 3.
  const byUser = new Map(
    (mates ?? []).filter((m) => m.user_id && !isTestAccount({ username: m.username as string })).map((m) => [m.user_id as string, m]),
  );
  const rows: Array<{ id: string; name: string; avatar?: string; minutes: number; level: number }> = [];
  for (let page = 1; page <= 10; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) break;
    for (const u of data.users) {
      const m = byUser.get(u.id);
      const p = (u.user_metadata as { profile?: Profile } | undefined)?.profile;
      if (!m || !p?.focus) continue;
      // Students can edit their own saved stats, so only believe what adds up:
      // this week's days (at most 16 h a day), never more than the week total.
      const st = currentStats(p.focus, Date.now());
      const fromDays = Object.entries(st.days ?? {})
        .filter(([d]) => d >= (st.weekOf ?? ""))
        .reduce((n, [, m]) => n + Math.min(960, Math.max(0, Number(m) || 0)), 0);
      const minutes = Math.round(Math.min(MAX_WEEK_MIN, Math.max(0, Number(st.weekMinutes) || 0), fromDays));
      const level = levelFor(Math.min(6000 * 60, Math.max(0, Number(st.totalMinutes) || 0))).index;
      // The avatar comes from the student's own editable profile: pass on only a real one.
      const avatar = AVATARS.some((a) => a.id === p.avatar) ? p.avatar : undefined;
      if (minutes > 0) rows.push({ id: m.id as string, name: displayName(m.username as string).split(" ")[0], avatar, minutes, level });
    }
    if (data.users.length < 1000) break;
  }
  rows.sort((a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name));
  return { at: Date.now(), rows };
}
