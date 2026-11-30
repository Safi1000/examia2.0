"use client";

import { useEffect, useState } from "react";
import { device, enablePush, pushStatus, type Device, type PushStatus } from "@/lib/push-client";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/ui";
import { Button } from "@/components/ui/Button";

/**
 * Welcome-flow step: turn on notifications, with the right steps for the
 * phone in the student's hand. iPhone only allows them once the portal is on
 * the home screen, so it walks them through that first.
 */
export function NotifyStep() {
  const [status, setStatus] = useState<PushStatus | "loading">("loading");
  const [dev, setDev] = useState<Device>("other");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    const check = () =>
      void pushStatus()
        .then((s) => {
          if (!alive) return;
          setDev(device());
          setStatus(s);
        })
        .catch(() => alive && setStatus("unsupported"));
    check();
    // "Then come back here": after allowing notifications in the browser's
    // settings, the step catches up by itself instead of still saying blocked.
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  async function turnOn() {
    setBusy(true);
    setFailed(false);
    try {
      setStatus(await enablePush());
    } catch {
      // Allowed, but this phone couldn't be saved (weak signal): say so, the button stays.
      setFailed(true);
      setStatus("off");
    } finally {
      setBusy(false);
    }
  }

  // A tile: it also sits inside Home's reminders card, so it is never a second card with its own border.
  const box = "rounded-tile bg-surface-2 p-5";
  if (status === "loading") return <div className={cn(box, "skeleton h-28")} />;

  if (status === "on")
    return (
      <div className={cn(box, "flex items-center gap-3")}>
        <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-success-soft text-success">
          <Icon.Check className="h-5 w-5" />
        </span>
        <p className="text-base font-semibold text-ink">Notifications are on for this phone.</p>
      </div>
    );

  if (status === "iphone")
    return (
      <div className={box}>
        <p className="text-base font-semibold text-ink">On iPhone, two quick steps first</p>
        <ol className="mt-4 space-y-3.5 text-base text-ink-2">
          {[
            <>
              Tap <ShareIcon /> <span className="font-semibold text-ink">Share</span> at the bottom of Safari.
            </>,
            <>
              Scroll down and tap <span className="font-semibold text-ink">Add to Home Screen</span>, then <span className="font-semibold text-ink">Add</span>.
            </>,
            <>
              Open <span className="font-semibold text-ink">Hamza Teaches</span> from your home screen and sign in. You&apos;ll be asked about notifications there.
            </>,
          ].map((t, i) => (
            <li key={i} className="flex gap-3">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border-strong text-xs font-bold text-ink tabular-nums">{i + 1}</span>
              <span className="pt-0.5">{t}</span>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-sm text-ink-3">Using Chrome on iPhone? Open this page in Safari for these steps.</p>
      </div>
    );

  if (status === "blocked")
    return (
      <div className={box}>
        <p className="text-base font-semibold text-ink">Notifications are blocked</p>
        <p className="mt-1.5 text-base text-ink-2">
          {dev === "android"
            ? "Tap the icon to the left of the address, then Permissions, then Notifications, then Allow. Then come back here."
            : "Allow notifications for this site in your browser settings, then come back here."}
        </p>
      </div>
    );

  if (status === "unsupported" || status === "notReady")
    return (
      <div className={box}>
        <p className="text-base text-ink-2">
          {status === "notReady" ? "Notifications are coming soon." : "This browser can't show notifications. On Android, use Chrome. On iPhone, use Safari."}
        </p>
      </div>
    );

  return (
    <div className={box}>
      {/* Outlined: in the welcome the gold button is Next, below. */}
      <Button variant="secondary" size="lg" fullWidth onClick={() => void turnOn()} disabled={busy}>
        {busy ? "One moment…" : "Turn on notifications"}
      </Button>
      {failed ? (
        <p role="alert" className="mt-3 text-center text-sm font-medium text-error">Couldn&apos;t turn them on. Check your internet and try again.</p>
      ) : (
        <p className="mt-3 text-center text-sm text-ink-3">Your phone will ask you to allow them. Tap Allow.</p>
      )}
      {dev === "android" && (
        <p className="mt-4 text-sm text-ink-3">
          Tip: tap ⋮ in Chrome, then <span className="font-semibold text-ink-2">Add to Home screen</span>, so the portal opens like an app.
        </p>
      )}
    </div>
  );
}

function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" className="inline h-4 w-4 -translate-y-0.5 text-info" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
    </svg>
  );
}
