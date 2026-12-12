"use client";

import { createClient, type RealtimeChannel } from "@supabase/supabase-js";
import type { Backdrop, BoardImage, Stroke, ThemeId, View } from "@/components/board/engine";
import type { BoardPage } from "@/components/board/storage";

/**
 * Live link between Hamza's tablet, his laptop, and the students watching.
 *
 * Uses Supabase Realtime "broadcast" (messages only, nothing stored in the
 * database). Without Supabase keys (local preview) it falls back to the
 * browser's BroadcastChannel, so two tabs on one computer still sync.
 *
 * Every change carries a number (`q`) that only goes up, so a message that
 * arrives late, twice, or out of order can never undo something newer: the
 * receiver keeps the newest word on each stroke (see Ledger).
 */

/** `pg`: the page a change belongs to, so one sent just as the page changes can't land on the next page. */
export type BoardMsg = (
  // stroke being drawn right now (`from`: only the points after this many; `k`: its place in the run of
  // previews for that stroke, so one that arrives late is left out instead of cutting the line short)
  | { t: "live"; s: Stroke; from?: number; k?: number }
  | { t: "add"; s: Stroke; q?: number }
  | { t: "del"; ids: string[]; q?: number }
  | { t: "set"; strokes: Stroke[]; images?: BoardImage[]; q?: number } // full board (join, repair)
  // The full board for a device that said what it holds ("hello" with `held`): each stroke it
  // already has goes as [where it is in that list, how many in a row] instead of the stroke
  // itself, so a long class costs a few kilobytes, not megabytes. `hid`: which ask this answers.
  // The asker puts the whole board back together and takes it as a "set". Older tabs ignore it.
  | { t: "setr"; strokes: Array<Stroke | [number, number]>; images?: BoardImage[]; q?: number; hid: string }
  | { t: "ready" } // the tablet has opened a page and read its board: the laptop asks for it now
  | { t: "img"; m: BoardImage; q?: number } // picture added, moved or resized
  | { t: "imgdel"; ids: string[]; q?: number }
  | { t: "clear"; q?: number } // everything off the board
  | { t: "batch"; ms: BoardMsg[] } // several changes that belong together, in order
  | { t: "theme"; v: ThemeId }
  | { t: "bg"; v: Backdrop; dark?: boolean } // the paper (plain, dots, lines, squared) and whether the board is dark: the other device follows
  | { t: "mag"; v: number } // (no longer sent: a laptop magnifier was tried and removed)
  | { t: "room" } // the laptop asks the tablet for "More room" (the tablet leads the view)
  | { t: "pt"; x: number; y: number } // where the tablet's pen hovers: shown as a pointer on the laptop
  | { t: "page"; p: BoardPage; q?: number } // switched to another page: the other device follows
  | { t: "pagedel"; id: string } // a page deleted: the other device lets it go too
  // What the device being moved by hand shows, for the other one to follow (two-way: whoever is
  // moving leads). `at`: the sender's clock (ms) so the follower can play the path back smoothly; `g`
  // and `by` (1 tablet, 0 laptop): which gesture this is, so the last one to start moving leads and
  // the tablet wins a tie; `end`: the last one of that gesture (at rest). Older tabs read only `v`.
  | { t: "view"; v: View; at?: number; g?: number; by?: 0 | 1; end?: 1 }
  // A group being dragged on the tablet, so the laptop sees it glide (no change to the board: the
  // move itself lands as a batch of "add"s, then a last "xf" with `done`). `d`: dx, dy, k, ax, ay;
  // `ids`/`imgs`: what is moving (in the first message, then once a second). An older tab ignores it.
  | { t: "xf"; id: string; ids?: string[]; imgs?: string[]; d?: [number, number, number, number, number]; done?: boolean }
  // Asking for the board. `have`: what the asker already holds, so only the difference comes back
  // (an older tab ignores it and sends the whole board). `q`: the asker's count, so a device opened
  // fresh catches up with it before it answers.
  // `held` (with `hid`, naming this ask): a fingerprint of every stroke the asker holds, in
  // order; the answer is then a "setr". An older tab ignores both and sends the whole board.
  | { t: "hello"; have?: Have; q?: number; held?: string[]; hid?: string }
  | { t: "rev"; n: number; last: string; d?: string; d2?: string; p?: BoardPage; v?: View; vg?: number; vb?: 0 | 1 } // heartbeat: item count, newest stroke, a fingerprint (`d2`: one that also knows where each thing is; older tabs ignore it), the page and the view (`vg`/`vb`: the view's gesture key), so the other side can self-check
) & { pg?: string };

