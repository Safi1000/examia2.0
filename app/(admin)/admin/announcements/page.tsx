"use client";

import { useIsStaff } from "@/lib/staff";
import { useMemo, useRef, useState } from "react";
import type { Announcement } from "@/types";
import { useDatabase, useStore } from "@/lib/data/store";
import { announcementAudience, cohortById } from "@/lib/data/selectors";
import { useToast } from "@/components/toast";
import { RowMenu } from "@/components/admin/RowMenu";
import { PageHeader } from "@/components/admin/PageHeader";
import { Card, Button, Textarea, Select, Checkbox, Badge, CohortTag, Modal, EmptyState, Icon } from "@/components/ui";
import { formatTimestamp } from "@/lib/time";
import { useAdminFilter } from "@/lib/admin-filter";
import { inPersonIds } from "@/lib/in-person";
import { displayName } from "@/lib/display-name";
import { filterField } from "@/components/ui";
import { cn } from "@/lib/cn";

/** "Send to" choices beyond the cohorts. These go to each student's notifications, not to Home. */
const ONLINE = "@online";
const IN_PERSON = "@inperson";
const PICK = "@pick";
const isGroup = (v: string) => v === ONLINE || v === IN_PERSON || v === PICK;

const MAX = 250;

export default function AnnouncementsPage() {
  // Sending to phones is Hamza's; the server refuses staff, so they are not offered it.
  const staff = useIsStaff();
  const db = useDatabase();
  // A new notice starts on the cohort picked in the sidebar.
  const { cohortId: viewing } = useAdminFilter();
  const store = useStore();
  const { toast } = useToast();

  const [editing, setEditing] = useState<Announcement | "new" | null>(null);
  const [body, setBody] = useState("");
  const [pinned, setPinned] = useState(false);
  const [toPhones, setToPhones] = useState(false);
  const [cohortId, setCohortId] = useState("");
  /** Ticked students when "Choose students" is picked. */
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [find, setFind] = useState("");
  const [deleting, setDeleting] = useState<Announcement | null>(null);
  // Posting also messages students, so it runs once: a second tap while it sends does nothing.
  const [posting, setPosting] = useState(false);
  const postingRef = useRef(false);

  function openNew() { setEditing("new"); setBody(""); setPinned(false); setToPhones(false); setCohortId(viewing ?? ""); setPicked(new Set()); setFind(""); }
  function openEdit(a: Announcement) { setEditing(a); setBody(a.body); setPinned(a.pinned); setCohortId(a.cohortId ?? ""); }
  async function save() {
    const text = body.trim().slice(0, MAX);
    if (!text || postingRef.current) return;
    if (editing === "new" && isGroup(cohortId)) {
      postingRef.current = true;
      setPosting(true);
      try {
        const n = audience.length;
        const sent = await store.messageStudents(audience.map((s) => s.id), text, toPhones && !staff);
        const who = `${n} ${n === 1 ? "student" : "students"}`;
        toast(
          !toPhones
            ? `Sent to ${who}. It's in their notifications.`
            : sent === null
              ? `Sent to ${who} in the portal. Phone notifications couldn't go out.`
              : sent === "night"
                ? `Sent to ${who}. It's night (10 pm to 8 am), so phones weren't buzzed; they'll see it in the portal.`
                : `Sent to ${who}${sent ? `, ${sent} on their phones` : ""}.`,
          "success",
        );
      } catch (e) {
        toast(e instanceof Error ? e.message : "Couldn't send the message. Try again.", "error");
        return;
      } finally {
        postingRef.current = false;
        setPosting(false);
      }
    } else if (editing === "new") {
      postingRef.current = true;
      setPosting(true);
      try {
        const sent = await store.addAnnouncement({ body: text, pinned, cohortId: cohortId || null }, toPhones && !staff);
        toast(
          !toPhones
            ? "Announcement posted."
            : sent === null
              ? "Posted. Phone notifications couldn't go out (they may not be set up yet), so it shows in the portal only."
              : sent === "morning"
                ? "Posted. Phones get it at 8 am."
                : sent === 0
                ? "Posted. No phones to notify right now (no one has notifications on)."
                : `Posted and sent to ${sent} ${sent === 1 ? "student" : "students"}.`,
          "success",
        );
      } catch (e) {
        toast(e instanceof Error ? e.message : "Couldn't post the announcement. Try again.", "error");
        return;
      } finally {
        postingRef.current = false;
        setPosting(false);
      }
    } else if (editing) {
      store.updateAnnouncement(editing.id, { body: text, pinned, cohortId: cohortId || null });
      toast("Announcement updated.", "success");
    }
    setEditing(null);
  }

  // Esc or a tap outside the box: never lose a typed message without asking.
  function closeEditor() {
    if (postingRef.current) return;
    const before = editing === "new" || editing === null ? "" : editing.body;
    if (body.trim() !== before.trim() && !window.confirm("Throw away this message?")) return;
    setEditing(null);
  }

  // Who it goes to, worked out the same way the server sends it, so the audience is never a guess.
  const everyone = announcementAudience(db, null);
  const inPerson = inPersonIds(db);
  const audience = cohortId === ONLINE
    ? everyone.filter((s) => !inPerson.has(s.id))
    : cohortId === IN_PERSON
      ? everyone.filter((s) => inPerson.has(s.id))
      : cohortId === PICK
        ? everyone.filter((s) => picked.has(s.id))
        : announcementAudience(db, cohortId || null);
  const audienceCohort = cohortId && !isGroup(cohortId) ? cohortById(db, cohortId) : null;
  const activeCohorts = db.cohorts.filter((c) => c.active);
  const audienceWhere = cohortId === ONLINE
    ? "who study online"
    : cohortId === IN_PERSON
      ? "who study in person"
      : cohortId === PICK
        ? "you ticked"
        : audienceCohort
          ? `in ${audienceCohort.name}`
          : activeCohorts.length
            ? `across all cohorts (${activeCohorts.map((c) => c.name).join(", ")})`
            : "across all cohorts";
  const pickList = everyone
    .filter((s) => !find.trim() || displayName(s.username).toLowerCase().includes(find.trim().toLowerCase()))
    .toSorted((a, b) => displayName(a.username).localeCompare(displayName(b.username)));
  // Messages already sent to chosen students: one line each (rows are per student, sent together).
  const sentToChosen = useMemo(() => {
    const out = new Map<string, { text: string; at: string; ids: string[] }>();
    for (const a of db.activities) {
      if (a.type !== "announcement_posted" || !a.studentId || a.title !== "A note from Hamza") continue;
      const k = `${a.createdAt}|${a.description ?? ""}`;
      const g = out.get(k) ?? { text: a.description ?? "", at: a.createdAt, ids: [] };
      g.ids.push(a.studentId);
      out.set(k, g);
    }
    return [...out.values()].sort((x, y) => +new Date(y.at) - +new Date(x.at)).slice(0, 10);
  }, [db.activities]);
  const nameOf = (id: string) => {
    const st = db.students.find((x) => x.id === id);
    return st ? displayName(st.username) : "a past student";
  };
  const nobody = editing === "new" && audience.length === 0;

  const sorted = db.announcements.toSorted((a, b) => Number(b.pinned) - Number(a.pinned) || +new Date(b.createdAt) - +new Date(a.createdAt));

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8">
      <PageHeader
        title="Announcements"
        subtitle={`${db.announcements.length} posted`}
        actions={<Button onClick={openNew}><Icon.Plus className="h-4 w-4" /> New message</Button>}
      />

      {sorted.length === 0 ? (
        <EmptyState icon={<Icon.Megaphone />} title="No announcements" action={<Button onClick={openNew}>Post one</Button>} />
      ) : (
        <div className="space-y-3">
          {sorted.map((a) => {
            const cohort = cohortById(db, a.cohortId);
            return (
              <Card key={a.id} ruled={a.pinned} className="p-5 sm:p-6">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
                  <div className="min-w-0">
                    <div className="mb-1.5 flex flex-wrap items-center gap-2">
                      {a.pinned && <Badge tone="info"><Icon.Flag className="h-3 w-3" /> Pinned</Badge>}
                      {cohort ? <CohortTag color={cohort.color} name={cohort.name} className="text-xs" /> : <span className="text-sm text-ink-3">All cohorts</span>}
                      <span className="text-sm tabular-nums text-ink-3">{formatTimestamp(a.createdAt)}</span>
                    </div>
                    <p className="max-w-[75ch] whitespace-pre-line break-words text-pretty text-base leading-relaxed text-ink">{a.body}</p>
                    {!a.pinned && (
                      <p className="mt-1.5 text-sm text-ink-3">Dismissed by {a.dismissedBy.length} {a.dismissedBy.length === 1 ? "student" : "students"}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 justify-end gap-1">
                    <button type="button" onClick={() => store.updateAnnouncement(a.id, { pinned: !a.pinned })} className="flex h-10 w-10 items-center justify-center rounded-full text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink max-md:h-11 max-md:w-11 any-pointer-coarse:h-11 any-pointer-coarse:w-11" aria-label={a.pinned ? "Unpin" : "Pin"} title={a.pinned ? "Unpin" : "Pin"}>
                      <Icon.Flag className={a.pinned ? "h-5 w-5 text-info" : "h-5 w-5"} />
                    </button>
                    <button type="button" onClick={() => openEdit(a)} className="flex h-10 w-10 items-center justify-center rounded-full text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink max-md:h-11 max-md:w-11 any-pointer-coarse:h-11 any-pointer-coarse:w-11" aria-label="Edit">
                      <Icon.Edit className="h-5 w-5" />
                    </button>
                    <RowMenu items={[{ label: "Delete", danger: true, onSelect: () => setDeleting(a) }]} />
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {sentToChosen.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-base font-semibold text-ink">Sent to chosen students</h2>
          <div className="space-y-3">
            {sentToChosen.map((m) => (
              <Card key={`${m.at}|${m.text.slice(0, 20)}`} className="p-5 sm:p-6">
                <p className="mb-1.5 text-sm tabular-nums text-ink-3">{formatTimestamp(m.at)}</p>
                <p className="max-w-[75ch] whitespace-pre-line break-words text-pretty text-base leading-relaxed text-ink">{m.text}</p>
                <p className="mt-1.5 text-sm text-ink-3">
                  To {m.ids.slice(0, 4).map(nameOf).join(", ")}
                  {m.ids.length > 4 ? ` and ${m.ids.length - 4} more` : ""}
                </p>
              </Card>
            ))}
          </div>
        </section>
      )}

      <Modal
        open={editing !== null}
        onClose={closeEditor}
        title={editing === "new" ? "New message" : "Edit announcement"}
        footer={
          <>
            <Button variant="secondary" disabled={posting} onClick={closeEditor}>Cancel</Button>
            <Button onClick={() => void save()} loading={posting} disabled={!body.trim() || nobody}>{editing === "new" ? (isGroup(cohortId) ? "Send" : "Post") : "Save"}</Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <Textarea label="Message" value={body} maxLength={MAX} onChange={(e) => setBody(e.target.value)} placeholder="Keep it short and clear…" />
            <p className="mt-1.5 text-right text-sm tabular-nums text-ink-3">{body.length} / {MAX}</p>
          </div>
          {/* New: every way to pick who it goes to. Editing a posted notice: its cohort only. */}
          {(editing === "new" || !(activeCohorts.length === 1 && (!cohortId || cohortId === activeCohorts[0].id))) && (
            <Select label="Send to" value={cohortId} onChange={(e) => { setCohortId(e.target.value); if (isGroup(e.target.value)) setPinned(false); }}>
              <option value="">{activeCohorts.length > 1 ? "Everyone (all cohorts)" : "Everyone"}</option>
              {activeCohorts.length > 1 && db.cohorts.filter((c) => c.active || c.id === cohortId).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              {editing === "new" && (
                <>
                  <option value={ONLINE}>Online students only</option>
                  <option value={IN_PERSON}>In person students only</option>
                  <option value={PICK}>Choose students</option>
                </>
              )}
            </Select>
          )}
          {editing === "new" && cohortId === PICK && (
            <div>
              <div className="flex items-center gap-2">
                <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a student" aria-label="Find a student" className={cn(filterField, "min-w-0 flex-1 text-base")} />
                {picked.size > 0 && (
                  <button type="button" onClick={() => setPicked(new Set())} className="min-h-11 shrink-0 px-2 text-sm font-semibold text-ink-3 hover:text-ink">
                    Clear
                  </button>
                )}
              </div>
              <ul className="mt-2 max-h-64 overflow-y-auto overscroll-contain rounded-card border border-hairline" aria-label="Students">
                {pickList.map((st) => (
                  <li key={st.id} className="border-b border-hairline px-3 last:border-b-0">
                    <Checkbox
                      checked={picked.has(st.id)}
                      onChange={(on) => setPicked((cur) => { const next = new Set(cur); if (on) next.add(st.id); else next.delete(st.id); return next; })}
                      label={`${displayName(st.username)}${inPerson.has(st.id) ? " (in person)" : ""}`}
                    />
                  </li>
                ))}
                {!pickList.length && <li className="px-3 py-3 text-sm text-ink-3">No current student with that name.</li>}
              </ul>
            </div>
          )}
          <p className={nobody ? "-mt-2 text-sm text-error" : "-mt-2 text-sm text-ink-2"} role="status">
            {audience.length === 0
              ? cohortId === PICK
                ? "Tick the students it should go to."
                : `Nobody to send it to: there are no students ${audienceWhere} yet${editing === "new" ? ", so Post is off" : ""}.`
              : `${editing === "new" ? "This goes to" : "This shows to"} ${audience.length} ${audience.length === 1 ? "student" : "students"} ${audienceWhere}.${isGroup(cohortId) ? " It lands in their notifications." : ""}`}
          </p>
          {!isGroup(cohortId) && <Checkbox checked={pinned} onChange={setPinned} label="Pin to the top (always visible, not dismissible)" />}
          {editing === "new" && !staff && <Checkbox checked={toPhones} onChange={setToPhones} label="Also send to their phones (for something important)" />}
        </div>
      </Modal>

      <Modal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Delete announcement?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleting(null)}>Cancel</Button>
            <Button variant="danger" onClick={() => { if (deleting) store.deleteAnnouncement(deleting.id); setDeleting(null); toast("Announcement deleted.", "success"); }}>Delete</Button>
          </>
        }
      >
        <p className="text-base text-ink-2">Students will no longer see this message.</p>
      </Modal>
    </div>
  );
}
