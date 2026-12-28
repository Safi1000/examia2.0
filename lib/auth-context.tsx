"use client";

import { DEFAULT_ACCESS, cleanAccess } from "@/lib/staff-areas";
import type { Profile } from "@/lib/profile";
import { recordFocusOn } from "@/lib/focus";
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import type { Session } from "@/types";
import { freshUser, supabase } from "@/lib/supabase";
import { readSnapshot } from "@/lib/data/snapshot";
import { getStore } from "@/lib/data/store";
import { studentEmail } from "@/lib/config";
import { AuthContext, type AuthContextValue } from "@/lib/auth-core";
import { DEMO, DEMO_STUDENT_ID, demoRole, setDemoRole, type DemoRole } from "@/lib/demo";
import { inApp, signOutOfApp } from "@/lib/in-app";
import {
  DEFAULT_THEME_ID,
  loadLastThemeId,
  loadThemeId,
  saveThemeId,
  themeUserKey,
} from "@/lib/theme";

const DEMO_PROFILE_KEY = "ht_demo_profile";

/** Study blocks waiting for the account to confirm them (see recordFocus). */
const FOCUS_OUTBOX_KEY = "ht_focus_outbox";
type FocusEntry = { id: string; owner: string; m: number; subject: string; began: number; at: number };
const readOutbox = (): FocusEntry[] => {
  try {
    const l = JSON.parse(localStorage.getItem(FOCUS_OUTBOX_KEY) ?? "[]");
    return Array.isArray(l) ? (l as FocusEntry[]) : [];
  } catch {
    return [];
  }
};
const writeOutbox = (l: FocusEntry[]) => {
  try {
    if (l.length) localStorage.setItem(FOCUS_OUTBOX_KEY, JSON.stringify(l));
    else localStorage.removeItem(FOCUS_OUTBOX_KEY);
  } catch {}
};
const dropFromOutbox = (id: string) => writeOutbox(readOutbox().filter((e) => e.id !== id));
/** Adds a block once: a block already on the account (its id in focusSent) adds nothing. */
const focusPatch = (e: FocusEntry) => (latest: Profile): Partial<Profile> =>
  latest.focusSent?.includes(e.id)
    ? {}
    : { focus: recordFocusOn(latest.focus, e.m, e.subject, e.began, e.at), focusSent: [...(latest.focusSent ?? []), e.id].slice(-40) };

/** Resolve a Supabase user into the app's session shape (role + studentId). */
async function resolveSession(user: User): Promise<Session> {
  const isAdmin = (user.app_metadata as Record<string, unknown>)?.role === "admin";
  if (isAdmin) {
    const meta = user.app_metadata as { staff?: string; name?: string; access?: unknown };
    return meta.staff === "ta" ? { role: "admin", staff: "ta", staffName: typeof meta.name === "string" ? meta.name : "", staffAccess: cleanAccess(meta.access) } : { role: "admin" };
  }
  // A weak signal at sign-in shouldn't look like "no account": try a few times.
  for (let attempt = 0; ; attempt++) {
    const { data, error } = await supabase().from("students").select("id").eq("user_id", user.id).maybeSingle();
    if (!error) return { role: "student", studentId: (data?.id as string) ?? undefined };
    if (attempt >= 2) throw new Error(error.message);
    await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
  }
}

const sameProfile = (a: Profile, b: Profile) => JSON.stringify(a) === JSON.stringify(b);
/** Same person with the same reach: role, student, and for staff their name and switched on parts. */
const sameSession = (a: Session, b: Session) =>
  a.role === b.role && a.studentId === b.studentId && a.staff === b.staff && (a.staffName ?? "") === (b.staffName ?? "") && (a.staffAccess ?? []).join() === (b.staffAccess ?? []).join();
