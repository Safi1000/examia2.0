import { type NextRequest, NextResponse } from "next/server";
import { serviceClient } from "@/lib/push-server";
import { isInPerson, readAccess } from "@/lib/recordings-server";
import { noAccess, splitKey, studentView, viewOf } from "@/lib/recording-access";
import { readChapters } from "@/lib/class-chapters-server";
import { chaptersOpenTo, noChapters, studentChaptersView } from "@/lib/class-chapters";
import { levelOf, subjectOf } from "@/lib/timetable";
import { missedFor } from "@/lib/missed-class-server";
import { studentCaller } from "@/lib/student-caller";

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

export async function GET(req: NextRequest) {
  const st = await studentCaller(req);
  if (typeof st === "number") return NextResponse.json({ error: st === 401 ? "unauthorized" : "forbidden" }, { status: st, headers: noStore });
  const mine = st.classIds;
  const sb = serviceClient();

  try {
    const now = Date.now();
    const a = await readAccess(sb);
    const v = viewOf(a, now);
    const keep = (k: string) => mine.has(splitKey(k).classId);
    const inPerson = await isInPerson(sb, st.id);
    const me = studentView(a, st.id, now, inPerson);
    // In-person students never tap Join, so nothing of theirs can be called missed. A failed read: the normal 48 hours.
    const missed =
      inPerson || me.off
        ? {}
        : await missedFor(sb, { id: st.id, cohortId: st.cohortId, createdAt: st.createdAt, levels: st.levels, classIds: mine }, a, now).catch((e) => {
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
