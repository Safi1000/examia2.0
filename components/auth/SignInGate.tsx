"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { preconnect } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { useLockout } from "@/hooks/useLockout";
import { formatCountdown } from "@/lib/time";
import { waTextLink } from "@/lib/landing";
import { BEFORE_PAINT, doorAuth, setDoorBusy, useDoorAuth, useDoorBusy, useDoorUp, whenAuth, type DoorSide } from "@/lib/sign-in-door";
import { DoorAlert, DoorButton, DoorField, DoorPassword, DoorShell, doorCss } from "@/components/auth/DoorSignIn";

/** The longest wait on the open door for the portal to be ready. */
const HOLD_MS = 1500;

/**
 * The one sign in page, for students (/login) and for Hamza and staff (any console
 * address while signed out). It comes ready in the server's page and stays put while the
 * portal's code arrives behind it, so nothing typed is lost. The boxes keep their own
 * text (no state per letter): what a browser fills in or someone types early counts too.
 */
export default function SignInGate({ side }: { side: DoorSide }) {
  const up = useDoorUp(side);
  return up === false ? null : <Door side={side} early={up === null} />;
}

function Door({ side, early }: { side: DoorSide; early: boolean }) {
  const student = side === "student";
  const router = useRouter();
  const path = usePathname();
  const auth = useDoorAuth();
  const busy = useDoorBusy();
  const lock = useLockout(student ? "examia.lock.student" : "examia.lock.admin");
  const locked = !early && lock.isLocked;
  const [error, setError] = useState<string | null>(null);
  const [goingTo, setGoingTo] = useState<string | null>(null);
  const name = useRef<HTMLInputElement>(null);
  const word = useRef<HTMLInputElement>(null);
  const form = useRef<HTMLFormElement>(null);

  // The first page behind the door is fetched while they type, so it is there when they tap.
  const home = student ? "/dashboard" : "/admin/today";
  const signedOut = !!auth && !auth.initializing && !auth.session;
  useEffect(() => {
    if (signedOut) router.prefetch(home);
  }, [signedOut, router, home]);

  // Password accepted, portal loading: hold on the open door so they step into the finished
  // page. A slow line never keeps them here: after HOLD_MS they go in and its outline shows.
  const accepted = busy && !!auth?.initializing;
  useEffect(() => {
    if (!accepted) return;
    const t = setTimeout(() => (student ? router.replace(home) : setDoorBusy(false)), HOLD_MS);
    return () => clearTimeout(t);
  }, [accepted, student, router, home]);
  // The console opens on its first page, not on the one that sends you there.
  useEffect(() => {
    if (goingTo && path === goingTo) setDoorBusy(false);
  }, [goingTo, path]);
  useEffect(() => () => setDoorBusy(false), []);

  async function signIn() {
    if (busy || locked) return;
    const who = name.current?.value.trim() ?? "";
    const password = word.current?.value ?? "";
    if (!who || !password) {
      setError(!who ? (student ? "Type your username." : "Type your email.") : "Type your password.");
      (who ? word : name).current?.focus();
      return;
    }
    setError(null);
    setDoorBusy(true);
    try {
      const a = await whenAuth();
      const login = student ? a.loginStudent : a.loginAdmin;
      // A password pasted with a space on the end: try it without, before calling it wrong.
      const ok = (await login(who, password)) || (password.trim() !== password && !!password.trim() && (await login(who, password.trim())));
      if (ok) {
        lock.reset();
        if (student) return router.replace(home);
        const first = doorAuth()?.home ?? home;
        setGoingTo(first);
        return router.replace(first);
      }
      lock.registerFailure();
      setError(
        student
          ? "That username or password isn't right. Tap the eye to check your typing, or message me and I'll reset it."
          : "That email and password don't match. Tap the eye to check your typing.",
      );
      word.current?.focus();
    } catch (err) {
      // No internet is not a wrong password: it never counts toward the lockout.
      setError(
        err instanceof Error && err.message === "portal-load-failed"
          ? `You're signed in, but ${student ? "your portal" : "the console"} didn't load. Check your internet and tap Sign in again.`
          : "Couldn't sign you in. Check your internet and try again.",
      );
    }
    setDoorBusy(false);
  }

  // The form is live: finish a Sign in tapped before it was.
  const latest = useRef(signIn);
  useEffect(() => {
    latest.current = signIn;
  });
  useEffect(() => {
    window.__htDoor = 1;
    if (!window.__htDoorSent) return;
    window.__htDoorSent = undefined;
    void latest.current();
  }, []);

  const clear = () => setError(null);
  // Opens the line to the server while the password is typed: one wait less after the tap.
  const warmUp = () => preconnect(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "", { crossOrigin: "anonymous" });
  const forgot = (who: string) => waTextLink(`Hi Hamza, I forgot my portal password. My username is ${who || "[your username]"}.`);
  const toConsole = useCallback(() => router.push("/admin"), [router]);
  const loadFailed = !busy && !!auth?.loadFailed;

  return (
    <div data-door={early ? "" : undefined}>
      {early && <script dangerouslySetInnerHTML={{ __html: BEFORE_PAINT }} />}
      <DoorShell open={busy} ready={!early} says={student ? "Student sign in." : "Teacher sign in."} onSecret={student ? toConsole : undefined}>
        <form
          ref={form}
          method="post"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void signIn();
          }}
        >
          <DoorField
            ref={name}
            id={student ? "login-username" : "admin-email"}
            label={student ? "Username" : "Email"}
            type={student ? "text" : "email"}
            name={student ? "username" : "email"}
            autoComplete="username"
            enterKeyHint="next"
            onInput={clear}
            readOnly={busy}
            disabled={locked}
          />
          <DoorPassword ref={word} id={student ? "login-password" : "admin-password"} onInput={clear} onFocus={warmUp} readOnly={busy} disabled={locked} />

          {locked ? (
            <DoorAlert>
              Too many wrong tries. Try again in <span className="tabular-nums">{formatCountdown(lock.remainingSeconds)}</span>.
            </DoorAlert>
          ) : error ? (
            <DoorAlert>{error}</DoorAlert>
          ) : loadFailed ? (
            // Signed in, but the portal didn't load (weak signal): no need to type it all again.
            <DoorAlert>
              {student ? "Your portal" : "The console"} didn&apos;t load. Check your internet.{" "}
              <button type="button" onClick={auth?.retryLoad} className={doorCss.link}>
                Try again
              </button>
            </DoorAlert>
          ) : null}

          <DoorButton busy={busy} disabled={locked} />
        </form>
        <p className={doorCss.foot}>
          {student ? (
            <>
              Forgot your password?{" "}
              <a
                href={forgot("")}
                onClick={(e) => (e.currentTarget.href = forgot(name.current?.value.trim() ?? ""))}
                target="_blank"
                rel="noopener noreferrer"
                className={doorCss.link}
              >
                Message me
              </a>
            </>
          ) : (
            <>
              Teacher console.{" "}
              <button type="button" onClick={() => router.push("/login")} className={doorCss.link}>
                Student sign in
              </button>
            </>
          )}
        </p>
      </DoorShell>
    </div>
  );
}