const isStaffUser = (user: User) => {
  const m = user.app_metadata as { role?: string; staff?: string } | undefined;
  return m?.role === "admin" && m.staff === "ta";
};

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [themeId, setThemeId] = useState<string>(() => loadLastThemeId());
  const [profile, setProfile] = useState<Profile>({});
  const currentUserId = useRef<string | null>(null);
  const [failedUser, setFailedUser] = useState<User | null>(null);
  /** Changes that couldn't be saved yet (offline); retried when the student is back. */
  type Patch = Partial<Profile> | ((latest: Profile) => Partial<Profile>);
  const unsaved = useRef<Array<{ patch: Patch; onSaved?: () => void }>>([]);

  /**
   * Bring up a session: resolve role, hydrate the data cache, publish. Idempotent
   * per user — the synchronous guard+set runs atomically, so whichever of login
   * or the auth listener reaches it first wins and the other no-ops. Safe to call
   * from login (outside the auth lock) but NEVER directly inside onAuthStateChange.
   */
  /** Loads the signed-in user's portal. Returns false if it couldn't. */
  const establish = useCallback(async (user: User): Promise<boolean> => {
    if (currentUserId.current === user.id) return true;
    currentUserId.current = user.id;
    setFailedUser(null);
    setInitializing(true);
    const store = getStore();
    // Role is known from the sign-in itself; load the portal while the
    // student record is looked up, instead of one after the other.
    store.setAudience((user.app_metadata as Record<string, unknown>)?.role === "admin" ? "admin" : "student");
    // Known from the sign-in itself, before anything is read or shown.
    store.setStaff(isStaffUser(user));
    const applyPrefs = (next: Session) => {
      // Server-stored preference is the source of truth; fall back to this
      // device's last choice, then default. Sync the local cache either way.
      setProfile(((user.user_metadata as Record<string, unknown>)?.profile as Profile) ?? {});
      const serverTheme = (user.user_metadata as Record<string, unknown>)?.theme as string | undefined;
      const tid = serverTheme || loadThemeId(themeUserKey(next)) || DEFAULT_THEME_ID;
      setThemeId(tid);
      saveThemeId(themeUserKey(next), tid);
    };
    // Open instantly from the copy saved on this device last time, then
    // swap in fresh data when it arrives (lib/data/snapshot.ts).
    const snap = await readSnapshot(user.id).catch(() => null);
    // A staff member's saved copy must say so; one that doesn't is not used.
    const usable = snap && (!isStaffUser(user) || snap.session.staff === "ta") ? snap : null;
    if (usable && currentUserId.current === user.id) {
      store.restore(usable);
      // Who a console sign-in is (Hamza or staff, and which parts) always comes from the sign-in itself, never the saved copy.
      const shown = (user.app_metadata as Record<string, unknown>)?.role === "admin" ? await resolveSession(user) : (usable.session as Session);
      setSession(shown);
      applyPrefs(shown);
      setInitializing(false);
    }
    try {
      const [next] = await Promise.all([resolveSession(user), store.load()]);
      if (currentUserId.current !== user.id) return false; // signed out meanwhile
      // The fresh answer always wins; the saved one is kept only when nothing differs.
      setSession((cur) => (cur && sameSession(cur, next) ? cur : next));
      if (!usable) applyPrefs(next);
      store.setOwner(user.id, { role: next.role, studentId: next.studentId, staff: next.staff, staffName: next.staffName, staffAccess: next.staffAccess });
    } catch (e) {
      console.error("auth establish failed", e);
      // Already showing the saved copy: stay on it quietly and catch up later.
      if (usable) {
        store.softRefresh(15_000);
        return true;
      }
      currentUserId.current = null; // so trying again actually retries
      setFailedUser(user);
      return false;
    } finally {
      setInitializing(false);
    }
    return true;
  }, []);

  /** Preview-only sign-in as a sample student or the admin (lib/demo.ts). */
  const establishDemo = useCallback(async (role: DemoRole) => {
    setDemoRole(role);
    // Preview only: ?ta=1 shows the console as the teaching assistant sees it (?ta=0 goes back).
    let ta = false;
    try {
      const q = new URLSearchParams(window.location.search).get("ta");
      if (q === "1" || q === "0") localStorage.setItem("ht_demo_ta", q);
      ta = localStorage.getItem("ht_demo_ta") === "1";
    } catch {}
    getStore().setStaff(role === "admin" && ta);
    await getStore().load();
    setSession(role === "admin" ? (ta ? { role: "admin", staff: "ta", staffName: "Assistant", staffAccess: [...DEFAULT_ACCESS] } : { role: "admin" }) : { role: "student", studentId: DEMO_STUDENT_ID });
    try {
      setProfile(JSON.parse(localStorage.getItem(DEMO_PROFILE_KEY) ?? "{}") as Profile);
    } catch {}
    setInitializing(false);
  }, []);

  useEffect(() => {
    if (DEMO) {
      // Deferred like the real bootstrap below, so no setState runs in the effect body.
      const t = setTimeout(() => {
        const role = demoRole();
        if (role) void establishDemo(role);
        else setInitializing(false);
      }, 0);
      return () => clearTimeout(t);
    }
    let active = true;
    const sb = supabase();

    // onAuthStateChange fires once on subscribe with the current session, so it
    // doubles as our initial bootstrap. We must NOT await Supabase calls inside
    // this callback (it runs under an auth lock and would deadlock), so establish
    // is deferred to a macrotask outside the callback.
    const { data: sub } = sb.auth.onAuthStateChange((_event, sess) => {
      if (!active) return;
      if (!sess?.user) {
        currentUserId.current = null;
        // Whatever the last person hadn't saved must never land on the next account.
        unsaved.current = [];
        getStore().reset();
        setSession(null);
        setInitializing(false);
        return;
      }
      if (sess.user.id === currentUserId.current) return; // ignore token-refresh churn
      setTimeout(() => {
        if (active) void establish(sess.user);
      }, 0);
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [establish, establishDemo]);

  const loginStudent = useCallback(
    async (username: string, password: string) => {
      if (DEMO) {
        await establishDemo("student");
        return true;
      }
      const { data, error } = await supabase().auth.signInWithPassword({
        email: studentEmail(username),
        password,
      });
      // No internet is not a wrong password: never count it towards the lockout.
      if (error && (error.status === 0 || /fetch|network/i.test(error.message))) throw new Error("network");
      if (error || !data.user) return false;
      // Fully ready before the caller navigates. A right password whose portal
      // then fails to load is not a wrong password: tell the page apart.
      if (!(await establish(data.user))) throw new Error("portal-load-failed");
      return true;
    },
    [establish, establishDemo],
  );

  const loginAdmin = useCallback(
    async (email: string, password: string) => {
      if (DEMO) {
        await establishDemo("admin");
        return true;
      }
      const { data, error } = await supabase().auth.signInWithPassword({ email, password });
      // No internet is not a wrong password: never count it towards the lockout.
      if (error && (error.status === 0 || /fetch|network/i.test(error.message))) throw new Error("network");
      if (error || !data.user) return false;
      if ((data.user.app_metadata as Record<string, unknown>)?.role !== "admin") {
        await supabase().auth.signOut({ scope: "local" });
        return false;
      }
      // A right password whose console then fails to load is not a wrong password.
      if (!(await establish(data.user))) throw new Error("portal-load-failed");
      return true;
    },
    [establish, establishDemo],
  );

  const logout = useCallback(() => {
    if (DEMO) setDemoRole(null);
    // Signing out of a shared phone stops this student's notifications on it.
    void (async () => {
      // Inside the phone app, the app signs out (this device, every open page). An older app isn't asked: it does as before.
      if (signOutOfApp()) return;
      // The phone app has no service worker: it handles its own device on sign-out.
      if (!inApp())
        try {
          const reg = await navigator.serviceWorker?.getRegistration("/sw.js");
          const sub = await reg?.pushManager.getSubscription();
          if (sub) {
            await supabase().from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
            await sub.unsubscribe();
          }
        } catch {}
      // This device only: the same account stays signed in on their other phone or laptop.
      await supabase().auth.signOut({ scope: "local" });
    })(); // onAuthStateChange clears session + cache
    currentUserId.current = null;
    // On a shared phone, the last student's unsaved changes must not follow the next one in.
    unsaved.current = [];
    getStore().reset();
    setSession(null);
    setThemeId(DEFAULT_THEME_ID);
    setProfile({});
  }, []);

  /**
   * Save part of the student's profile. Shows at once, then saves one change
   * at a time on top of the latest copy on their account, so a phone and a
   * laptop never undo each other.
   */
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  const updateProfile = useCallback((patch: Patch, local = true, onSaved?: () => void) => {
    const apply = (base: Profile) => ({ ...base, ...(typeof patch === "function" ? patch(base) : patch) });
    if (local) setProfile((cur) => apply(cur));
    // Whose change this is. If someone else is signed in by the time it is
    // sent (or nobody), it is dropped rather than written to the wrong account.
    const owner = currentUserId.current;
    saving.current = saving.current.then(async () => {
      if (DEMO) {
        let base: Profile = {};
        try {
          base = JSON.parse(localStorage.getItem(DEMO_PROFILE_KEY) ?? "{}") as Profile;
        } catch {}
        const next = apply(base);
        try {
          localStorage.setItem(DEMO_PROFILE_KEY, JSON.stringify(next));
        } catch {}
        onSaved?.();
        return;
      }
      if (!owner || currentUserId.current !== owner) return;
      try {
        const { data, error: readError } = await supabase().auth.getUser();
        // The saved profile couldn't be read (weak signal): wait and retry.
        // Carrying on would treat it as empty and save this one change over
        // everything else (targets, study history, settings).
        if (readError || !data.user) throw readError ?? new Error("profile not read");
        if (data.user.id !== owner || currentUserId.current !== owner) return;
        const latest = ((data.user.user_metadata as Record<string, unknown> | undefined)?.profile as Profile) ?? {};
        const next = apply(latest);
        const { data: saved, error } = await supabase().auth.updateUser({ data: { profile: next } });
        if (error) throw error;
        onSaved?.();
        if (currentUserId.current !== owner) return;
        const fresh = ((saved.user?.user_metadata as Record<string, unknown> | undefined)?.profile as Profile) ?? next;
        if (!unsaved.current.length) setProfile((cur) => (sameProfile(cur, fresh) ? cur : fresh));
      } catch (e) {
        console.error("[profile] save", e);
        if (currentUserId.current === owner) unsaved.current.push({ patch, onSaved });
      }
    });
  }, []);

  /** Send any changes that failed to save (study minutes, settings). */
  const retryUnsaved = useCallback(() => {
    const queue = unsaved.current;
    if (!queue.length) return false;
    unsaved.current = [];
    for (const q of queue) updateProfile(q.patch, false, q.onSaved);
    return true;
  }, [updateProfile]);

  const recordFocus = useCallback(
    (m: number, subject: string, began: number, at: number) => {
      const owner = currentUserId.current;
      if (DEMO || !owner) return updateProfile((latest) => ({ focus: recordFocusOn(latest.focus, m, subject, began, at) }));
      const e: FocusEntry = { id: `${at.toString(36)}${Math.random().toString(36).slice(2, 7)}`, owner, m, subject, began, at };
      writeOutbox([...readOutbox(), e]);
      updateProfile(focusPatch(e), true, () => dropFromOutbox(e.id));
    },
    [updateProfile],
  );

  // Study minutes left on this phone by an earlier visit (the app was closed
  // before the save went through): send them now. Each block is added once.
  const studentId = session?.role === "student" ? session.studentId : null;
  useEffect(() => {
    if (DEMO || !studentId) return;
    const me = currentUserId.current;
    if (!me) return;
    for (const e of readOutbox()) if (e.owner === me) updateProfile(focusPatch(e), true, () => dropFromOutbox(e.id));
  }, [studentId, updateProfile]);

  // Coming back to the tab: pick up changes made on another device.
  useEffect(() => {
    if (DEMO || session?.role !== "student") return;
    const onVis = () => {
      if (document.visibilityState !== "visible") return;
      // Unsaved changes on this phone go up first; the server copy would be older.
      if (retryUnsaved()) return;
      void freshUser()
        .then(({ data }) => {
          const p = (data.user?.user_metadata as Record<string, unknown> | undefined)?.profile as Profile | undefined;
          // Only redraw when something actually changed on another device.
          if (p && !unsaved.current.length) setProfile((cur) => (sameProfile(cur, p) ? cur : p));
        })
        .catch(() => {});
    };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("online", retryUnsaved);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("online", retryUnsaved);
    };
  }, [session?.role, retryUnsaved]);

  // A staff member's switches, and whether Hamza paused or removed them, are
  // checked again whenever they come back to the tab and every few minutes,
  // so a change in Settings applies in minutes, not at their next sign-in.
  const isStaff = session?.role === "admin" && session.staff === "ta";
  useEffect(() => {
    if (DEMO || !isStaff) return;
    let busy = false;
    const check = async () => {
      if (busy || document.visibilityState !== "visible") return;
      busy = true;
      try {
        const { data } = await supabase().auth.getSession();
        const token = data.session?.access_token;
        const me = currentUserId.current;
        if (!token || !me) return;
        const res = await fetch("/api/admin/staff?me=1", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
        if (currentUserId.current !== me) return;
        // Paused or removed: this device signs out now. (A weak signal is not a no.)
        if (res.status === 403) return logout();
        if (!res.ok) return;
        const fresh = (await res.json()) as { name?: string; access?: unknown };
        const next: Session = { role: "admin", staff: "ta", staffName: typeof fresh.name === "string" ? fresh.name : "", staffAccess: cleanAccess(fresh.access) };
        setSession((cur) => (cur && !sameSession(cur, next) ? next : cur));
        getStore().setOwner(me, { role: "admin", staff: "ta", staffName: next.staffName, staffAccess: next.staffAccess });
      } catch {
        // Offline: nothing changes; the next check tries again.
      } finally {
        busy = false;
      }
    };
    const timer = setInterval(() => void check(), 4 * 60_000);
    const onVis = () => void check();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("focus", onVis);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("focus", onVis);
    };
  }, [isStaff, logout]);

  const retryLoad = useCallback(() => {
    if (failedUser) void establish(failedUser);
    else if (typeof window !== "undefined") window.location.reload();
  }, [failedUser, establish]);

  /** Persist the accent choice for this user: state + local cache + server. */
  const setTheme = useCallback(
    (id: string) => {
      setThemeId(id);
      saveThemeId(themeUserKey(session), id);
      void supabase().auth.updateUser({ data: { theme: id } });
    },
    [session],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      initializing,
      loadFailed: !!failedUser && !session,
      retryLoad,
      loginStudent,
      loginAdmin,
      logout,
      isRole: (role) => session?.role === role,
      themeId,
      setTheme,
      profile,
      updateProfile,
      recordFocus,
    }),
    [session, initializing, failedUser, retryLoad, loginStudent, loginAdmin, logout, themeId, setTheme, profile, updateProfile, recordFocus],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** For surfaces that may render outside AuthProvider (the public pages). */
export { useOptionalAuth } from "@/lib/auth-core";

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
