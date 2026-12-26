import type { Profile } from "@/lib/profile";

/**
 * Where a student is in a recording, and which parts of it they have really
 * watched. The class is cut into 60 equal pieces; a piece counts once playback
 * runs through its middle, so skipping over it doesn't. Kept on this device
 * (every few seconds) and, for the newest few, on the account, so a class
 * started on the phone carries on from the laptop.
 */
export interface Place {
  /** Seconds into the video. */
  s: number;
  /** Length of the video in seconds. */
  d: number;
  /** Which of the 60 pieces were watched. */
  c: boolean[];
  /** When this was saved (ms). */
  at: number;
}

export const PIECES = 60;
/** Recordings stay open two days, so only the newest few are worth carrying between devices (the account copy travels with every sign-in: keep it small). */
const ON_ACCOUNT = 6;
const ON_DEVICE = 30;
const DEVICE_KEY = "ht-place-v1";

export const newPlace = (d: number): Place => ({ s: 0, d, c: Array(PIECES).fill(false), at: 0 });

/** "872,2130,ffc0..., time in minutes": short, because it is saved often. */
export function packPlace(p: Place): string {
  let hex = "";
  for (let i = 0; i < PIECES; i += 4) hex += ((p.c[i] ? 8 : 0) + (p.c[i + 1] ? 4 : 0) + (p.c[i + 2] ? 2 : 0) + (p.c[i + 3] ? 1 : 0)).toString(16);
  return [Math.round(p.s), Math.round(p.d), hex, Math.round(p.at / 60_000)].join(",");
}
export function readPlace(v: unknown): Place | null {
  if (typeof v !== "string") return null;
  const [s, d, hex, at] = v.split(",");
  const n = [s, d, at].map(Number);
  if (n.some((x) => !Number.isFinite(x) || x < 0) || !n[1] || !/^[0-9a-f]{15}$/.test(hex ?? "")) return null;
  const c = [...hex].flatMap((h) => [8, 4, 2, 1].map((b) => (parseInt(h, 16) & b) > 0));
  return { s: Math.min(n[0], n[1]), d: n[1], c, at: n[2] * 60_000 };
}

/** Playback ran from `from` to `to` without a jump: tick the pieces whose middle it passed. Returns the same list when nothing changed. */
export function markWatched(c: boolean[], d: number, from: number, to: number): boolean[] {
  if (!(d > 0) || to <= from) return c;
  const len = d / PIECES;
  let out = c;
  for (let i = Math.max(0, Math.floor(from / len) - 1); i < PIECES && i * len <= to; i++) {
    const mid = (i + 0.5) * len;
    if (mid > from && mid <= to && !out[i]) {
      if (out === c) out = [...c];
      out[i] = true;
    }
  }
  return out;
}

export const watchedShare = (p: Pick<Place, "c">) => p.c.filter(Boolean).length / PIECES;
/** Nine tenths is the whole class: nobody needs the goodbyes. */
export const isWatched = (p: Pick<Place, "c">) => watchedShare(p) >= 0.9;
/** Minutes of the class not watched yet. */
export const minutesLeft = (p: Place) => Math.max(1, Math.round(((1 - watchedShare(p)) * p.d) / 60));

/** Start of the first stretch they skipped (two pieces or more), or null. */
export function firstSkipped(p: Place): number | null {
  for (let i = 0; i < PIECES - 1; i++) if (!p.c[i] && !p.c[i + 1]) return Math.round((i * p.d) / PIECES);
  return null;
}

/** Where to begin: where they left off, unless that is the very start or the very end. */
export const startFrom = (p: Place | null) => (p && p.s > 20 && p.s < p.d - 20 ? p.s : 0);

// ---- Saving ----------------------------------------------------------------

type Packed = Record<string, string>;
const newest = (m: Packed, most: number): Packed =>
  Object.fromEntries(
    Object.entries(m)
      .filter(([, v]) => readPlace(v))
      .sort((a, b) => readPlace(b[1])!.at - readPlace(a[1])!.at)
      .slice(0, most),
  );

function onDevice(who: string): Packed {
  try {
    const all = JSON.parse(localStorage.getItem(DEVICE_KEY) ?? "{}") as Record<string, Packed>;
    return all && typeof all[who] === "object" ? all[who] : {};
  } catch {
    return {};
  }
}

export function savePlaceHere(who: string, key: string, p: Place) {
  try {
    localStorage.setItem(DEVICE_KEY, JSON.stringify({ [who]: newest({ ...onDevice(who), [key]: packPlace(p) }, ON_DEVICE) }));
  } catch {}
}

/** The account copy: the newest few only. */
export const placePatch =
  (key: string, p: Place) =>
  (cur: Profile): Partial<Profile> => ({ recAt: newest({ ...(cur.recAt ?? {}), [key]: packPlace(p) }, ON_ACCOUNT) });

/** Every place known for this student: this device's and the account's, whichever is newer for each class. */
export function placesOf(who: string, profile: Pick<Profile, "recAt">): Record<string, Place> {
  const out: Record<string, Place> = {};
  for (const m of [profile.recAt ?? {}, typeof window === "undefined" ? {} : onDevice(who)])
    for (const [k, v] of Object.entries(m)) {
      const p = readPlace(v);
      if (p && (!out[k] || p.at >= out[k].at)) out[k] = p;
    }
  return out;
}

/** "14:32", or "1:04:09" past the hour. */
export function clock(sec: number): string {
  const t = Math.max(0, Math.floor(sec));
  const two = (n: number) => String(n).padStart(2, "0");
  return t >= 3600 ? `${Math.floor(t / 3600)}:${two(Math.floor(t / 60) % 60)}:${two(t % 60)}` : `${Math.floor(t / 60)}:${two(t % 60)}`;
}
