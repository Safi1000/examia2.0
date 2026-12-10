"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { DEMO } from "@/lib/demo";
import { useToast } from "@/components/toast";
import { Button } from "@/components/ui";

/**
 * Admin → Classes: connect Google once, then Meet links are made every
 * morning and recordings collected after class (lib/class-automation.ts).
 */
type Status = { ready: boolean; connected: boolean; broken?: boolean; email?: string | null };
type TestRun = { eventId: string; meetUrl: string | null; startedAt: string; recordingUrl?: string | null };
const TEST_KEY = "ht_google_test";

async function call(method: "GET" | "POST", body?: object) {
  const { data } = await supabase().auth.getSession();
  const res = await fetch("/api/google", {
    method,
    headers: { Authorization: `Bearer ${data.session?.access_token ?? ""}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await res.json().catch(() => ({}));
  // Say what actually went wrong, never a fake "Done".
  if (!res.ok) throw new Error(res.status === 403 ? "Your session has expired. Sign in again." : (j.error ?? "Google didn't respond. Try again."));
  return j;
}

export function GoogleConnect({ onSynced }: { onSynced: () => void }) {
  const { toast } = useToast();
  const [status, setStatus] = useState<Status | null>(DEMO ? { ready: false, connected: false } : null);
  const [busy, setBusy] = useState<string | null>(null);
  // The status check itself failed: that says nothing about the Google keys.
  const [failed, setFailed] = useState(false);
  // The last test class, remembered on this computer so the check works later.
  const [test, setTest] = useState<TestRun | null>(() => {
    try {
      return typeof window === "undefined" ? null : (JSON.parse(localStorage.getItem(TEST_KEY) ?? "null") as TestRun | null);
    } catch {
      return null;
    }
  });
  const keepTest = (t: TestRun | null) => {
    setTest(t);
    try {
      if (t) localStorage.setItem(TEST_KEY, JSON.stringify(t));
      else localStorage.removeItem(TEST_KEY);
    } catch {}
  };

  const check = useCallback(() => {
    call("GET")
      .then((s: Status) => {
        setFailed(false);
        setStatus(s);
      })
      .catch(() => setFailed(true));
  }, []);

  useEffect(() => {
    if (DEMO) return;
    check();
    // Coming back from Google's sign-in page. Said once: the note comes off the
    // address, so a reload (or the home-screen app reopening) doesn't repeat it.
    const url = new URL(window.location.href);
    const r = url.searchParams.get("google");
    if (r === "connected") toast("Google connected. Links will now make themselves at 1 pm.", "success");
    if (r === "failed") toast("Couldn't connect Google. Try again.", "error");
    if (r) {
      url.searchParams.delete("google");
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    }
  }, [toast, check]);

  if (!status) {
    if (!failed) return null;
    return (
      <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-5 text-sm">
        <p className="text-ink-3">Couldn&apos;t check the Google connection just now.</p>
        <Button size="sm" variant="secondary" onClick={check}>
          Try again
        </Button>
      </div>
    );
  }

  async function act(action: "connect" | "sync" | "disconnect" | "test" | "test-check") {
    setBusy(action);
    try {
      const j = await call("POST", action === "test-check" ? { action, eventId: test?.eventId, startedAt: test?.startedAt } : { action });
      if (action === "test") {
        if (!j.eventId) throw new Error();
        keepTest({ eventId: j.eventId, meetUrl: j.meetUrl, startedAt: j.startedAt });
        // Did "record by itself" switch on? Say plainly, and what to do if not.
        if (j.autoRecording === "on") toast("Test class made. It records by itself: just join, no Record button.", "success");
        else if (j.autoRecording === "reconnect") toast("Test class made, but it can't record by itself yet. Press Reconnect Google once, then make another test class.", "error");
        else if (j.autoRecording === "api-off") toast("Test class made, but Google Meet API is off in Google Cloud. Ask the developer to turn on \"Google Meet REST API\".", "error");
        else toast("Test class made, but recording by itself didn't switch on. Press Record in Meet for this one.", "error");
        // Transcript and Gemini notes: name any Google refused, with Google's own reason.
        const ex = (j.extras ?? {}) as { transcript?: string; notes?: string };
        const no = ([["Transcript", ex.transcript], ["Gemini notes", ex.notes]] as const).filter(([, v]) => v && v !== "on");
        if (no.length) toast(no.map(([n, v]) => `${n} didn't switch on by itself. Google said: ${v}`).join("\n"), "error");
        else if (ex.transcript) toast("Transcript and Gemini notes start by themselves too.", "success");
      }
      if (action === "test-check") {
        if (j.recordingUrl) keepTest({ ...test!, recordingUrl: j.recordingUrl });
        else toast("Not in Drive yet. Google can take 30 to 40 minutes after the call ends.", "info");
      }
      if (action === "connect" && j.url) {
        window.location.href = j.url;
        return;
      }
      if (action === "sync") {
        if (j.connected === false) {
          setStatus({ ...status!, connected: false, email: null });
          toast("Google isn't connected, so no links were made. Connect it below.", "error");
        } else toast(`Done: ${j.links ?? 0} new link${j.links === 1 ? "" : "s"}, ${j.recordings ?? 0} recording${j.recordings === 1 ? "" : "s"}.`, "success");
        onSynced();
      }
      if (action === "disconnect") {
        setStatus({ ...status!, connected: false, email: null });
        toast("Google disconnected. Classes won't get Meet links by themselves until you connect again.", "success");
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : "Something went wrong. Try again.", "error");
    } finally {
      setBusy(null);
    }
  }

  const btn = "inline-flex h-10 items-center rounded-full px-3.5 text-sm font-semibold transition-colors duration-150 disabled:opacity-50 pointer-coarse:h-11";

  return (
    <div className="mt-10 border-t border-hairline pt-5 text-sm">
      {!status.ready ? (
        <p className="text-ink-3">Meet links are not made automatically yet, so paste each one under More on the class.</p>
      ) : status.broken ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-tile border border-warning/40 bg-warning-soft px-4 py-3">
          <p className="text-ink">Google has disconnected (a password change or removed access). Reconnect it so classes keep getting Meet links.</p>
          <Button size="sm" loading={busy === "connect"} onClick={() => void act("connect")}>
            Reconnect Google
          </Button>
        </div>
      ) : !status.connected ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-ink-2">Connect Google once and every class gets its own Meet link at 1 pm.</p>
          <Button size="sm" loading={busy === "connect"} onClick={() => void act("connect")}>
            Connect Google
          </Button>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-ink-3">
              <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden />
              Google connected{status.email ? ` (${status.email})` : ""}. Links at 1 pm, recordings open 2 days.
            </p>
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                title="Sign in to Google again, to give any new permission (like classes recording by themselves)."
                className={`${btn} text-ink-2 hover:bg-surface-2 hover:text-ink`}
                disabled={!!busy}
                onClick={() => void act("connect")}
              >
                {busy === "connect" ? "Opening Google…" : "Reconnect"}
              </button>
              <button type="button" className={`${btn} text-ink-2 hover:bg-surface-2 hover:text-ink`} disabled={!!busy} onClick={() => void act("sync")}>
                {busy === "sync" ? "Working…" : "Make today's links now"}
              </button>
              <button type="button" className={`${btn} text-ink-3 hover:text-error`} disabled={!!busy} onClick={() => {
                  if (window.confirm("Disconnect Google? Classes will stop getting Meet links and recordings automatically until you connect again.")) void act("disconnect");
                }}>
                Disconnect
              </button>
            </div>
          </div>
          <details className="mt-3 text-ink-3">
            <summary className="cursor-pointer select-none py-3 text-sm font-semibold transition-colors hover:text-ink md:py-1">Test the setup</summary>
            <div className="mt-3 space-y-2">
              <p className="max-w-[65ch] text-sm">
                A 20-minute test class starting now (students never see it). Join it: recording should start by itself within a few
                seconds (Meet shows a red dot). Talk for a minute, end the call, then check 30 to 40 minutes later. Recordings go to &quot;Hamza Teaches recordings&quot; in your Drive, sorted by level and subject. To give
                a late joiner old classes, share that folder with their Gmail.
              </p>
              <div className="flex flex-wrap items-center gap-1">
                <button type="button" className={`${btn} text-ink-2 hover:bg-surface-2 hover:text-ink`} disabled={!!busy} onClick={() => void act("test")}>
                  {busy === "test" ? "Working…" : test ? "Make another test class" : "Make a test class"}
                </button>
                {test?.meetUrl && (
                  <a href={test.meetUrl} target="_blank" rel="noreferrer" className={`${btn} text-ink hover:bg-surface-2`}>
                    Open test class
                  </a>
                )}
                {test && !test.recordingUrl && (
                  <button type="button" className={`${btn} text-ink-2 hover:bg-surface-2 hover:text-ink`} disabled={!!busy} onClick={() => void act("test-check")}>
                    {busy === "test-check" ? "Checking…" : "Check for the recording"}
                  </button>
                )}
                {test?.recordingUrl && (
                  <a href={test.recordingUrl} target="_blank" rel="noreferrer" className={`${btn} text-success hover:underline`}>
                    Recording found: watch it
                  </a>
                )}
              </div>
            </div>
          </details>
        </>
      )}
    </div>
  );
}
