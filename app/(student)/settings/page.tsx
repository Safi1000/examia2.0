"use client";

import { useState } from "react";
import { Button, Card, Input } from "@/components/ui";
import { useToast } from "@/components/toast";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth-context";
import { NotificationSettings } from "@/components/student/NotificationSettings";
import { ProfileSettings } from "@/components/student/ProfileSettings";
import { useDatabase } from "@/lib/data/store";
import { studentById } from "@/lib/data/selectors";
import { PageHeader, SectionTitle } from "@/components/student/PortalKit";

export default function StudentSettingsPage() {
  const studentId = useAuth().session?.studentId;
  const db = useDatabase();
  const student = studentId ? studentById(db, studentId) : null;
  return (
    <div className="mx-auto max-w-3xl px-5 pb-16 pt-6 sm:px-6 sm:pt-8">
      <div className="rise space-y-10">
      <PageHeader title="Settings">How your portal looks, your notifications and your password.</PageHeader>

      {student && <ProfileSettings db={db} student={student} />}
      {studentId && <NotificationSettings studentId={studentId} />}
      <ChangePassword />

      </div>
    </div>
  );
}

const MIN = 8;

/** Lets a student replace the temporary password their teacher gave them. */
function ChangePassword() {
  const { toast } = useToast();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<{ field: "current" | "next" | "confirm"; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);
  // Typing blind three times on a phone is hard: one switch shows all three.
  const [show, setShow] = useState(false);
  const kind = show ? "text" : "password";

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    if (next.length < MIN) return setError({ field: "next", msg: `Use at least ${MIN} characters.` });
    if (next === current) return setError({ field: "next", msg: "Pick a password different from your current one." });
    if (next !== confirm) return setError({ field: "confirm", msg: "The two new passwords don't match." });

    setBusy(true);
    const sb = supabase();
    const { data, error: userErr } = await sb.auth.getUser();
    if (userErr && !navigator.onLine) {
      setBusy(false);
      return setError({ field: "current", msg: "You're offline. Connect to the internet and try again." });
    }
    const email = data.user?.email;
    // Couldn't even look the account up (server hiccup): that is not a wrong password.
    if (!email) {
      setBusy(false);
      return setError({ field: "current", msg: "Couldn't check your password. Check your internet and try again." });
    }
    // Check the current password first, so a phone left signed in can't be
    // used to lock the student out.
    const check = await sb.auth.signInWithPassword({ email, password: current });
    if (check.error) {
      setBusy(false);
      if (check.error.status === 0 || /fetch|network/i.test(check.error.message)) {
        return setError({ field: "current", msg: "Couldn't reach the server. Check your internet and try again." });
      }
      return setError({ field: "current", msg: "That isn't your current password." });
    }
    const { error: upErr } = await sb.auth.updateUser({ password: next });
    setBusy(false);
    if (upErr) return setError({ field: "next", msg: "Couldn't change it. Check your internet and try again." });
    setCurrent("");
    setNext("");
    setConfirm("");
    toast("Password changed. Use the new one next time you sign in.", "success");
  }

  return (
    <section aria-labelledby="password-title">
    <SectionTitle id="password-title" sub="Replace the password I gave you with your own.">Change password</SectionTitle>
    <Card className="p-5 sm:p-6">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Input
          label="Current password"
          type={kind}
          autoComplete="current-password"
          value={current}
          onChange={(e) => { setCurrent(e.target.value); setError(null); }}
          error={error?.field === "current" ? error.msg : undefined}
          required
        />
        <Input
          label="New password"
          type={kind}
          autoComplete="new-password"
          value={next}
          onChange={(e) => { setNext(e.target.value); setError(null); }}
          // Checked as it is typed: how many are left, then a tick once it is long enough.
          hint={
            !next ? `At least ${MIN} characters.`
            : next.length < MIN ? `${MIN - next.length} more ${MIN - next.length === 1 ? "character" : "characters"}.`
            : "Long enough."
          }
          valid={next.length >= MIN}
          error={error?.field === "next" ? error.msg : undefined}
          required
        />
        <Input
          label="New password again"
          type={kind}
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => { setConfirm(e.target.value); setError(null); }}
          hint={!confirm ? undefined : confirm === next ? "They match." : "Not the same yet."}
          valid={!!confirm && confirm === next && next.length >= MIN}
          error={error?.field === "confirm" ? error.msg : undefined}
          required
        />
        <button
          type="button"
          onClick={() => setShow(!show)}
          aria-pressed={show}
          className="-mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-ink-2 underline-offset-4 hover:text-ink hover:underline"
        >
          {show ? "Hide passwords" : "Show passwords"}
        </button>
        <Button type="submit" size="lg" loading={busy} disabled={!current || !next || !confirm} className="w-full sm:w-auto">
          Change password
        </Button>
      </form>
    </Card>
    </section>
  );
}
