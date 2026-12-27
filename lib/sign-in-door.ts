"use client";

import { useSyncExternalStore } from "react";
import type { AuthContextValue } from "@/lib/auth-core";

/**
 * Who shows the sign in form, and when.
 *
 * The form (components/auth/SignInGate.tsx) is part of the page the server sends, so
 * it is there to type in at once. The portal's code (Supabase, the data store)
 * arrives behind it and says so here; nothing heavy is imported by this file.
 */
export type DoorSide = "student" | "teacher";

/** /login for students; any console address, while signed out, for Hamza and staff. */
export function doorSide(path: string): DoorSide | null {
  if (path === "/login") return "student";
  return path === "/admin" || path.startsWith("/admin/") ? "teacher" : null;
}

export type DoorAuth = Pick<AuthContextValue, "session" | "initializing" | "loadFailed" | "retryLoad" | "loginStudent" | "loginAdmin"> & {
  /** Where this console sign in starts: Today, or a staff member's own first page. */
  home: string;
};

let auth: DoorAuth | null = null;
let busy = false;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** The portal says who is signed in (PortalProviders). */
export function publishAuth(next: DoorAuth | null) {
  auth = next;
  tell();
}

/** True from the tap on Sign in until the portal behind the door is ready. */
export function setDoorBusy(on: boolean) {
  if (busy === on) return;
  busy = on;
  tell();
}

export const doorAuth = () => auth;
export const useDoorAuth = () => useSyncExternalStore(subscribe, doorAuth, () => null);
export const useDoorBusy = () => useSyncExternalStore(subscribe, () => busy, () => false);

/** The portal's auth, as soon as its code is here. Rejects like a lost connection if it never comes. */
export function whenAuth(ms = 20_000): Promise<DoorAuth> {
  if (auth) return Promise.resolve(auth);
  return new Promise((ok, no) => {
    const stop = subscribe(() => {
      if (!auth) return;
      stop();
      clearTimeout(t);
      ok(auth);
    });
    const t = setTimeout(() => {
      stop();
      no(new Error("network"));
    }, ms);
  });
}

/** Where Supabase keeps this device's sign in (its own default name). */
const SAVED_KEY = `sb-${(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/^https?:\/\//, "").split(/[.:/]/)[0]}-auth-token`;
function savedSignIn(): boolean {
  try {
    return !!localStorage.getItem(SAVED_KEY);
  } catch {
    return false;
  }
}

function doorUp(side: DoorSide | null): boolean {
  if (!side) return false;
  if (busy) return true;
  // Not known yet: someone who signed in here before is on their way in, anyone else gets the form.
  if (!auth || auth.initializing) return !savedSignIn();
  return side === "teacher" ? auth.session?.role !== "admin" : !auth.session;
}

/**
 * Is the sign in form on screen? `null` in the server's page, which holds both the form
 * and the loading screen: BEFORE_PAINT and two rules in globals.css show the right one.
 */
export function useDoorUp(side: DoorSide | null): boolean | null {
  return useSyncExternalStore(subscribe, () => doorUp(side), () => (side ? null : false));
}

/**
 * Runs in the server's page before it is painted: marks a device that is signed in, and
 * keeps a very early Sign in for the form to finish (and out of the address bar).
 */
export const BEFORE_PAINT = `try{if(localStorage.getItem(${JSON.stringify(SAVED_KEY)}))document.documentElement.dataset.saved="1"}catch(e){}document.addEventListener("submit",function(e){if(!window.__htDoor){e.preventDefault();window.__htDoorSent=1}},true)`;

declare global {
  interface Window {
    /** The sign in form is live. */
    __htDoor?: 1;
    /** Sign in was tapped before it was. */
    __htDoorSent?: 1;
  }
}
