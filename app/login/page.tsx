"use client";

import { useCallback, useEffect, useState } from "react";
import { preconnect } from "react-dom";
import { Splash } from "@/components/Splash";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { useLockout } from "@/hooks/useLockout";
import { formatCountdown } from "@/lib/time";
import { waTextLink } from "@/lib/landing";
import { AuthAlert } from "@/components/auth/AuthShell";
import { DoorButton, DoorField, DoorFoot, DoorPassword, DoorShell } from "@/components/auth/DoorSignIn";

/** The longest wait on the open door for the portal to be ready. */
const HOLD_MS = 1500;

export default function StudentLoginPage() {
  const router = useRouter();
  const { loginStudent, session, initializing, loadFailed, retryLoad } = useAuth();
  const lock = useLockout("examia.lock.student");

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const canSubmit =
    username.trim().length > 0 && password.length > 0 && !lock.isLocked;

  // Already signed in (a bookmark, the home-screen app, Back): straight in.
  useEffect(() => {
    if (initializing || !session) return;
    router.replace(session.role === "admin" ? "/admin" : "/dashboard");
  }, [session, initializing, router]);
  // The password was just accepted and their portal is loading: hold on the open door, so the
  // effect above takes them straight into the finished page. A slow line never keeps them
  // here: after HOLD_MS they go in anyway, and the portal's outline covers the rest.
  const accepted = busy && initializing;
  useEffect(() => {
    if (!accepted) return;
    const t = setTimeout(() => router.replace("/dashboard"), HOLD_MS);
    return () => clearTimeout(t);
  }, [accepted, router]);
  // The portal's page is fetched while they type, so it is there when they tap.
  const formShown = !initializing && !session;
  useEffect(() => {
    if (formShown) router.prefetch("/dashboard");
  }, [formShown, router]);
  const toConsole = useCallback(() => router.push("/admin"), [router]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    let ok: boolean;
    try {
      ok = await loginStudent(username.trim(), password);
      // A password pasted with a space on the end: try it without, before calling it wrong.
      if (!ok && password.trim() !== password && password.trim()) ok = await loginStudent(username.trim(), password.trim());
    } catch (err) {
      setError(
        err instanceof Error && err.message === "network"
          ? "Can't reach the server. Check your internet and try again."
          : "You're signed in, but your portal didn't load. Check your internet and tap Sign in again.",
      );
      setBusy(false);
      return;
    }
    if (ok) {
      lock.reset();
    } else {
      lock.registerFailure();
      setError("That username or password isn't right. Tap the eye to check your typing, or message me and I'll reset it.");
      setBusy(false);
    }
  }

  // Opens the line to the server while the password is typed: one wait less after the tap.
  const warmUp = () => preconnect(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "", { crossOrigin: "anonymous" });

  const forgotLink = waTextLink(
    `Hi Hamza, I forgot my portal password. My username is ${username.trim() || "[your username]"}.`,
  );

  // Checking for an earlier sign-in, or on the way in: no form to flash.
  if ((initializing && !busy) || (session && !busy)) {
    return <Splash label="Opening your portal…" tips />;
  }

  return (
    <DoorShell open={busy} onSecret={toConsole}>
      <form onSubmit={onSubmit} noValidate>
        <DoorField
          id="login-username"
          label="Username"
          name="username"
          autoComplete="username"
          enterKeyHint="next"
          value={username}
          onValue={(v) => {
            setUsername(v);
            setError(null);
          }}
          disabled={busy || lock.isLocked}
        />
        <DoorPassword
          id="login-password"
          label="Password"
          value={password}
          onValue={(v) => {
            setPassword(v);
            setError(null);
          }}
          onFocus={warmUp}
          disabled={busy || lock.isLocked}
        />

        {/* Signed in, but the portal didn't load (weak signal): no need to type it all again. */}
        {loadFailed && !busy && (
          <>
            <AuthAlert tone="warning">Couldn&apos;t load your portal. Check your internet.</AuthAlert>
            <button
              type="button"
              onClick={retryLoad}
              className="mt-3 inline-flex min-h-11 items-center rounded-full bg-white/[0.1] px-5 text-sm font-semibold text-ink transition-colors duration-200 hover:bg-white/[0.16] active:scale-[0.98]"
            >
              Try again
            </button>
          </>
        )}
        {error && !lock.isLocked && !loadFailed && <AuthAlert tone="error">{error}</AuthAlert>}
        {lock.isLocked && (
          <AuthAlert tone="warning">
            Too many wrong tries. Try again in{" "}
            <span className="tabular-nums">{formatCountdown(lock.remainingSeconds)}</span>.
          </AuthAlert>
        )}

        <DoorButton busy={busy} disabled={!canSubmit}>
          Sign in
        </DoorButton>
      </form>
      <DoorFoot>
        Forgot your password?{" "}
        <a
          href={forgotLink}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center font-semibold text-ink underline decoration-white/25 underline-offset-4 transition-colors duration-200 hover:decoration-current"
        >
          Message me
        </a>
      </DoorFoot>
    </DoorShell>
  );
}
