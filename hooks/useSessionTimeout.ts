"use client";

import { useEffect, useLayoutEffect, useRef } from "react";

const ACTIVITY_EVENTS = ["mousedown", "keydown", "scroll", "touchstart", "pointermove"] as const;

/** Where every teacher page on this device, the whiteboard included, notes when it was last used. */
export const TEACHER_TOUCH = "ht_teacher_touch";

/** Notes the use of this page under `key`, at most once every 20 seconds. */
function stamp(key: string) {
  try {
    const now = Date.now();
    if (now - Number(localStorage.getItem(key) ?? 0) > 20_000) localStorage.setItem(key, String(now));
  } catch {}
}

/** Marks <html> as a teacher page while one is open (app/globals.css: room for the app's tab bar). */
export function useTeacherPage(active: boolean) {
  useLayoutEffect(() => {
    if (!active) return;
    document.documentElement.setAttribute("data-teacher", "");
    return () => document.documentElement.removeAttribute("data-teacher");
  }, [active]);
}

/** For a page outside the console (the whiteboard): using it keeps the console signed in. */
export function useTeacherTouch(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const on = () => stamp(TEACHER_TOUCH);
    on();
    const events = ["pointerdown", "keydown", "wheel"] as const;
    events.forEach((e) => window.addEventListener(e, on, { passive: true, capture: true }));
    return () => events.forEach((e) => window.removeEventListener(e, on, { capture: true }));
  }, [active]);
}

/**
 * Fires onTimeout after `timeoutMs` of no user activity. Used for the admin's
 * idle session timeout (3 hours, set in the admin layout). Any tracked
 * interaction resets the clock. With `sharedKey`, so does use of any other page
 * on this device that notes itself under the same key.
 */
export function useSessionTimeout(
  onTimeout: () => void,
  timeoutMs: number,
  active: boolean,
  sharedKey?: string,
) {
  // Keep the latest callback without re-arming the timer on every render.
  // Assigned in an effect, not during render (refs must not be written mid-render).
  const onTimeoutRef = useRef(onTimeout);
  useEffect(() => {
    onTimeoutRef.current = onTimeout;
  }, [onTimeout]);

  useEffect(() => {
    if (!active) return;
    // Time's up here: if another page was used since, wait out what is left from that moment instead.
    const due = () => {
      let last = 0;
      try {
        last = sharedKey ? Number(localStorage.getItem(sharedKey) ?? 0) : 0;
      } catch {}
      const left = last + timeoutMs - Date.now();
      if (left > 0 && left <= timeoutMs) timer = window.setTimeout(due, left);
      else onTimeoutRef.current();
    };
    let timer = window.setTimeout(due, timeoutMs);
    const reset = () => {
      if (sharedKey) stamp(sharedKey);
      window.clearTimeout(timer);
      timer = window.setTimeout(due, timeoutMs);
    };
    ACTIVITY_EVENTS.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    return () => {
      window.clearTimeout(timer);
      ACTIVITY_EVENTS.forEach((e) => window.removeEventListener(e, reset));
    };
  }, [timeoutMs, active, sharedKey]);
}