/**
 * What a device already holds, sent with "hello": each stroke and picture by id with a short
 * fingerprint of its current form. `keep`: made on the asking device and maybe still on its way, so
 * the answer never takes them off.
 */
export type Have = { s: Array<[string, string]>; m: Array<[string, string]>; keep?: string[] };
const fnv = (str: string) => {
  let x = 2166136261;
  for (let i = 0; i < str.length; i++) x = Math.imul(x ^ str.charCodeAt(i), 16777619);
  return (x >>> 0).toString(36);
};
/** One stroke's fingerprint (from its packed copy, which both sides hold): the same things boardDigest looks at. */
export const strokeSig = (s: Stroke) => fnv(`${s.kind}|${s.pts.length}|${s.text ?? ""}|${s.color}${s.pts.length ? `|${Math.round(s.pts[0][0])}|${Math.round(s.pts[0][1])}` : ""}`);
/**
 * A stroke's whole fingerprint (everything about it, from its packed copy): two devices that
 * agree on it hold the very same stroke. Worked out once per stroke and remembered.
 */
const hashes = new WeakMap<Stroke, string>();
export function strokeHash(s: Stroke): string {
  let h = hashes.get(s);
  if (h) return h;
  const str = JSON.stringify(s);
  let a = 2166136261;
  let b = 0x9e3779b9;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    a = Math.imul(a ^ c, 16777619);
    b = Math.imul(b ^ c, 2246822519) + i;
  }
  h = `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`;
  hashes.set(s, h);
  return h;
}
export const imageSig = (m: BoardImage) => fnv(`${Math.round(m.x)}|${Math.round(m.y)}|${Math.round(m.w)}`);

/**
 * A short fingerprint of a board (which strokes and pictures, in their current form). `withPlace`:
 * also roughly where each stroke is (its first point, from the packed copy both sides hold), so a
 * move whose message went missing is noticed and put right. Sent as a second fingerprint beside the
 * first, which older tabs keep comparing as before.
 */
export function boardDigest(strokes: Stroke[], images: BoardImage[], withPlace = false): string {
  let h = 0;
  const mix = (str: string) => {
    let x = 2166136261;
    for (let i = 0; i < str.length; i++) x = Math.imul(x ^ str.charCodeAt(i), 16777619);
    h = (h + (x >>> 0)) >>> 0; // order does not matter
  };
  // No coordinates: they are rounded when sent, so the two sides could never agree exactly.
  for (const s of strokes) mix(`${s.id}|${s.kind}|${s.pts.length}|${s.text ?? ""}|${s.color}${withPlace && s.pts.length ? `|${Math.round(s.pts[0][0])}|${Math.round(s.pts[0][1])}` : ""}`);
  for (const m of images) mix(`${m.id}|${Math.round(m.x)}|${Math.round(m.y)}|${Math.round(m.w)}`);
  return `${strokes.length + images.length}.${h.toString(36)}`;
}

/**
 * Keeps changes in order across devices. Each change gets a number from a
 * clock that both devices keep ahead of anything they hear (a Lamport clock);
 * a change older than what a stroke already has is ignored.
 */
export class Ledger {
  private clock = 0;
  private floor = 0;
  private seen = new Map<string, number>();
  constructor(private tie: 0 | 1) {}

