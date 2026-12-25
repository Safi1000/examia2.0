import type { SupabaseClient } from "@supabase/supabase-js";
import {
  LEVEL_LABEL,
  LINKS_AT_HOUR,
  RECORDING_HOURS,
  addDays,
  levelOf,
  pkDate,
  setSchedule,
  slotsOn as allSlotsOn,
  subjectOf,
  type DayChange,
  type DaySlot,
  type Schedule,
} from "@/lib/timetable";
import { loadSchedule } from "@/lib/schedule-server";
import { classRoll, loadAutomation, saveAutomation } from "@/lib/automation";
import { missedCloses } from "@/lib/missed-class";
import { anyoneMissed } from "@/lib/missed-class-server";
import { heldOpen, holdForMissed, mutateAccess, readAccess, sweepAccess } from "@/lib/recordings-server";
import { RECORDINGS_ROOT, accessToken, autoRecord, classEventId, bestRecordingId, closeLinkSharing, createClassEvent, type MeetExtras, deleteEvent, fileIdOf, findRecording, getEvent, moveEvent, openLinkSharing, recordingIdsOf } from "@/lib/google";

/** For this long after a class ends, a longer second video replaces the one first saved. */
const SWAP_HOURS = 12;
/** A class's recording must be saved within this long after it ends, so the next day's class (same title) is never taken for it. */
const RECORDING_SEARCH_HOURS = 12;

// Cancelled classes get no link and no recording.
const slotsOn: typeof allSlotsOn = (db, date) => allSlotsOn(db, date).filter((s) => !s.cancelled);

/**
 * Runs with the 15-minute reminder check (and from "Make today's links now"):
 *
 *  1. From 1 pm (or 2 hours before the day's first class, if earlier), every
 *     class without a link gets its own Meet link (a Calendar event on
 *     Hamza's account, with a phone alert 10 minutes before). A link Hamza
 *     pasted by hand is never replaced.
 *  2. From 15 minutes after a class ends (checked every 15 minutes for up to
 *     3 days, since Meet can take 30 to 40 minutes to save it), the recording
 *     is moved to "Hamza Teaches recordings / level / subject" in Drive,
 *     shared "anyone with the link" and added for students.
 *  3. 48 hours after the class ends, link sharing is switched off again, so
 *     students can't save it for later, unless someone missed the class: they
 *     get a week, so it stays open until then (lib/missed-class.ts; the
 *     portal shows it to them only). Anyone Hamza shared the folder with
 *     by email (late joiners) still has access.
 *  4. Every class link today is set to record by itself (Meet's own "record
 *     automatically"), so recording starts when Hamza joins. If Google won't
 *     allow it (needs Reconnect once), Today says so and Record is pressed by hand.
 */

export const eventTitle = (s: DaySlot) => `${LEVEL_LABEL[s.level]} ${s.subject} · Hamza Teaches`;

interface LinkRow {
  on_date: string;
  class_id: string;
  subject_id: string;
  meet_url: string | null;
  recording_url: string | null;
  event_id: string | null;
}

async function catalogue(sb: SupabaseClient) {
  const [{ data: classes }, { data: subjects }] = await Promise.all([
    sb.from("classes").select("id,name,created_at"),
    sb.from("subjects").select("id,name,created_at"),
  ]);
  return {
    classes: (classes ?? []).map((c) => ({ id: c.id as string, name: c.name as string, createdAt: c.created_at as string })),
    subjects: (subjects ?? []).map((s) => ({ id: s.id as string, name: s.name as string, createdAt: s.created_at as string })),
  };
}

