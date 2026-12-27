"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { LogoTight } from "@/components/Brand";
import { DoorScene } from "@/components/auth/DoorScene";
import { cn } from "@/lib/cn";
import css from "./DoorSignIn.module.css";

/**
 * The student sign in page's own look: "Come in." beside a doorway that opens
 * when Sign in is pressed. The teacher's sign in keeps AuthShell.
 *
 * `onSecret`, as in AuthShell: press and hold the logo for a moment, or press
 * Alt+Shift+A. Nothing on screen says so.
 */
export function DoorShell({ open, onSecret, children }: { open: boolean; onSecret: () => void; children: ReactNode }) {
  const [holding, setHolding] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const endHold = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setHolding(false);
  };
  const startHold = () => {
    endHold();
    setHolding(true);
    timer.current = setTimeout(() => {
      setHolding(false);
      onSecret();
    }, 1200);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && e.shiftKey && e.code === "KeyA") {
        e.preventDefault();
        onSecret();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [onSecret]);

  return (
    <>
      <DoorScene open={open} />
      <main className={css.page}>
        <div
          onPointerDown={startHold}
          onPointerUp={endHold}
          onPointerLeave={endHold}
          onPointerCancel={endHold}
          onContextMenu={(e) => e.preventDefault()}
          className={css.logo}
          data-holding={holding || undefined}
        >
          <LogoTight className="pointer-events-none block h-[25px] lg:h-[30px]" />
        </div>
        <div className={css.form}>
          <h1 className={css.title}>
            <span className="sr-only">Student sign in. </span>Come in.
          </h1>
          {children}
        </div>
      </main>
    </>
  );
}

type FieldProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "className"> & {
  id: string;
  label: string;
  onValue: (v: string) => void;
};

export function DoorField({ label, onValue, ...input }: FieldProps) {
  return (
    <div className={css.field}>
      <label htmlFor={input.id}>{label}</label>
      <input autoCapitalize="none" autoCorrect="off" spellCheck={false} required {...input} onChange={(e) => onValue(e.target.value)} />
    </div>
  );
}

/** Password with show/hide and a Caps Lock note. */
export function DoorPassword({ label, onValue, ...input }: FieldProps) {
  const [shown, setShown] = useState(false);
  const [caps, setCaps] = useState(false);
  const checkCaps = (e: React.KeyboardEvent<HTMLInputElement>) => setCaps(e.getModifierState?.("CapsLock") ?? false);
  return (
    <>
      <div className={cn(css.field, css.secret)}>
        <label htmlFor={input.id}>{label}</label>
        <input
          name="password"
          autoComplete="current-password"
          enterKeyHint="go"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          {...input}
          type={shown ? "text" : "password"}
          onChange={(e) => onValue(e.target.value)}
          onKeyDown={checkCaps}
          onKeyUp={checkCaps}
          onBlur={() => setCaps(false)}
          aria-describedby={caps ? `${input.id}-caps` : undefined}
        />
        <button type="button" onClick={() => setShown((s) => !s)} aria-label={shown ? "Hide password" : "Show password"} aria-pressed={shown} className={css.eye}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            {shown ? (
              <path d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.1A9.8 9.8 0 0112 5c5 0 9 4.5 10 7-.4 1-1.2 2.3-2.4 3.5M6.6 6.6C4.5 8 3 10 2 12c1 2.5 5 7 10 7 1.6 0 3.1-.4 4.4-1.1" />
            ) : (
              <>
                <path d="M2 12c1-2.5 5-7 10-7s9 4.5 10 7c-1 2.5-5 7-10 7S3 14.5 2 12z" />
                <circle cx="12" cy="12" r="3" />
              </>
            )}
          </svg>
        </button>
      </div>
      {caps && (
        <p id={`${input.id}-caps`} className="mb-2 pl-1 text-sm font-medium text-warning">
          Caps Lock is on.
        </p>
      )}
    </>
  );
}

export function DoorButton({ busy, disabled, children }: { busy: boolean; disabled: boolean; children: ReactNode }) {
  return (
    <button type="submit" disabled={disabled || busy} data-busy={busy || undefined} className={css.go}>
      {busy ? "Signing in" : children}
    </button>
  );
}

export function DoorFoot({ children }: { children: ReactNode }) {
  return <p className={css.foot}>{children}</p>;
}