  /** A number for a change made here. */
  stamp(): number {
    this.clock++;
    return this.clock * 2 + this.tie;
  }
  /** Remember a change made here, so an older one arriving later is ignored. */
  mark(ids: string[], q: number) {
    for (const id of ids) this.seen.set(id, q);
  }
  /** Is this change from the other side newer than what we hold for that stroke? */
  fresh(id: string, q?: number): boolean {
    if (q === undefined) return true; // an older version of the site: no numbers
    this.clock = Math.max(this.clock, Math.floor(q / 2));
    if (q <= this.floor) return false;
    if ((this.seen.get(id) ?? 0) >= q) return false;
    this.seen.set(id, q);
    return true;
  }
  /** Has anything final been said about this stroke? (Then a late "live" preview is stale.) */
  known(id: string) {
    return this.seen.has(id);
  }
  /** A full board or a clear: everything numbered before it is already in it. */
  reset(q: number) {
    this.floor = Math.max(this.floor, q);
    this.seen.clear();
  }
  /**
   * The tablet's full board, taken as the truth on the laptop: start again from its number, even a
   * lower one. (A tablet opened fresh counts from zero; holding on to an older, higher number made
   * the laptop refuse everything the tablet wrote afterwards.)
   */
  adopt(q: number, keepNewer = false) {
    this.floor = q;
    // (`keepNewer`: changes numbered after that board overtook it on the way, and still count.)
    if (!keepNewer) this.seen.clear();
    else for (const [id, v] of this.seen) if (v <= q) this.seen.delete(id);
  }
  /** The count this device is at (sent with "hello"). */
  now(): number {
    return this.clock * 2 + this.tie;
  }
  /** The number of the last change heard about this stroke or picture (0: none). */
  at(id: string): number {
    return this.seen.get(id) ?? 0;
  }
  /** The number of the last full board or clear taken. */
  get base(): number {
    return this.floor;
  }
  hear(q?: number) {
    if (q !== undefined) this.clock = Math.max(this.clock, Math.floor(q / 2));
  }
}

/**
 * The room for the "Student link": worked out from the private room, never the
 * other way round, so having the link doesn't let anyone into Hamza's room.
 */