export async function runClassAutomation(sb: SupabaseClient, now = Date.now(), force = false) {
  const token = await accessToken(sb);
  if (!token) return { connected: false, links: 0, recordings: 0 };
  setSchedule(await loadSchedule(sb));
  const db = await catalogue(sb);

  const today = pkDate(now);
  const from = addDays(today, -3);
  const { data: rows } = await sb.from("class_links").select("*").gte("on_date", from).lte("on_date", today);
  const key = (d: string, c: string, s: string) => `${d}|${c}|${s}`;
  const byKey = new Map(((rows ?? []) as LinkRow[]).map((r) => [key(r.on_date, r.class_id, r.subject_id), r]));
  const save = (s: { date: string; classId: string; subjectId: string }, patch: Partial<LinkRow> & { auto?: boolean }) =>
    sb.from("class_links").upsert(
      { on_date: s.date, class_id: s.classId, subject_id: s.subjectId, ...patch, updated_at: new Date().toISOString() },
      { onConflict: "on_date,class_id,subject_id" },
    );

  let links = 0;
  let recordings = 0;

  // 1. Today's links: from 1 pm, or 2 hours before the first class if that's earlier.
  const todays = slotsOn(db, today);
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Karachi", hour: "numeric", hour12: false }).format(now));
  const firstStart = todays.length ? Math.min(...todays.map((s) => s.startMs)) : Infinity;
  if (force || hour >= LINKS_AT_HOUR || now >= firstStart - 2 * 3_600_000) {
    for (const s of todays) {
      if (s.endMs <= now) continue;
      // Taught together in another class's room: that class's link is copied below.
      if (s.joint?.follows) continue;
      const row = byKey.get(key(s.date, s.classId, s.subjectId));
      if (row?.meet_url) continue;
      try {
        if (row?.event_id) {
          // Made earlier, but Google hadn't finished the Meet link yet.
          const ev = await getEvent(token, row.event_id);
          if (ev.hangoutLink) {
            await save(s, { meet_url: ev.hangoutLink });
            links++;
          }
          continue;
        }
        const ev = await createClassEvent(token, eventTitle(s), new Date(s.startMs).toISOString(), new Date(s.endMs).toISOString(), classEventId(s.date, s.classId, s.subjectId));
        await save(s, { event_id: ev.eventId, meet_url: ev.meetUrl, auto: true });
        if (ev.meetUrl) links++;
      } catch (e) {
        console.error("[classes] link", eventTitle(s), e);
      }
    }
  }

  await shareJointRooms(sb, db, [today]).catch((e) => console.error("[classes] joint", e));

  // 4. Today's rooms record by themselves. Checked every run until the class ends
  // (a link pasted by hand later gets it too); a room already set costs one quick look.
  let recordIssue: string | null = null;
  let tried = false;
  const { data: fresh } = await sb.from("class_links").select("class_id,subject_id,meet_url").eq("on_date", today);
  for (const s of todays) {
    if (s.endMs <= now) continue;
    const url = (fresh ?? []).find((r) => r.class_id === s.classId && r.subject_id === s.subjectId)?.meet_url as string | undefined;
    if (!url?.includes("meet.google.com")) continue;
    tried = true;
    try {
      await autoRecord(token, url);
    } catch (e) {
      const why = String(e);
      console.error("[classes] auto record", eventTitle(s), e);
      // A permission or API problem is the same for every class: said once, no need to try the rest.
      if (/SERVICE_DISABLED|has not been used|is disabled|403|PERMISSION|insufficient|scope/i.test(why)) {
        recordIssue = why.slice(0, 300);
        break;
      }
      // Anything else (an odd link pasted from someone else's Meet) is this class's own: named, and the rest still tried.
      recordIssue ??= `${LEVEL_LABEL[s.level]} ${s.subject} | ${why}`.slice(0, 300);
    }
  }
  const before = await loadAutomation(sb).catch(() => null);
  if (tried && before && (before.recordIssue ?? null) !== recordIssue) await saveAutomation(sb, null, { recordIssue }).catch(() => {});

  // A catch-up window or "Open for 48 hours" (Recordings page) can keep a
  // recording open past its 48 hours; then the sweep below closes it later.
  const access = await readAccess(sb).catch(() => null);

  // 2 and 3. Recordings, driven by the links that exist (not today's
  // timetable), so editing the timetable never strands a recording.
  // Recordings that belong to a Google-made class: a joint class's copy of one is closed (or held open) through that class.
  const ledUrls = new Set(((rows ?? []) as LinkRow[]).filter((r) => r.event_id && r.recording_url).map((r) => r.recording_url));
  /** Where a class's recording is filed in Drive: level, then subject. */
  const folderOf = (row: LinkRow) => {
    const level = db.classes.find((c) => c.id === row.class_id);
    const subject = db.subjects.find((x) => x.id === row.subject_id);
    const lvl = level ? levelOf(level) : null;
    const sub = subject ? subjectOf(subject) : null;
    return lvl && sub ? [RECORDINGS_ROOT, LEVEL_LABEL[lvl].replace(" / ", " and "), sub] : [RECORDINGS_ROOT, "Other"];
  };
  // Who sits each class, read once and only when a recording reaches its 48 hours.
  let roll: Awaited<ReturnType<typeof classRoll>> | null = null;
  for (const row of (rows ?? []) as LinkRow[]) {
    // No Calendar event (a class Google didn't make): only a recording pasted by hand, closed at 48 hours like the rest.
    if (!row.event_id && (!row.recording_url || ledUrls.has(row.recording_url))) continue;
    try {
      const slot = allSlotsOn(db, row.on_date).find((s) => s.classId === row.class_id && s.subjectId === row.subject_id);
      let startMs = slot?.startMs ?? 0;
      let endMs = slot?.endMs ?? 0;
      let title = slot ? eventTitle(slot) : "";
      let ev: Awaited<ReturnType<typeof getEvent>> | null = null;
      if (!slot) {
        if (!row.event_id) continue;
        ev = await getEvent(token, row.event_id);
        startMs = +new Date(ev.start?.dateTime ?? 0);
        endMs = +new Date(ev.end?.dateTime ?? 0);
        title = ev.summary ?? "";
      }
      if (!endMs || now < endMs + 15 * 60_000) continue;
      const closesAt = endMs + RECORDING_HOURS * 3_600_000;
      if (row.recording_url) {
        // Past its 48 hours: close the link (retried for a few hours).
        if (now >= closesAt && now < closesAt + 6 * 3_600_000) {
          const id = fileIdOf(row.recording_url);
          const k = key(row.on_date, row.class_id, row.subject_id);
          if (id && access?.overrides[k] !== 0) {
            if ((access?.shared[k]?.until ?? 0) > now) continue;
            // Every class sharing this file (taught together), since anyone in any of them may have missed it.
            // A failed read throws here: the recording stays open and the next run, 15 minutes on, asks again.
            roll ??= await classRoll(sb, { skipInPerson: true });
            let missed = false;
            for (const r of (rows ?? []) as LinkRow[]) {
              if (missed || !r.recording_url || fileIdOf(r.recording_url) !== id) continue;
              const cls = { date: r.on_date, classId: r.class_id, subjectId: r.subject_id };
              missed = await anyoneMissed(sb, cls, roll(r.class_id, [r.subject_id], startMs));
            }
            if (missed) {
              // Usually open already; one Meet saved late was filed without being opened.
              await openLinkSharing(token, id);
              await holdForMissed(sb, id, missedCloses(endMs));
              continue;
            }
          }
          if (heldOpen(access, k, row.on_date, now)) continue;
          if (id) await closeLinkSharing(token, id);
        }
        // Recording stopped and started again gives the class two videos, and the
        // first one saved is often the glitch. For a while after class, check
        // whether a longer one has arrived and hand students that one instead.
        // Only when the saved link is one of Meet's own videos: a link pasted by
        // hand, or a copy made by "Refresh links", is never swapped.
        if (row.event_id && now < endMs + SWAP_HOURS * 3_600_000 && now < closesAt) {
          ev ??= await getEvent(token, row.event_id);
          const cur = fileIdOf(row.recording_url);
          const ids = recordingIdsOf(ev);
          if (cur && ids.length > 1 && ids.includes(cur)) {
            const best = await bestRecordingId(token, ev);
            if (best && best !== cur) {
              const url = await findRecording(token, ev, title || (ev.summary ?? ""), new Date(startMs - 30 * 60_000).toISOString(), { share: true, folder: folderOf(row), beforeIso: new Date(endMs + RECORDING_SEARCH_HOURS * 3_600_000).toISOString() });
              if (url && fileIdOf(url) !== cur) {
                await save({ date: row.on_date, classId: row.class_id, subjectId: row.subject_id }, { recording_url: url });
                // The glitch stays in Drive for Hamza, but its link stops working for students.
                await closeLinkSharing(token, cur).catch((e) => console.error("[classes] close replaced", e));
                // A window opened from the Recordings page now belongs to the new video.
                const k = key(row.on_date, row.class_id, row.subject_id);
                const newId = fileIdOf(url);
                if (access?.shared[k] && newId) await mutateAccess(sb, (a) => { if (a.shared[k]) a.shared[k] = { f: newId }; }).catch(() => {});
                recordings++;
              }
            }
          }
        }
        continue;
      }
      if (!row.event_id) continue;
      ev ??= await getEvent(token, row.event_id);
      const url = await findRecording(token, ev, title || (ev.summary ?? ""), new Date(startMs - 30 * 60_000).toISOString(), {
        // Found only after its 48 hours: filed for Hamza, never opened to students.
        share: now < closesAt,
        folder: folderOf(row),
        // Meet saves within an hour or so of the end; the same class the next day is about 24 hours on.
        beforeIso: new Date(endMs + RECORDING_SEARCH_HOURS * 3_600_000).toISOString(),
      });
      if (url) {
        await save({ date: row.on_date, classId: row.class_id, subjectId: row.subject_id }, { recording_url: url });
        recordings++;
      }
    } catch (e) {
      console.error("[classes] recording", row.on_date, e);
    }
  }

  // A class taught together gets the recording of the room it sat in.
  await shareJointRooms(sb, db, [0, 1, 2, 3].map((n) => addDays(today, -n))).catch((e) => console.error("[classes] joint", e));

  // 5. Recordings opened from the Recordings page close again when their window ends.
  const access2 = access ? await sweepAccess(sb, token, now).catch((e) => ({ error: String(e).slice(0, 200) })) : null;
  const sweep = access2 && "closed" in access2 ? { closed: access2.closed, stuck: access2.stuck } : access2;

  return { connected: true, links, recordings, sweep };
}

