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
  | { t: "bg"; v: Backdrop; dark?: boolean; season?: boolean } // the paper (plain, dots, lines, squared) and whether the board is dark: the other device follows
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
  | { t: "hello"; have?: Have; q?: number; held?: string[]; hid?: string; viewer?: 1 } // viewer: the class window or a student asking
  | { t: "rev"; at?: number; n: number; last: string; d?: string; d2?: string; p?: BoardPage; v?: View; vg?: number; vb?: 0 | 1 } // heartbeat: item count, newest stroke, a fingerprint (`d2`: one that also knows where each thing is; older tabs ignore it), the page and the view (`vg`/`vb`: the view's gesture key), so the other side can self-check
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

export type LinkMode = "cloud" | "supabase" | "local" | "offline";
export interface LinkStatus {
  mode: LinkMode;
  up: boolean;
}

export interface BoardLink {
  send: (m: BoardMsg) => void;
  close: () => void;
  /** Use the Cloudflare relay (true) or only the Supabase link (false). Remembered on this device. */
  setRelay?: (on: boolean) => void;
  /** Wake any disconnected pipe right away (e.g. from a manual "Sync now" tap). */
  reconnect?: () => void;
}

/** This device's choice of live link (the switch in the board's paper menu). */
const RELAY_PREF = "ht-board-relay";
export function relayChosen(): boolean {
  try {
    return localStorage.getItem(RELAY_PREF) !== "off";
  } catch {
    return true;
  }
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

function sender(getPipe: () => Pipe | null, ready: () => boolean) {
  let line: Array<{ p: BoardMsg | Piece; set: boolean; pin: Pipe | null }> = [];
  let timer: ReturnType<typeof setInterval> | null = null;
  let last = 0;
  const stop = () => {
    if (timer) clearInterval(timer);
    timer = null;
  };
  const sendPiece = (p: BoardMsg | Piece, pin: Pipe | null) => {
    // Keep all pieces of one chunked message on the same pipe while it stays up, so a route switch
    // mid-transfer never splits pieces across Cloudflare and Supabase.
    const pipe = pin?.up() ? pin : getPipe();
    pipe?.send(p);
  };
  const feed = () => {
    // (A tab in the background runs its timers about once a second: it sends more each time.)
    const now = Date.now();
    const n = Math.min(20, Math.max(PER_PACE, Math.round(((now - last) / PACE_MS) * PER_PACE)));
    last = now;
    for (const x of line.splice(0, n)) sendPiece(x.p, x.pin);
    if (!line.length) stop();
  };
  return {
    send(m: BoardMsg) {
      if (PASSING.has(m.t) && !ready()) return;
      const ps = pieces(m);
      const pin = getPipe();
      if (ps.length <= BURST) {
        for (const p of ps) sendPiece(p, pin);
        return;
      }
      // A newer full board replaces one still waiting to go.
      const whole = m.t === "set" || m.t === "setr";
      if (whole) line = line.filter((x) => !x.set);
      for (const p of ps) line.push({ p, set: whole, pin });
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
  /** Which transport is active right now (for the quiet link indicator). */
  onStatus?: (s: LinkStatus) => void;
}

/** One way for messages to travel between the devices in a room. */
type Raw = BoardMsg | Piece;
interface Pipe {
  send: (p: Raw) => void;
  up: () => boolean;
  close: () => void;
  /** Reset backoff and try again immediately (network came back, tab woke up). */
  reconnect?: () => void;
}
interface PipeEvents {
  onMsg: (p: Raw) => void;
  /** It can carry messages now (first time, or back after a drop). */
  onUp: () => void;
  /** It was carrying messages and has stopped. */
  onDown: () => void;
  /** Who it can see in the room (presence keys, this device included). */
  onKeys: (keys: string[]) => void;
}

/** Local preview (no Supabase keys): the browser's own channel between tabs on one computer. */
function tabPipe(room: string, role: "teacher" | "viewer", ev: PipeEvents): Pipe {
  const bc = new BroadcastChannel(`ht-board-${room}`);
  let open = true;
  bc.onmessage = (e) => ev.onMsg(e.data as Raw);
  setTimeout(() => {
    if (!open) return;
    ev.onKeys(role === "viewer" ? ["teacher-preview"] : []);
    ev.onUp();
  }, 0);
  return {
    send: (p) => void (open && bc.postMessage(p)),
    up: () => open,
    close: () => {
      open = false;
      bc.close();
    },
  };
}

/** Supabase Realtime "broadcast": the link the board has always used. */
function supabasePipe(url: string, key: string, room: string, role: "teacher" | "viewer", presenceKey: string, ev: PipeEvents): Pipe {
  // The default lets a client send only 10 messages a second, and drawing sends more:
  // the ones over the limit were dropped, and a dropped "remove" left a doubled line.
  const sb = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    realtime: { params: { eventsPerSecond: 100 } },
  });
  let ch: RealtimeChannel | null = null;
  let closed = false;
  let retry: ReturnType<typeof setTimeout> | null = null;
  // How long to wait before joining again: longer each time it fails in a row (a link that keeps
  // dropping is not hammered), back to the start once it has held for a while.
  let wait = 1500;
  let steady: ReturnType<typeof setTimeout> | null = null;
  // Channels taken down on purpose: their closing must not start another rejoin.
  const dead = new WeakSet<RealtimeChannel>();

  // (Re)join the room. If the connection drops (Wi-Fi blip, laptop sleep),
  // join again by itself and catch up, so nothing is missed.
  const join = () => {
    if (closed) return;
    const c = sb.channel(`board:${room}`, { config: { broadcast: { self: false }, presence: { key: presenceKey } } });
    ch = c;
    c.on("broadcast", { event: "m" }, ({ payload }) => ev.onMsg(payload as Raw));
    c.on("presence", { event: "sync" }, () => ev.onKeys(Object.keys(c.presenceState())));
    c.subscribe((status) => {
      if (dead.has(c)) return;
      if (status === "SUBSCRIBED") {
        void c.track({ role });
        if (steady) clearTimeout(steady);
        steady = setTimeout(() => {
          steady = null;
          wait = 1500;
        }, 20_000);
        ev.onUp();
      } else if ((status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") && !closed) {
        // The link is down: nobody else is here as far as this device can tell.
        ev.onKeys([]);
        ev.onDown();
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
  return {
    send: (p) => void ch?.send({ type: "broadcast", event: "m", payload: p }),
    up: () => ch?.state === "joined",
    reconnect: () => {
      if (closed || ch?.state === "joined") return;
      wait = 1500;
      if (retry) {
        clearTimeout(retry);
        retry = null;
      }
      const c = ch;
      if (c && c.state !== "joining") {
        dead.add(c);
        void sb.removeChannel(c).finally(join);
      } else if (!c) join();
    },
    close: () => {
      closed = true;
      if (retry) clearTimeout(retry);
      if (steady) clearTimeout(steady);
      void sb.removeAllChannels();
    },
  };
}

/**
 * The board's own relay on Cloudflare (see board-relay/): a plain web socket per device, every
 * message passed to the others in the room. Added 12 Dec 2026 because the board alone used most of
 * Supabase's monthly data and message allowance. It checks itself with a "ping" every few seconds,
 * so a connection that has died without saying so is noticed and replaced.
 */
function cloudPipe(base: string, room: string, presenceKey: string, ev: PipeEvents): Pipe {
  let ws: WebSocket | null = null;
  let open = false;
  let closed = false;
  let wait = 1500;
  let retry: ReturnType<typeof setTimeout> | null = null;
  let steady: ReturnType<typeof setTimeout> | null = null;
  let openTimer: ReturnType<typeof setTimeout> | null = null;
  let pingAt = 0;
  let heardAt = 0;
  const clearOpenTimer = () => {
    if (openTimer) clearTimeout(openTimer);
    openTimer = null;
  };
  const again = () => {
    if (closed || retry) return;
    retry = setTimeout(() => {
      retry = null;
      connect();
    }, wait);
    wait = Math.min(15_000, wait * 2);
  };
  const drop = (s: WebSocket) => {
    if (s !== ws) return;
    ws = null;
    const was = open;
    open = false;
    clearOpenTimer();
    if (steady) clearTimeout(steady);
    steady = null;
    try {
      s.close();
    } catch {}
    ev.onKeys([]);
    if (was) ev.onDown();
    again();
  };
  const connect = () => {
    if (closed) return;
    clearOpenTimer();
    let s: WebSocket;
    try {
      s = new WebSocket(`${base.replace(/\/+$/, "")}/board/${encodeURIComponent(room)}?k=${encodeURIComponent(presenceKey)}`);
    } catch {
      return again();
    }
    ws = s;
    // A half-dead Wi-Fi handshake can sit in CONNECTING for a minute: cut it after 8 seconds so
    // backoff or network recovery retries cleanly.
    openTimer = setTimeout(() => {
      if (s === ws && !open) drop(s);
    }, 8000);
    s.onopen = () => {
      if (s !== ws) return;
      clearOpenTimer();
      open = true;
      heardAt = Date.now();
      pingAt = 0;
      steady = setTimeout(() => {
        steady = null;
        wait = 1500;
      }, 20_000);
      ev.onUp();
    };
    s.onmessage = (e) => {
      if (s !== ws) return;
      heardAt = Date.now();
      if (typeof e.data !== "string" || e.data === "pong") return;
      try {
        const j = JSON.parse(e.data) as Raw | { __p: string[] };
        if ("__p" in j) ev.onKeys(Array.isArray(j.__p) ? j.__p : []);
        else ev.onMsg(j);
      } catch {}
    };
    s.onclose = () => drop(s);
    s.onerror = () => drop(s);
  };
  // Still alive? A "ping" that has had no answer (or anything else) for a few seconds: gone.
  const beat = setInterval(() => {
    const s = ws;
    if (!s || !open) return;
    if (pingAt > heardAt && Date.now() - pingAt > 4500) return drop(s);
    if (pingAt > heardAt) return; // still waiting on the last one
    try {
      pingAt = Date.now();
      s.send("ping");
    } catch {
      drop(s);
    }
  }, 2500);
  connect();
  return {
    send: (p) => {
      try {
        ws?.send(JSON.stringify(p));
      } catch {}
    },
    up: () => open && ws?.readyState === 1,
    reconnect: () => {
      if (closed || (open && ws?.readyState === 1)) return;
      wait = 1500;
      if (retry) {
        clearTimeout(retry);
        retry = null;
      }
      if (!ws || ws.readyState > 1) connect();
    },
    close: () => {
      closed = true;
      open = false;
      clearOpenTimer();
      clearInterval(beat);
      if (retry) clearTimeout(retry);
      if (steady) clearTimeout(steady);
      try {
        ws?.close();
      } catch {}
      ws = null;
    },
  };
}

export function connectBoard(
  room: string,
  role: "teacher" | "viewer",
  onMsg: (m: BoardMsg) => void,
  /** viewers watching, and how many OTHER teacher devices (tablet or laptop) are here. */
  onPeople?: (viewers: number, teachers: number) => void,
  { askOnJoin = role === "viewer", beforeRejoin, hello = () => ({ t: "hello" }), onStatus }: BoardLinkOptions = {},
): BoardLink {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  // The board's relay on Cloudflare (board-relay/, deployed 12 Dec 2026). An empty
  // NEXT_PUBLIC_BOARD_RELAY turns it off: the board then uses the Supabase link alone, as before.
  const cloudUrl = process.env.NEXT_PUBLIC_BOARD_RELAY ?? "wss://ht-board.hamzateaches.workers.dev";
  const receive = assembler(onMsg);
  const presenceKey = `${role}-${Math.random().toString(36).slice(2, 8)}`;
  let closed = false;

  // Two ways across, when the relay is set up: the Cloudflare relay and the older Supabase link.
  // Each device listens on both and sends on the relay whenever it is up, on the older link when
  // it is not. So the two devices always hear each other, whichever one each can reach, and a
  // relay that is down or missing leaves the board working exactly as it did before.
  let old: Pipe | null = null;
  let cloud: Pipe | null = null;
  const anyUp = () => !!cloud?.up() || !!old?.up();
  // Who is here: everyone either way can see.
  const seen = { old: [] as string[], cloud: [] as string[] };
  // Devices that have said (on the older link) that they have lost the relay.
  const offCloud = new Set<string>();
  const prunes = !!(url && key); // (the local preview has no list of who is here to prune against)
  // The relay carries a message only when everyone on the older link is on the relay too; a device
  // that can't reach the relay is still heard, because then everything goes the older way.
  const viaCloud = () => {
    if (!cloud?.up() || offCloud.size) return false;
    for (const k of seen.old) if (k !== presenceKey && !seen.cloud.includes(k)) return false;
    return true;
  };
  // Which way messages go. Off the relay at once when it can't carry them; back onto it only after
  // it has been fit to for 3 seconds, so the two ways are never taken by turns (12 Dec 2026: messages
  // taking two ways arrive out of order, and the laptop's view jumped about).
  let using: "cloud" | "old" = "old";
  let fitSince = 0;
  let lastStatus = "";
  const reportStatus = () => {
    if (!onStatus || closed) return;
    const up = anyUp();
    const mode: LinkMode = !up ? "offline" : !prunes ? "local" : using === "cloud" && cloud?.up() ? "cloud" : old?.up() ? "supabase" : "cloud";
    const key = `${mode}|${up ? 1 : 0}`;
    if (key === lastStatus) return;
    lastStatus = key;
    onStatus({ mode, up });
  };
  const route = (): Pipe | null => {
    if (!viaCloud()) {
      fitSince = 0;
      if (using === "cloud") {
        using = "old";
        count("_to_supabase", "");
        reportStatus();
      }
      return old;
    }
    if (using === "cloud") return cloud;
    const now = Date.now();
    if (!fitSince) fitSince = now;
    if (now - fitSince >= 3000 || !old?.up()) {
      using = "cloud";
      count("_to_cloudflare", "");
      reportStatus();
      return cloud;
    }
    return old;
  };
  const out = sender(route, anyUp);
  /** Tell the others, on the older link, whether this device has the relay. */
  const tell = () => {
    if (cloudUrl && old?.up()) old.send({ t: "via", k: presenceKey, c: cloud?.up() ? 1 : 0 } as unknown as Raw);
  };
  const people = () => {
    const keys = new Set([...seen.old, ...seen.cloud]);
    keys.delete(presenceKey);
    let viewers = 0;
    let teachers = 0;
    for (const k of keys) {
      if (k.startsWith("viewer")) viewers++;
      else if (k.startsWith("teacher")) teachers++;
    }
    onPeople?.(viewers, teachers);
  };

  // A way across has come up (or the relay has just died with the older link still up, so what was
  // on its way may be lost): the first time, join; after that, catch up as after any dropped link.
  let joined = false;
  let firstAt = 0;
  const meet = () => {
    if (closed || !anyUp()) return;
    const again = joined;
    // (The two come up moments apart at the start: that is one joining, not a drop.)
    if (again && Date.now() - firstAt < 3000) return;
    joined = true;
    if (!again) firstAt = Date.now();
    if (again && beforeRejoin) {
      const mine = beforeRejoin();
      if (mine) out.send(mine);
    }
    if (askOnJoin) {
      const m = hello(again ? "rejoin" : "join");
      if (m) out.send(m);
    }
  };
  const events = (which: "old" | "cloud"): PipeEvents => ({
    onMsg: (p) => {
      if (closed) return;
      const v = p as unknown as { t?: string; k?: string; c?: number };
      if (v.t === "via") {
        if (typeof v.k === "string" && v.k !== presenceKey) {
          if (v.c) offCloud.delete(v.k);
          else offCloud.add(v.k);
        }
        route();
        reportStatus();
        return;
      }
      receive(p);
    },
    onUp: () => {
      tell();
      route();
      reportStatus();
      meet();
    },
    onDown: () => {
      route();
      reportStatus();
      if (which !== "cloud") return;
      tell();
      meet();
    },
    onKeys: (keys) => {
      if (closed) return;
      const fresh = which === "old" && keys.some((k) => !seen.old.includes(k));
      seen[which] = keys;
      if (which === "old" && prunes) for (const k of offCloud) if (!keys.includes(k)) offCloud.delete(k);
      // Someone new on the older link: they need to know if this device is without the relay.
      if (fresh && cloudUrl && !cloud?.up()) tell();
      route();
      reportStatus();
      people();
    },
  });

  old = url && key ? supabasePipe(url, key, room, role, presenceKey, events("old")) : tabPipe(room, role, events("old"));
  const startCloud = () => {
    if (!cloud && cloudUrl && typeof WebSocket !== "undefined") cloud = cloudPipe(cloudUrl, room, presenceKey, events("cloud"));
  };
  if (relayChosen()) startCloud();
  reportStatus();
  /** The switch in the board: the relay on or off on this device (the other device follows by itself). */
  const setRelay = (on: boolean) => {
    try {
      localStorage.setItem(RELAY_PREF, on ? "on" : "off");
    } catch {}
    if (closed) return;
    if (on) {
      startCloud();
      reportStatus();
      return;
    }
    if (!cloud) return;
    cloud.close();
    cloud = null;
    seen.cloud = [];
    tell();
    route();
    reportStatus();
    people();
    // Anything that was on its way over the relay just now is put right, as after any dropped link.
    meet();
  };
  const reconnect = () => {
    if (closed) return;
    old?.reconnect?.();
    cloud?.reconnect?.();
  };

  // Coming back to the tab (laptop woke up) or network restored (switched Wi-Fi / hotspot):
  // wake any backed-off pipe right away instead of waiting up to 15 seconds, then make sure we're in sync.
  const onVisible = () => {
    if (document.visibilityState !== "visible") return;
    reconnect();
    if (!askOnJoin) return;
    const m = hello("wake");
    if (m) out.send(m);
  };
  const onOnline = () => {
    reconnect();
  };
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("online", onOnline);

  return {
    send: out.send,
    setRelay,
    reconnect,
    close: () => {
      closed = true;
      out.close();
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      old?.close();
      cloud?.close();
    },
  };
}