export function viewerRoom(room: string): string {
  let h1 = 0xdeadbeef ^ room.length;
  let h2 = 0x41c6ce57 ^ room.length;
  for (let i = 0; i < room.length; i++) {
    const c = room.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `v-${(h2 >>> 0).toString(16).padStart(8, "0")}${(h1 >>> 0).toString(16).padStart(8, "0")}`;
}

export interface BoardLink {
  send: (m: BoardMsg) => void;
  close: () => void;
}

/**
 * The live service drops any message over about 250 KB, and a full board (a
 * long class, pictures) is bigger than that: the laptop then never caught up.
 * Big messages go in pieces and are put back together on arrival.
 */
const PIECE = 60_000;
type Piece = { t: "part"; id: string; i: number; n: number; s: string };
function pieces(m: BoardMsg): Array<BoardMsg | Piece> {
  const text = JSON.stringify(m);
  count(m.t, text);
  if (text.length <= PIECE) return [m];
  const id = Math.random().toString(36).slice(2, 10);
  const n = Math.ceil(text.length / PIECE);
  return Array.from({ length: n }, (_, i) => ({ t: "part" as const, id, i, n, s: text.slice(i * PIECE, (i + 1) * PIECE) }));
}
function assembler(onMsg: (m: BoardMsg) => void) {
  const open = new Map<string, { got: string[]; left: number; at: number }>();
  return (p: BoardMsg | Piece) => {
    if (p.t !== "part") return deliver(p, onMsg);
    const now = Date.now();
    for (const [k, v] of open) if (now - v.at > 30_000) open.delete(k); // a piece never came: give up on it
    const a = open.get(p.id) ?? { got: new Array<string>(p.n), left: p.n, at: now };
    if (a.got[p.i] === undefined) {
      a.got[p.i] = p.s;
      a.left--;
    }
    a.at = now; // still arriving (a big board comes in over several seconds)
    open.set(p.id, a);
    if (a.left > 0) return;
    open.delete(p.id);
    try {
      deliver(JSON.parse(a.got.join("")) as BoardMsg, onMsg);
    } catch {}
  };
}

/** Hands a message (or each message in a batch, in order) to the board. */
function deliver(m: BoardMsg, onMsg: (m: BoardMsg) => void) {
  if (m.t === "batch") for (const x of m.ms) deliver(x, onMsg);
  else onMsg(m);
}

/** Previews and heartbeats: only worth sending while the link is up (the next one replaces them anyway). */
const PASSING = new Set<BoardMsg["t"]>(["live", "view", "pt", "xf", "rev", "mag"]);
/** A message of up to this many pieces goes at once; a bigger one (a full board) is fed out steadily. */
const BURST = 6;
const PACE_MS = 100;
const PER_PACE = 2;

/**
 * Sends messages over `raw`. A long class makes a full board of several megabytes: sent all at once,
 * that is a hundred or more messages in one go, which the live service answers by cutting the
 * connection (and each reconnect then asked for the whole board again). So a big message goes out
 * about 20 pieces a second, with the pen's small messages passing between them, and previews are
 * simply left out while the link is down instead of each becoming its own web request.
 */
/**
 * How much this device has sent since the page opened, by kind of message (for checking data use:
 * `__htBoardSent` in the browser console). Counting only; nothing is sent anywhere.
 */
const sent: Record<string, { n: number; bytes: number }> = {};
function count(t: string, text: string) {
  const c = (sent[t] ??= { n: 0, bytes: 0 });
  c.n++;
  c.bytes += text.length;
  if (typeof window !== "undefined") (window as unknown as { __htBoardSent?: typeof sent }).__htBoardSent = sent;
}

function sender(raw: (p: BoardMsg | Piece) => void, ready: () => boolean) {
  let line: Array<{ p: BoardMsg | Piece; set: boolean }> = [];
  let timer: ReturnType<typeof setInterval> | null = null;
  let last = 0;
  const stop = () => {
    if (timer) clearInterval(timer);
    timer = null;
  };
  const feed = () => {
    // (A tab in the background runs its timers about once a second: it sends more each time.)
    const now = Date.now();
    const n = Math.min(20, Math.max(PER_PACE, Math.round(((now - last) / PACE_MS) * PER_PACE)));
    last = now;
    for (const x of line.splice(0, n)) raw(x.p);
    if (!line.length) stop();
  };
  return {
    send(m: BoardMsg) {
      if (PASSING.has(m.t) && !ready()) return;
      const ps = pieces(m);
      if (ps.length <= BURST) {
        for (const p of ps) raw(p);
        return;
      }
      // A newer full board replaces one still waiting to go.
      const whole = m.t === "set" || m.t === "setr";
      if (whole) line = line.filter((x) => !x.set);
      for (const p of ps) line.push({ p, set: whole });
      if (!timer) {
        last = Date.now();
        timer = setInterval(feed, PACE_MS);
        feed();
      }
    },
    close: stop,
  };
}

/** Why a "hello" may be due: joining for the first time, back after a dropped connection, or back on this tab. */
export type HelloWhy = "join" | "rejoin" | "wake";
export interface BoardLinkOptions {
  /** Ask for the board on joining and on waking (viewers always do; both teacher devices too). */
  askOnJoin?: boolean;
  /**
   * After a dropped connection, what to send first: the laptop's own recent writing, so work done
   * while the Wi-Fi was down reaches the tablet.
   */
  beforeRejoin?: () => BoardMsg | null;
  /**
   * The "hello" for each occasion, or null for none (the board may check itself against the next
   * heartbeat instead, which costs nothing when it missed nothing). Without it: a plain "hello".
   */
  hello?: (why: HelloWhy) => BoardMsg | null;
}

export function connectBoard(
  room: string,
  role: "teacher" | "viewer",
  onMsg: (m: BoardMsg) => void,
  /** viewers watching, and how many OTHER teacher devices (tablet or laptop) are here. */
  onPeople?: (viewers: number, teachers: number) => void,
  { askOnJoin = role === "viewer", beforeRejoin, hello = () => ({ t: "hello" }) }: BoardLinkOptions = {},
): BoardLink {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const receive = assembler(onMsg);

  if (!url || !key) {
    // (Local preview: the same pieces and pacing as the live link, over the browser's own channel.)
    const bc = new BroadcastChannel(`ht-board-${room}`);
    bc.onmessage = (e) => receive(e.data as BoardMsg | Piece);
    onPeople?.(0, role === "viewer" ? 1 : 0);
    let open = true;
    const out = sender((p) => open && bc.postMessage(p), () => open);
    if (askOnJoin)
      setTimeout(() => {
        const m = hello("join");
        if (m) out.send(m);
      }, 0);
    return {
      send: out.send,
      close: () => {
        open = false;
        out.close();
        bc.close();
      },
    };
  }

  // The default lets a client send only 10 messages a second, and drawing sends more:
  // the ones over the limit were dropped, and a dropped "remove" left a doubled line.
  const sb = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    realtime: { params: { eventsPerSecond: 100 } },
  });
  const presenceKey = `${role}-${Math.random().toString(36).slice(2, 8)}`;
  let ch: RealtimeChannel | null = null;
  let closed = false;
  let retry: ReturnType<typeof setTimeout> | null = null;
  let joinedOnce = false;
  // How long to wait before joining again: longer each time it fails in a row (a link that keeps
  // dropping is not hammered), back to the start once it has held for a while.
  let wait = 1500;
  let steady: ReturnType<typeof setTimeout> | null = null;
  // Channels taken down on purpose: their closing must not start another rejoin.
  const dead = new WeakSet<RealtimeChannel>();
  const out = sender(
    (p) => void ch?.send({ type: "broadcast", event: "m", payload: p }),
    () => ch?.state === "joined",
  );

  // (Re)join the room. If the connection drops (Wi-Fi blip, laptop sleep),
  // join again by itself and catch up, so nothing is missed.
  const join = () => {
    if (closed) return;
    const c = sb.channel(`board:${room}`, { config: { broadcast: { self: false }, presence: { key: presenceKey } } });
    ch = c;
    c.on("broadcast", { event: "m" }, ({ payload }) => receive(payload as BoardMsg | Piece));
    c.on("presence", { event: "sync" }, () => {
      const keys = Object.keys(c.presenceState());
      onPeople?.(
        keys.filter((k) => k.startsWith("viewer")).length,
        keys.filter((k) => k.startsWith("teacher") && k !== presenceKey).length,
      );
    });
    c.subscribe((status) => {
      if (dead.has(c)) return;
      if (status === "SUBSCRIBED") {
        void c.track({ role });
        if (steady) clearTimeout(steady);
        steady = setTimeout(() => {
          steady = null;
          wait = 1500;
        }, 20_000);
        const again = joinedOnce;
        joinedOnce = true;
        if (again && beforeRejoin) {
          const mine = beforeRejoin();
          if (mine) out.send(mine);
        }
        if (askOnJoin) {
          const m = hello(again ? "rejoin" : "join");
          if (m) out.send(m);
        }
      } else if ((status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") && !closed) {
        // The link is down: nobody else is here as far as this device can tell.
        onPeople?.(0, 0);
        if (steady) clearTimeout(steady);
        steady = null;
        if (retry) return;
        retry = setTimeout(() => {
          retry = null;
          // Already replaced, or it got back in by itself meanwhile: leave it be. (Joining again on
          // top doubled every incoming message for the rest of the class.)
          if (c !== ch || c.state === "joined") return;
          // Fully gone first: joining straight away got the same broken channel back.
          dead.add(c);
          void sb.removeChannel(c).finally(join);
        }, wait);
        wait = Math.min(12_000, wait * 2);
      }
    });
  };
  join();

  // Coming back to the tab (laptop woke up): make sure we're still in sync.
  const onVisible = () => {
    if (document.visibilityState !== "visible" || !askOnJoin) return;
    const m = hello("wake");
    if (m) out.send(m);
  };
  document.addEventListener("visibilitychange", onVisible);

  return {
    send: out.send,
    close: () => {
      closed = true;
      if (retry) clearTimeout(retry);
      if (steady) clearTimeout(steady);
      out.close();
      document.removeEventListener("visibilitychange", onVisible);
      void sb.removeAllChannels();
    },
  };
}