/**
 * Classes taught together on these dates: the class that follows gets the
 * leading class's Meet link and recording, so its students join the same room
 * (and are marked present for their own level) and find the same recording.
 * A copied link left on a class that is no longer taught together is cleared,
 * so that class gets its own room again. The schedule must already be set.
 */
export async function shareJointRooms(sb: SupabaseClient, db: Awaited<ReturnType<typeof catalogue>>, dates: string[]) {
  if (!dates.length) return 0;
  const { data } = await sb.from("class_links").select("on_date,class_id,subject_id,meet_url,recording_url,event_id,auto").in("on_date", dates);
  const rows = (data ?? []) as Array<LinkRow & { auto: boolean | null }>;
  const rowOf = (d: string, c: string, s: string) => rows.find((r) => r.on_date === d && r.class_id === c && r.subject_id === s);
  let changed = 0;
  for (const date of dates) {
    const slots = allSlotsOn(db, date);
    for (const s of slots) {
      const mine = rowOf(date, s.classId, s.subjectId);
      if (!s.joint?.follows || s.cancelled) {
        // No longer in another class's room: forget the copied link (never one Hamza pasted or Google made for it).
        if (mine?.auto && !mine.event_id && mine.meet_url && !mine.recording_url) {
          await sb.from("class_links").update({ meet_url: null, auto: false, updated_at: new Date().toISOString() }).eq("on_date", date).eq("class_id", s.classId).eq("subject_id", s.subjectId);
          changed++;
        }
        continue;
      }
      const lead = slots.find((x) => x.level === s.joint!.level && x.subject === s.joint!.subject);
      const theirs = lead && rowOf(date, lead.classId, lead.subjectId);
      if (!theirs) continue;
      const patch: Record<string, unknown> = {};
      if (theirs.meet_url && mine?.meet_url !== theirs.meet_url) Object.assign(patch, { meet_url: theirs.meet_url, event_id: null, auto: true });
      if (theirs.recording_url && mine?.recording_url !== theirs.recording_url) patch.recording_url = theirs.recording_url;
      if (!Object.keys(patch).length) continue;
      await sb.from("class_links").upsert(
        { on_date: date, class_id: s.classId, subject_id: s.subjectId, ...patch, updated_at: new Date().toISOString() },
        { onConflict: "on_date,class_id,subject_id" },
      );
      changed++;
    }
  }
  return changed;
}

/**
 * Hamza changed one class for one date: keep his Calendar in step, so the
 * 10-minute alert never fires for a cancelled class or at the old time.
 */
export async function syncCalendar(sb: SupabaseClient, schedule: Schedule, c: DayChange) {
  const token = await accessToken(sb);
  setSchedule(schedule);
  const db = await catalogue(sb);
  const classId = db.classes.find((x) => levelOf(x) === c.level)?.id;
  const subjectId = db.subjects.find((x) => subjectOf(x) === c.subject)?.id;
  if (!classId || !subjectId) return;
  const { data: row } = await sb
    .from("class_links")
    .select("event_id,auto")
    .eq("on_date", c.date)
    .eq("class_id", classId)
    .eq("subject_id", subjectId)
    .maybeSingle();
  const slot = allSlotsOn(db, c.date).find((s) => s.classId === classId && s.subjectId === subjectId);
  // Links pasted by hand (no Google) are still shared between classes taught together.
  if (!row?.event_id || !token) {
    await shareJointRooms(sb, db, [c.date]);
    return;
  }
  if (slot?.joint?.follows && !slot.cancelled) {
    // Now taught in another class's room: its own Calendar event (and alert) goes.
    await deleteEvent(token, row.event_id).catch((e) => console.error("[classes] joint event", e));
    await sb.from("class_links").update({ event_id: null, ...(row.auto ? { meet_url: null } : {}) }).eq("on_date", c.date).eq("class_id", classId).eq("subject_id", subjectId);
  } else if (!slot || slot.cancelled) {
    await deleteEvent(token, row.event_id);
    // Forget the automatic link, so a fresh one is made if the class comes back.
    if (row.auto) await sb.from("class_links").update({ meet_url: null, event_id: null }).eq("on_date", c.date).eq("class_id", classId).eq("subject_id", subjectId);
  } else {
    await moveEvent(token, row.event_id, new Date(slot.startMs).toISOString(), new Date(slot.endMs).toISOString());
  }
  await shareJointRooms(sb, db, [c.date]);
}

/**
 * The weekly timetable changed: move or remove today's Calendar events that
 * were already made, so the 10-minute alerts follow the new times.
 */
export async function syncCalendarDay(sb: SupabaseClient, schedule: Schedule, date: string) {
  const token = await accessToken(sb);
  if (!token) return;
  setSchedule(schedule);
  const db = await catalogue(sb);
  const { data: rows } = await sb.from("class_links").select("class_id,subject_id,event_id,auto").eq("on_date", date).not("event_id", "is", null);
  for (const row of rows ?? []) {
    try {
      const slot = allSlotsOn(db, date).find((s) => s.classId === row.class_id && s.subjectId === row.subject_id);
      if (!slot || slot.cancelled) {
        await deleteEvent(token, row.event_id as string);
        if (row.auto) await sb.from("class_links").update({ meet_url: null, event_id: null }).eq("on_date", date).eq("class_id", row.class_id).eq("subject_id", row.subject_id);
      } else {
        await moveEvent(token, row.event_id as string, new Date(slot.startMs).toISOString(), new Date(slot.endMs).toISOString());
      }
    } catch (e) {
      console.error("[classes] weekly sync", e);
    }
  }
}

// ---- Test run (Admin → Classes → "Make a test class") ----------------------
// Lets Hamza try links and recordings before term, without touching students.

export const TEST_TITLE = "Test class · Hamza Teaches";

export async function makeTestClass(sb: SupabaseClient) {
  const token = await accessToken(sb);
  if (!token) return { error: "not connected" };
  const start = Date.now();
  const ev = await createClassEvent(token, TEST_TITLE, new Date(start).toISOString(), new Date(start + 20 * 60_000).toISOString());
  const meetUrl = ev.meetUrl ?? (await getEvent(token, ev.eventId)).hangoutLink ?? null;
  // The same "record by itself" setting real classes get, so this tests it too.
  let autoRecording: "on" | "reconnect" | "api-off" | "failed" = "failed";
  const extras: MeetExtras = {};
  if (meetUrl) {
    try {
      await autoRecord(token, meetUrl, extras);
      autoRecording = "on";
    } catch (e) {
      const r = String(e);
      console.error("[classes] test auto record", r);
      autoRecording = /SERVICE_DISABLED|has not been used|is disabled/i.test(r) ? "api-off" : /403|PERMISSION|insufficient|scope/i.test(r) ? "reconnect" : "failed";
    }
  }
  return { eventId: ev.eventId, meetUrl, startedAt: new Date(start).toISOString(), autoRecording, extras };
}

export async function findTestRecording(sb: SupabaseClient, eventId: string, startedAt: string) {
  const token = await accessToken(sb);
  if (!token) return { error: "not connected" };
  const ev = await getEvent(token, eventId);
  const after = new Date(+new Date(startedAt) - 30 * 60_000).toISOString();
  return { recordingUrl: await findRecording(token, ev, TEST_TITLE, after, { share: true, folder: [RECORDINGS_ROOT, "Tests"] }) };
}
