"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/ui/Icons";
import { Spinner } from "@/components/ui/Spinner";
import { buttonClasses } from "@/components/ui/Button";
import { FULL, place as placeBox } from "@/lib/board-view";
import { clock, firstSkipped, startFrom, watchedShare, type Place } from "@/lib/watch-place";
import type { Stream } from "@/lib/recording-stream";
import { BoardIcon, DotsIcon, FullIcon, PauseIcon, PlayIcon, SoundIcon, TenIcon, WholeIcon } from "./icons";
import { boxOf, useBoardView, useMedia, useSize } from "./hooks";
import { usePlace } from "./usePlace";
import { FaceBubble, type Corner } from "./FaceBubble";
import { Timeline, type Part } from "./Timeline";
import { WatchPanel, useMoments } from "./WatchPanel";
import { useWatchPrefs } from "./prefs";

export type Neighbour = { label: string; open: () => void };
export interface WatchProps {
  studentId: string;
  recKey: string;
  title: string;
  sub: string;
  url: string;
  parts: Part[];
  /** Where they left off, if they started this class before. */
  from: Place | null;
  chapter?: { href: string; name: string };
  previous?: Neighbour;
  next?: Neighbour;
  /** WhatsApp link to ask about a second of this class. */
  ask: (seconds: number) => string;
  onKeep: (p: Place, seconds: number) => void;
  onClose: () => void;
}

const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2];
const HIDE_MS = 2600;
const MOST_ZOOM = 4;
const round = "inline-flex size-11 shrink-0 items-center justify-center rounded-full text-ink outline-none transition-colors hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-35";

/**
 * A class recording in the portal's own player. The board fills the screen
 * (the recording itself leaves a third of it empty), one tap moves ten
 * seconds, and it opens where the student left off, on any of their devices.
 */
export function WatchPlayer({
  stream,
  renew,
  onGoogle,
  ...p
}: WatchProps & {
  stream: Stream;
  /** A fresh address when this one runs out. */
  renew: () => Promise<Stream | null>;
  /** Watch in Google's player instead (weak internet, or this one won't load). */
  onGoogle: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);

  const [start] = useState(() => startFrom(p.from));
  const [src, setSrc] = useState(stream.src);
  const [t, setT] = useState(start);
  const [d, setD] = useState(p.from?.d ?? 0);
  const [buffered, setBuffered] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState(true);
  const [slow, setSlow] = useState(false);
  /** It keeps stopping and starting: three stops in a minute. */
  const [choppy, setChoppy] = useState(false);
  const [ended, setEnded] = useState(false);
  /** Third try: without asking to read the picture (some phones refuse that). It plays, only the board stays as recorded. */
  const [plain, setPlain] = useState(false);
  const [trouble, setTrouble] = useState<"" | "offline" | "failed">("");
  const [size, setSize] = useState({ w: 1280, h: 720 });
  const [panel, setPanel] = useState(false);
  const [menu, setMenu] = useState<"" | "speed" | "more">("");
  const [hold, setHold] = useState(false);
  const [shown, setShown] = useState(true);
  const [stir, setStir] = useState(0);
  const [carried, setCarried] = useState(start > 0);
  const [hop, setHop] = useState<{ side: "l" | "r"; n: number; id: number } | null>(null);
  const [writing, setWriting] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [full, setFull] = useState(false);
  const [wantTurn, setWantTurn] = useState(false);
  const [zoom, setZoom] = useState({ z: 1, x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const prefs = useWatchPrefs();
  const { rate, big, face, corner, muted } = prefs;

  const coarse = useMedia("(pointer: coarse)");
  const upright = useMedia("(orientation: portrait)");
  const narrow = useMedia("(max-width: 1100px)");
  const turned = wantTurn && upright;
  const stacked = upright && narrow && !turned && !full;

  const { seen, reach, jump, length, save } = usePlace(p.studentId, p.recKey, p.from, p.onKeep);
  const notes = useMoments(p.studentId, p.recKey);
  const at = useSize(stage);
  // The picture's own size changed. Turning the phone shows the whole board again; opening the side list keeps the spot they zoomed into.
  const [was, setWas] = useState(at);
  if (was !== at) {
    setWas(at);
    if (zoom.z > 1) {
      const same = was.w > 0 && was.h > 0 && was.w > was.h === at.w > at.h && Math.abs(was.h / at.h - 1) < 0.3;
      setZoom(same ? { z: zoom.z, x: (zoom.x * at.w) / was.w, y: (zoom.y * at.h) / was.h } : { z: 1, x: 0, y: 0 });
    }
  }
  const view = useBoardView(video, big && !plain);

  /** Things the video's own events need, that never change what is drawn. */
  const live = useRef({ resume: start, want: true, tries: 0, broke: 0, alive: true, good: false, timer: 0, fixing: false, heard: 0, stops: [] as number[], skipped: 0 });

  // ---- Opening and closing ---------------------------------------------------
  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    stage.current?.focus({ preventScroll: true });
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const l = live.current;
    l.alive = true;
    return () => {
      l.alive = false;
      window.clearTimeout(l.timer);
      document.body.style.overflow = overflow;
      modal.close();
    };
  }, []);

  // ---- Playing ---------------------------------------------------------------
  const play = useCallback(() => {
    const v = video.current;
    live.current.want = true;
    // A browser may refuse to start with sound until the screen is tapped: the big Play button is there for that.
    v?.play().catch((e: unknown) => {
      // A new address replaced this one while it was still starting: the new one starts by itself, so keep waiting for it.
      if ((e as Error)?.name === "AbortError" && live.current.want && !video.current?.readyState) return;
      setPlaying(false);
      if (video.current?.paused) setBusy(false);
    });
  }, []);
  const pause = useCallback(() => {
    live.current.want = false;
    video.current?.pause();
  }, []);
  /** Where they are in the class. While a new address loads, the video itself says 0:00. */
  const placeNow = useCallback(() => (video.current?.readyState ? video.current.currentTime : live.current.resume), []);
  const poke = useCallback(() => {
    setShown(true);
    setStir((n) => n + 1);
  }, []);
  const seek = useCallback(
    (to: number) => {
      const v = video.current;
      if (!v) return;
      const end = v.duration || d;
      const s = Math.max(0, Math.min(end ? end - 0.3 : to, to));
      live.current.resume = s;
      jump();
      v.currentTime = s;
      setT(s);
      setEnded(false);
      setCarried(false);
      poke();
    },
    [d, poke, jump],
  );
  const toggle = useCallback(() => {
    const v = video.current;
    if (!v) return;
    if (v.ended) seek(0);
    if (v.paused || v.ended) play();
    else pause();
    poke();
  }, [pause, play, poke, seek]);
  const skip = useCallback(
    (by: number, side?: "l" | "r") => {
      const v = video.current;
      if (!v) return;
      seek(placeNow() + by);
      if (side) setHop((h) => ({ side, n: h?.side === side ? h.n + 10 : 10, id: (h?.id ?? 0) + 1 }));
    },
    [seek, placeNow],
  );
  useEffect(() => {
    if (!hop) return;
    const id = window.setTimeout(() => setHop(null), 700);
    return () => window.clearTimeout(id);
  }, [hop]);
  useEffect(() => {
    if (video.current) video.current.playbackRate = rate;
  }, [rate]);

  // The address ran out, or the internet dropped: get a new one and carry on from the same second.
  // One mend at a time: errors that arrive while one is on its way are the same break, not a new one.
  const onBreak = useRef(() => {});
  const again = useCallback(async () => {
    const l = live.current;
    window.clearTimeout(l.timer);
    l.fixing = true;
    setTrouble("");
    setBusy(true);
    const s = await renew();
    if (!l.alive) return;
    l.fixing = false;
    l.heard = Date.now();
    if (!s) {
      onBreak.current();
      return;
    }
    // Never played at all, twice: perhaps this browser won't let the picture be read. Ask without that (no board view).
    // Once a class has played, it keeps the way that worked through any number of breaks.
    setPlain((was) => (l.good ? was : l.tries >= 2));
    setSrc(s.src);
    // The same address again (a passing blip): React won't reload it, so say so.
    if (video.current?.getAttribute("src") === s.src) video.current.load();
  }, [renew]);
  const broke = useCallback(() => {
    const l = live.current;
    if (l.fixing) return;
    if (!navigator.onLine) {
      setBusy(false);
      setTrouble("offline");
      return;
    }
    l.broke = Date.now();
    // Mid class it keeps trying for about 20 seconds; one that never started says so sooner.
    const waits = l.good ? [0, 1500, 3000, 6000, 9000] : [0, 1500, 3000];
    if (++l.tries > waits.length) {
      setBusy(false);
      setTrouble("failed");
      return;
    }
    setBusy(true);
    l.fixing = true;
    l.timer = window.setTimeout(() => l.alive && void again(), waits[l.tries - 1]);
  }, [again]);
  useEffect(() => {
    onBreak.current = broke;
  }, [broke]);
  // Waiting, and not one byte for 15 seconds: the connection went silent without saying so. Start a new one.
  // While a class is still opening it gets 45: an iPhone reports no bytes until it knows the length, so a slow start looks silent.
  useEffect(() => {
    if (!busy || trouble) return;
    live.current.heard = Date.now();
    const id = window.setInterval(() => {
      if (Date.now() - live.current.heard < (video.current?.readyState ? 15_000 : 45_000)) return;
      live.current.heard = Date.now();
      broke();
    }, 3000);
    return () => window.clearInterval(id);
  }, [busy, trouble, broke]);
  useEffect(() => {
    if (trouble !== "offline") return;
    const back = () => {
      live.current.tries = 0;
      void again();
    };
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, [trouble, again]);
  // Twelve seconds of waiting: the internet can't keep up. Offer the lighter player.
  useEffect(() => {
    if (!busy || trouble) return;
    const id = window.setTimeout(() => setSlow(true), 12_000);
    return () => window.clearTimeout(id);
  }, [busy, trouble]);

  useEffect(() => {
    if (!choppy) return;
    const id = window.setTimeout(() => setChoppy(false), 12_000);
    return () => window.clearTimeout(id);
  }, [choppy]);

  // ---- Buttons that come and go ----------------------------------------------
  const calm = playing && !menu && !hold && !trouble && !ended;
  useEffect(() => {
    if (!calm || !shown) return;
    const id = window.setTimeout(() => setShown(false), HIDE_MS);
    return () => window.clearTimeout(id);
  }, [calm, shown, stir]);
  const over = shown || !calm;
  // Hidden buttons can't hold the keyboard: hand it to the picture, so Space and the arrows keep working.
  useEffect(() => {
    if (over) return;
    const on = document.activeElement;
    if (!on || on === document.body || (stage.current?.contains(on) && on !== stage.current)) stage.current?.focus({ preventScroll: true });
  }, [over]);
  /** Close a menu and give the keyboard back to the button that opened it. */
  const shut = useCallback(() => {
    const opener = wrap.current?.querySelector<HTMLElement>("[aria-haspopup=menu][aria-expanded=true]");
    setMenu("");
    opener?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (!carried) return;
    const id = window.setTimeout(() => setCarried(false), 7000);
    return () => window.clearTimeout(id);
  }, [carried]);
  const lastMove = useRef(0);

  // ---- Full screen -----------------------------------------------------------
  useEffect(() => {
    const change = () => {
      const on = !!document.fullscreenElement;
      setFull(on);
      if (!on) (screen.orientation as { unlock?: () => void } | undefined)?.unlock?.();
    };
    document.addEventListener("fullscreenchange", change);
    return () => document.removeEventListener("fullscreenchange", change);
  }, []);
  const toggleFull = useCallback(async () => {
    const el = wrap.current;
    if (!el) return;
    if (document.fullscreenElement) return void document.exitFullscreen().catch(() => {});
    if (turned) return setWantTurn(false);
    if (writing === null) setPanel(false);
    if (document.fullscreenEnabled && el.requestFullscreen) {
      try {
        await el.requestFullscreen({ navigationUI: "hide" });
        // Phones: turn to the side even when the phone's own rotation is locked.
        await (screen.orientation as { lock?: (o: string) => Promise<void> } | undefined)?.lock?.("landscape").catch(() => {});
        return;
      } catch {}
    }
    // iPhone has no full screen for a page: turn the player on its side instead.
    setWantTurn(true);
  }, [turned, writing]);

  // ---- Where the picture sits --------------------------------------------------
  const box = boxOf(view, big);
  const spot = useMemo(() => {
    if (!at.w || !at.h) return null;
    const base = placeBox(FULL, size.w, size.h, at.w, at.h);
    const now = placeBox(box, size.w, size.h, at.w, at.h);
    return { w: base.w, h: base.h, s: now.k / base.k, x: now.x, y: now.y };
  }, [at.w, at.h, box, size.w, size.h]);
  const clip = `inset(${box.y * 100}% ${(1 - box.x - box.w) * 100}% ${(1 - box.y - box.h) * 100}% ${box.x * 100}%)`;
  const bubble = big && face && view?.face && zoom.z === 1 ? view.face : null;
  const bubbleSize = Math.round(Math.max(60, Math.min(132, Math.min(at.w * 0.2, at.h * 0.24))));

  /** A pointer's place on the stage, also when the player is turned on its side. */
  const local = useCallback(
    (e: { clientX: number; clientY: number }) => {
      const r = stage.current!.getBoundingClientRect();
      return turned ? { x: e.clientY - r.top, y: r.right - e.clientX } : { x: e.clientX - r.left, y: e.clientY - r.top };
    },
    [turned],
  );
  const zoomBy = useCallback(
    (by: number, px: number, py: number) =>
      setZoom((o) => {
        const n = Math.max(1, Math.min(MOST_ZOOM, o.z * by));
        if (n === 1) return { z: 1, x: 0, y: 0 };
        const fit = (v: number, span: number) => Math.min(0, Math.max(span - span * n, v));
        return { z: n, x: fit(px - ((px - o.x) * n) / o.z, at.w), y: fit(py - ((py - o.y) * n) / o.z, at.h) };
      }),
    [at.w, at.h],
  );
  const pan = useCallback(
    (dx: number, dy: number) =>
      setZoom((o) => ({ z: o.z, x: Math.min(0, Math.max(at.w - at.w * o.z, o.x + dx)), y: Math.min(0, Math.max(at.h - at.h * o.z, o.y + dy)) })),
    [at.w, at.h],
  );
  // Trackpad pinch and Ctrl with the wheel (the browser would zoom the whole page otherwise).
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey && zoom.z === 1) return;
      e.preventDefault();
      const q = local(e);
      if (e.ctrlKey || e.metaKey) zoomBy(Math.exp(-e.deltaY * 0.01), q.x, q.y);
      else pan(-e.deltaX, -e.deltaY);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [local, pan, zoom.z, zoomBy]);

  // ---- Fingers and the mouse on the picture ------------------------------------
  const touch = useRef({ at: new Map<number, { x: number; y: number }>(), down: { x: 0, y: 0, ms: 0 }, moved: false, gap: 0, last: { ms: 0, side: "" }, timer: 0 });
  const onDown = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const g = touch.current;
    const q = local(e);
    g.at.set(e.pointerId, q);
    e.currentTarget.setPointerCapture(e.pointerId);
    if (g.at.size === 1) {
      g.down = { ...q, ms: e.timeStamp };
      g.moved = false;
    } else if (g.at.size === 2) {
      const [a, b] = [...g.at.values()];
      g.gap = Math.hypot(a.x - b.x, a.y - b.y);
      g.moved = true;
    }
  };
  const onMove = (e: React.PointerEvent) => {
    const g = touch.current;
    const was = g.at.get(e.pointerId);
    if (!was) {
      if (e.pointerType === "mouse" && e.timeStamp - lastMove.current > 200) {
        lastMove.current = e.timeStamp;
        poke();
      }
      return;
    }
    const q = local(e);
    g.at.set(e.pointerId, q);
    if (g.at.size === 2) {
      const [a, b] = [...g.at.values()];
      const gap = Math.hypot(a.x - b.x, a.y - b.y);
      setDragging(true);
      zoomBy(gap / (g.gap || gap), (a.x + b.x) / 2, (a.y + b.y) / 2);
      g.gap = gap;
    } else {
      if (Math.hypot(q.x - g.down.x, q.y - g.down.y) > 10) g.moved = true;
      if (zoom.z > 1 && g.moved) {
        setDragging(true);
        pan(q.x - was.x, q.y - was.y);
      }
    }
  };
  const onUp = (e: React.PointerEvent) => {
    const g = touch.current;
    if (!g.at.delete(e.pointerId)) return;
    if (!g.at.size) setDragging(false);
    if (g.at.size || g.moved || e.timeStamp - g.down.ms > 500 || e.type === "pointercancel") return;
    if (e.pointerType === "mouse") return toggle();
    // A finger: twice on a side skips ten seconds (and keeps skipping), once shows or hides the buttons.
    const x = local(e).x / (at.w || 1);
    const side = x < 0.35 ? "l" : x > 0.65 ? "r" : "";
    const twice = e.timeStamp - g.last.ms < 350 && side === g.last.side;
    g.last = { ms: e.timeStamp, side };
    window.clearTimeout(g.timer);
    if (twice && side) return skip(side === "l" ? -10 : 10, side);
    if (twice) return zoom.z > 1 ? setZoom({ z: 1, x: 0, y: 0 }) : zoomBy(2, local(e).x, local(e).y);
    g.timer = window.setTimeout(() => (over && calm ? setShown(false) : poke()), 260);
  };

  // ---- Keys ----------------------------------------------------------------------
  const openNote = useCallback(() => {
    live.current.want = !video.current?.paused;
    video.current?.pause();
    setPanel(true);
    setWriting(placeNow());
  }, [placeNow]);
  const endNote = () => {
    setWriting(null);
    setDraft("");
    if (live.current.want) play();
    stage.current?.focus({ preventScroll: true });
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    const on = e.target as HTMLElement;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(on.tagName)) return;
    if ((e.key === " " || e.key === "Enter") && on.closest("button,a")) return;
    if (e.key.startsWith("Arrow") && on.closest("[role=menu]")) return;
    const v = video.current;
    const steps = SPEEDS.indexOf(rate);
    const act: Record<string, () => void> = {
      " ": toggle,
      k: toggle,
      j: () => skip(-10),
      l: () => skip(10),
      ArrowLeft: () => skip(-10),
      ArrowRight: () => skip(10),
      ArrowUp: () => v && (v.volume = Math.min(1, v.volume + 0.1)),
      ArrowDown: () => v && (v.volume = Math.max(0, v.volume - 0.1)),
      f: () => void toggleFull(),
      m: () => prefs.set({ muted: !muted }),
      n: openNote,
      b: () => prefs.set({ big: !big }),
      "<": () => steps > 0 && prefs.set({ rate: SPEEDS[steps - 1] }),
      ">": () => steps < SPEEDS.length - 1 && prefs.set({ rate: SPEEDS[steps + 1] }),
      "+": () => zoomBy(1.25, at.w / 2, at.h / 2),
      "=": () => zoomBy(1.25, at.w / 2, at.h / 2),
      "-": () => zoomBy(1 / 1.25, at.w / 2, at.h / 2),
    };
    const go = act[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (!go) return;
    e.preventDefault();
    poke();
    go();
  };

  // The lock screen and headphones: name, play, and ten seconds either way.
  useEffect(() => {
    const m = navigator.mediaSession;
    if (!m) return;
    if (typeof MediaMetadata !== "undefined") m.metadata = new MediaMetadata({ title: p.title, artist: "Hamza Teaches", album: p.sub });
    const set = (a: MediaSessionAction, f: ((x: MediaSessionActionDetails) => void) | null) => {
      try {
        m.setActionHandler(a, f);
      } catch {}
    };
    set("play", play);
    set("pause", pause);
    set("seekbackward", () => skip(-10));
    set("seekforward", () => skip(10));
    set("seekto", (x) => x.seekTime !== undefined && seek(x.seekTime));
    return () => (["play", "pause", "seekbackward", "seekforward", "seekto"] as MediaSessionAction[]).forEach((a) => set(a, null));
  }, [p.title, p.sub, pause, play, seek, skip]);

  // ---- Pieces ----------------------------------------------------------------------
  const whole = Math.floor(t);
  const here = clock(whole);
  const bar = (
    <Timeline t={t} d={d} buffered={buffered} seen={seen} parts={p.parts} notes={notes.list.map((n) => n.s)} onSeek={seek} onHold={setHold} turned={turned} />
  );
  const times = (
    <span className="whitespace-nowrap text-sm tabular-nums text-ink-2">
      <span className="text-ink">{here}</span> / {d ? clock(d) : "0:00"}
    </span>
  );
  const speedButton = (
    <div className="relative">
      <button type="button" aria-haspopup="menu" aria-expanded={menu === "speed"} aria-label={`Speed, now ${rate} times`} title="Speed" className={cn(round, "w-auto min-w-11 px-2 text-sm font-semibold tabular-nums")} onClick={() => setMenu(menu === "speed" ? "" : "speed")}>
        {rate}x
      </button>
      {menu === "speed" && (
        <Pop label="Speed" side={stacked ? "left" : "right"} onClose={shut}>
          {SPEEDS.map((s) => (
            <Choice key={s} on={s === rate} onPick={() => { prefs.set({ rate: s }); shut(); }}>
              {s === 1 ? "Normal" : `${s}x`}
            </Choice>
          ))}
        </Pop>
      )}
    </div>
  );
  const moreButton = (
    <div className="relative">
      <button type="button" aria-haspopup="menu" aria-expanded={menu === "more"} aria-label="More" title="More" className={round} onClick={() => setMenu(menu === "more" ? "" : "more")}>
        <DotsIcon />
      </button>
      {menu === "more" && (
        <Pop label="More" side="right" down onClose={shut}>
          {view?.face && big && (
            <Choice onPick={() => { prefs.set({ face: !face }); shut(); }}>{face ? "Hide my camera" : "Show my camera"}</Choice>
          )}
          <Choice onPick={onGoogle}>Slow internet? Use Google&apos;s player</Choice>
          <Choice href={p.url} onPick={() => { pause(); shut(); }}>Open in Google Drive</Choice>
        </Pop>
      )}
    </div>
  );
  const viewButton = (
    <button
      type="button"
      aria-pressed={big}
      aria-label={big ? "Show the whole picture" : "Show the board big"}
      title={big ? "Whole picture" : "Big board"}
      className={round}
      onClick={() => {
        prefs.set({ big: !big });
        setZoom({ z: 1, x: 0, y: 0 });
      }}
    >
      {big ? <WholeIcon /> : <BoardIcon />}
    </button>
  );
  const fullButton = (
    <button type="button" aria-label={full || turned ? "Leave full screen" : "Full screen"} title={full || turned ? "Leave full screen" : "Full screen"} className={round} onClick={() => void toggleFull()}>
      <FullIcon on={full || turned} />
    </button>
  );
  const back10 = (cls = round, icon?: string) => (
    <button type="button" aria-label="Back 10 seconds" title="Back 10 seconds" className={cls} onClick={() => skip(-10)}>
      <TenIcon className={icon} />
    </button>
  );
  const on10 = (cls = round, icon?: string) => (
    <button type="button" aria-label="Forward 10 seconds" title="Forward 10 seconds" className={cls} onClick={() => skip(10)}>
      <TenIcon flip className={icon} />
    </button>
  );
  const playButton = (cls: string, icon?: string) => (
    <button type="button" aria-label={playing ? "Pause" : "Play"} title={playing ? "Pause" : "Play"} className={cls} onClick={toggle}>
      {playing ? <PauseIcon className={icon} /> : <PlayIcon className={icon} />}
    </button>
  );
  const closeButton = (
    <button type="button" aria-label="Back to recordings" title="Back to recordings" className={round} onClick={p.onClose}>
      <Icon.ArrowLeft />
    </button>
  );
  const heading = (
    <div className="min-w-0 flex-1">
      <h2 className="truncate text-base font-semibold leading-tight tracking-tight text-ink">{p.title}</h2>
      <p className="truncate text-sm text-ink-2">{p.sub}</p>
    </div>
  );
  const panelLabel = p.parts.length ? "Parts and notes" : "My notes";
  const side = (
    <WatchPanel
      t={whole}
      parts={p.parts}
      notes={notes.list}
      onNotes={notes.set}
      kept={notes.kept}
      onSeek={(s) => {
        seek(s);
        play();
      }}
      writing={writing}
      draft={draft}
      onDraft={setDraft}
      onWriting={(on) => (on ? openNote() : endNote())}
      ask={p.ask(whole)}
      chapter={p.chapter}
      others={[
        ...(p.next ? [{ ...p.next, name: "Next class" }] : []),
        ...(p.previous ? [{ ...p.previous, name: "Class before" }] : []),
      ]}
    />
  );
  const hidden = over ? "opacity-100" : "pointer-events-none opacity-0";
  const fade = "transition-opacity duration-200 motion-reduce:transition-none";
  const showPlayer = !trouble && !ended;

  return (
    <dialog
      ref={dialog}
      aria-label={`${p.title} recording`}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-black p-0 text-ink"
      onCancel={(e) => {
        e.preventDefault();
        if (menu) shut();
        else if (turned) setWantTurn(false);
        else if (panel && !stacked) setPanel(false);
        else p.onClose();
      }}
      // The browser closes it by itself on a second Escape: then the class must close too.
      onClose={(e) => !e.currentTarget.open && live.current.alive && p.onClose()}
      onKeyDown={onKey}
    >
      <div
        ref={wrap}
        className={cn("flex bg-black", stacked ? "h-full w-full flex-col pt-[env(safe-area-inset-top)]" : "h-full w-full", turned && "absolute left-0 top-0 h-[100vw]! w-[100dvh]! origin-top-left")}
        style={turned ? { transform: "translateX(100vw) rotate(90deg)" } : undefined}
      >
        {stacked && (
          <header className="flex shrink-0 items-center gap-1 px-1 py-1.5">
            {closeButton}
            {heading}
            {moreButton}
          </header>
        )}

        {/* The picture. Always the same element, so turning the phone never restarts the class. */}
        <div
          ref={stage}
          tabIndex={-1}
          className={cn("relative min-w-0 touch-none select-none overflow-hidden bg-black outline-none", stacked ? "aspect-video w-full shrink-0" : "h-full flex-1", !over && "cursor-none")}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onPointerLeave={(e) => e.pointerType === "mouse" && calm && setShown(false)}
          onDoubleClick={(e) => !coarse && e.target === e.currentTarget && void toggleFull()}
        >
          <div
            className={cn("pointer-events-none absolute inset-0 origin-top-left", !dragging && "transition-transform duration-200 ease-out motion-reduce:transition-none")}
            style={{ transform: `translate3d(${zoom.x}px,${zoom.y}px,0) scale(${zoom.z})` }}
          >
            <video
              ref={video}
              src={src}
              playsInline
              crossOrigin={plain ? undefined : "anonymous"}
              preload="auto"
              muted={muted}
              className="absolute left-0 top-0 max-w-none origin-top-left transition-[transform,clip-path] duration-500 ease-[var(--ease-out)] motion-reduce:transition-none"
              style={spot ? { width: spot.w, height: spot.h, transform: `translate3d(${spot.x}px,${spot.y}px,0) scale(${spot.s})`, clipPath: clip } : { width: "100%", height: "100%" }}
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                live.current.good = true;
                live.current.heard = Date.now();
                // Half a minute of good play is counted from here, not from the break: a slow mend must not count as playing.
                if (live.current.tries) live.current.broke = Date.now();
                setSize({ w: v.videoWidth || 1280, h: v.videoHeight || 720 });
                setD(v.duration);
                length(v.duration);
                jump();
                if (live.current.resume > 0 && live.current.resume < v.duration - 1) v.currentTime = live.current.resume;
                v.playbackRate = rate;
                if (live.current.want) play();
              }}
              onTimeUpdate={(e) => {
                const v = e.currentTarget;
                // A new address empties the video first and says "0:00" on the way: that is not where they are.
                if (v.seeking || v.readyState < 1) return;
                setT(v.currentTime);
                live.current.resume = v.currentTime;
                // Half a minute of good play: a later break starts counting again.
                if (!v.paused && live.current.tries && Date.now() - live.current.broke > 30_000) live.current.tries = 0;
                reach(v.currentTime, v.playbackRate, !v.paused);
              }}
              onProgress={(e) => {
                const v = e.currentTarget;
                live.current.heard = Date.now();
                for (let i = 0; i < v.buffered.length; i++) if (v.buffered.start(i) <= v.currentTime + 0.5 && v.buffered.end(i) >= v.currentTime) setBuffered(v.buffered.end(i));
              }}
              onSeeking={(e) => {
                jump();
                live.current.skipped = Date.now();
                // However they moved (a headset, the phone's own controls), a break now must come back to this spot.
                if (e.currentTarget.readyState >= 1) live.current.resume = e.currentTarget.currentTime;
              }}
              onPlay={() => {
                setPlaying(true);
                setEnded(false);
              }}
              onPause={() => {
                setPlaying(false);
                save("pause");
              }}
              onWaiting={(e) => {
                setBusy(true);
                // Waiting after a skip is normal; stopping mid sentence is not.
                if (e.currentTarget.seeking || Date.now() - live.current.skipped < 4000) return;
                const l = live.current;
                l.stops = [...l.stops.filter((at) => Date.now() - at < 60_000), Date.now()];
                if (l.stops.length < 3) return;
                l.stops = [];
                setChoppy(true);
              }}
              onPlaying={() => {
                setBusy(false);
                setSlow(false);
              }}
              onCanPlay={() => setBusy(false)}
              onEnded={() => {
                setPlaying(false);
                setEnded(true);
                save(true);
              }}
              onError={broke}
            />
          </div>

          {bubble && at.w > 0 && (
            <FaceBubble
              video={video}
              face={bubble}
              size={bubbleSize}
              stage={at}
              corner={corner}
              onCorner={(c: Corner) => prefs.set({ corner: c })}
              local={local}
              clearTop={over && !stacked ? 56 : 0}
              clearBottom={over ? (stacked ? 48 : 100) : 0}
            />
          )}

          {/* Shade so the buttons read on a white board. */}
          <div aria-hidden className={cn("pointer-events-none absolute inset-0", fade, hidden, stacked ? "bg-[linear-gradient(to_bottom,transparent_62%,rgb(0_0_0/0.7))]" : "bg-[linear-gradient(to_bottom,rgb(0_0_0/0.88),rgb(0_0_0/0.72)_3.5rem,transparent_8rem,transparent_calc(100%-11rem),rgb(0_0_0/0.72)_calc(100%-5rem),rgb(0_0_0/0.9))]")} />

          {busy && showPlayer && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <Spinner size={36} />
            </div>
          )}

          {hop && (
            <div key={hop.id} aria-hidden className={cn("pointer-events-none absolute inset-y-0 flex w-1/3 animate-fade-in items-center justify-center motion-reduce:animate-none", hop.side === "l" ? "left-0" : "right-0")}>
              <span className="rounded-full bg-black/60 px-4 py-2 text-base font-semibold tabular-nums text-ink">
                {hop.side === "l" ? "Back" : "On"} {hop.n} s
              </span>
            </div>
          )}

          {/* Buttons over the picture. */}
          <div className={cn("pointer-events-none absolute inset-0 flex flex-col justify-between", fade, !over && "opacity-0")} inert={!over}>
            {!stacked ? (
              <div className="pointer-events-auto flex items-center gap-1 px-2 pt-[max(0.5rem,env(safe-area-inset-top))] pl-[max(0.5rem,env(safe-area-inset-left))] sm:px-4" onPointerDown={stop}>
                {closeButton}
                {heading}
                <button type="button" aria-expanded={panel} aria-controls="watch-side" className={cn(round, "w-auto gap-2 px-4 text-sm font-semibold", panel && "bg-white/10")} onClick={() => setPanel(!panel)}>
                  <Icon.Layers className="h-5 w-5" /> <span className="max-sm:sr-only">{panelLabel}</span>
                </button>
                {moreButton}
              </div>
            ) : (
              <span />
            )}
            {showPlayer && coarse && !stacked && !busy && (
              <div className="absolute inset-0 m-auto flex h-20 w-fit items-center justify-center gap-10" onPointerDown={stop}>
                {back10("pointer-events-auto inline-flex size-14 items-center justify-center rounded-full bg-black/45 outline-none focus-visible:ring-2 focus-visible:ring-brand", "h-8 w-8")}
                {playButton("pointer-events-auto inline-flex size-16 items-center justify-center rounded-full bg-black/45 outline-none focus-visible:ring-2 focus-visible:ring-brand", "h-9 w-9")}
                {on10("pointer-events-auto inline-flex size-14 items-center justify-center rounded-full bg-black/45 outline-none focus-visible:ring-2 focus-visible:ring-brand", "h-8 w-8")}
              </div>
            )}
            {stacked ? (
              <div className="pointer-events-auto flex justify-end p-1" onPointerDown={stop}>
                {viewButton}
                {fullButton}
              </div>
            ) : (
              <div className="pointer-events-auto px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] sm:px-5" onPointerDown={stop}>
                {bar}
                <div className="-mt-1 flex items-center gap-1">
                  {!coarse && playButton(round)}
                  {!coarse && back10()}
                  {!coarse && on10()}
                  <span className="ml-2">{times}</span>
                  <span className="flex-1" />
                  {speedButton}
                  {viewButton}
                  {!coarse && (
                    <button type="button" aria-label={muted ? "Sound on" : "Sound off"} title={muted ? "Sound on" : "Sound off"} className={round} onClick={() => prefs.set({ muted: !muted })}>
                      <SoundIcon off={muted} />
                    </button>
                  )}
                  {fullButton}
                </div>
              </div>
            )}
          </div>

          {/* One line at a time over the picture. */}
          <div role="status" className={cn("pointer-events-none absolute inset-x-0 flex justify-center px-4", stacked ? "bottom-2" : over ? "bottom-28" : "bottom-6")}>
            {showPlayer && (slow || choppy) ? (
              <Note>
                Slow internet.
                <NoteButton onClick={onGoogle}>Try Google&apos;s player</NoteButton>
              </Note>
            ) : showPlayer && carried ? (
              <Note>
                Carried on from <span className="tabular-nums">{clock(start)}</span>
                <NoteButton onClick={() => seek(0)}>Start again</NoteButton>
              </Note>
            ) : null}
          </div>

          {trouble && (
            <Card>
              <p className="text-lg font-bold tracking-tight">{trouble === "offline" ? "You're offline" : "This class didn't load"}</p>
              <p className="mt-1 text-sm text-ink-2">{trouble === "offline" ? "It carries on by itself when your internet is back." : "Check your internet, then try again. If the class has just closed, ask me to open it."}</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  className={buttonClasses({ size: "sm" })}
                  onClick={() => {
                    live.current.tries = 0;
                    void again();
                  }}
                >
                  Try again
                </button>
                {trouble === "failed" && (
                  <button type="button" className={buttonClasses({ variant: "secondary", size: "sm" })} onClick={onGoogle}>
                    Use Google&apos;s player
                  </button>
                )}
              </div>
            </Card>
          )}
          {ended && !trouble && <EndCard place={{ s: t, d, c: seen, at: 0 }} next={p.next} chapter={p.chapter} onFrom={(s) => { seek(s); play(); }} onClose={p.onClose} />}
        </div>

        {stacked ? (
          <div className="flex min-h-0 flex-1 flex-col bg-paper">
            <div className="shrink-0 px-4 pt-1">
              {bar}
              <div className="-mt-1.5 flex justify-between text-sm tabular-nums">
                <span className="text-ink">{here}</span>
                <span className="text-ink-3">{d ? clock(d) : ""}</span>
              </div>
              <div className="flex items-center justify-between pb-3 pt-1">
                {speedButton}
                {back10(cn(round, "size-14"), "h-8 w-8")}
                {playButton("inline-flex size-16 items-center justify-center rounded-full bg-brand text-on-brand outline-none transition-transform active:scale-95 focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-4 focus-visible:ring-offset-paper", "h-8 w-8")}
                {on10(cn(round, "size-14"), "h-8 w-8")}
                <button type="button" aria-label={`Add a note at ${here}`} title="Add a note" className={round} onClick={openNote}>
                  <Icon.Edit className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-[env(safe-area-inset-bottom)] pt-3">{side}</div>
          </div>
        ) : panel ? (
          <aside id="watch-side" aria-label={panelLabel} className="flex h-full w-[42%] min-w-72 max-w-96 shrink-0 flex-col bg-paper pr-[env(safe-area-inset-right)]">
            <div className="flex items-center justify-end px-2 pt-2">
              <button type="button" aria-label={`Close ${panelLabel.toLowerCase()}`} title="Close" className={round} onClick={() => setPanel(false)}>
                <Icon.Close />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2">{side}</div>
          </aside>
        ) : null}
      </div>
    </dialog>
  );
}

const stop = (e: React.PointerEvent) => e.stopPropagation();

const Note = ({ children }: { children: React.ReactNode }) => (
  <p className="pointer-events-auto flex animate-fade-up items-center gap-1 rounded-full bg-card-raised py-0.5 pl-4 pr-1.5 text-sm text-ink shadow-lg motion-reduce:animate-none" onPointerDown={stop}>
    {children}
  </p>
);
const NoteButton = ({ children, onClick }: { children: React.ReactNode; onClick: () => void }) => (
  <button type="button" onClick={onClick} className="ml-1 min-h-10 rounded-full px-3 font-semibold text-brand outline-none hover:bg-white/5 focus-visible:ring-2 focus-visible:ring-brand">
    {children}
  </button>
);
const Card = ({ children }: { children: React.ReactNode }) => (
  <div className="absolute inset-0 flex items-center justify-center overflow-y-auto bg-black/80 p-4" onPointerDown={stop}>
    <div className="max-w-sm animate-fade-up text-center motion-reduce:animate-none">{children}</div>
  </div>
);

/** The class has finished: one thing to do next. */
function EndCard({ place, next, chapter, onFrom, onClose }: { place: Place; next?: Neighbour; chapter?: { href: string; name: string }; onFrom: (s: number) => void; onClose: () => void }) {
  const gap = watchedShare(place) < 0.9 ? firstSkipped(place) : null;
  return (
    <Card>
      <p className="text-xl font-bold tracking-tight">{gap === null ? "That's the whole class" : "You skipped a part"}</p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {gap !== null ? (
          <button type="button" className={buttonClasses({ size: "sm" })} onClick={() => onFrom(gap)}>
            Watch from {clock(gap)}
          </button>
        ) : next ? (
          <button type="button" className={buttonClasses({ size: "sm" })} onClick={next.open}>
            Next class
          </button>
        ) : chapter ? (
          <a href={chapter.href} className={buttonClasses({ size: "sm" })}>
            Read the notes
          </a>
        ) : (
          <button type="button" className={buttonClasses({ size: "sm" })} onClick={onClose}>
            Back to recordings
          </button>
        )}
        <button type="button" className={buttonClasses({ variant: "secondary", size: "sm" })} onClick={() => onFrom(0)}>
          Watch again
        </button>
      </div>
    </Card>
  );
}

/** A small list that opens from a button. Arrow keys move, Escape or a tap outside closes. */
function Pop({ label, side, down, onClose, children }: { label: string; side: "left" | "right"; down?: boolean; onClose: () => void; children: React.ReactNode }) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = list.current!;
    (el.querySelector<HTMLElement>("[aria-checked=true]") ?? el.querySelector<HTMLElement>("[role^=menuitem]"))?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    const el = list.current!;
    const away = (e: PointerEvent) => {
      if (el.parentElement!.contains(e.target as Node)) return;
      onClose();
      // This tap only closes the list: it doesn't also pause the class.
      if (!(e.target as HTMLElement).closest("button,a,[role=slider]")) e.stopPropagation();
    };
    document.addEventListener("pointerdown", away, true);
    return () => document.removeEventListener("pointerdown", away, true);
  }, [onClose]);
  return (
    <div
      ref={list}
      role="menu"
      aria-label={label}
      className={cn("absolute z-20 w-max min-w-36 max-w-72 animate-scale-in rounded-tile bg-card-raised p-1.5 shadow-2xl motion-reduce:animate-none", down ? "top-full mt-1" : "bottom-full mb-1", side === "left" ? "left-0" : "right-0")}
      onKeyDown={(e) => {
        const all = [...list.current!.querySelectorAll<HTMLElement>("[role^=menuitem]")];
        const i = all.indexOf(document.activeElement as HTMLElement);
        const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: all.length - 1 }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        e.stopPropagation();
        all[(to + all.length) % all.length]?.focus();
      }}
    >
      {children}
    </div>
  );
}
function Choice({ on, href, onPick, children }: { on?: boolean; href?: string; onPick: () => void; children: React.ReactNode }) {
  const cls = cn("flex min-h-11 w-full items-center justify-between gap-6 rounded-xl px-3 text-left text-sm font-medium tabular-nums outline-none hover:bg-white/5 focus-visible:bg-white/10", on ? "text-brand" : "text-ink");
  if (href)
    return (
      <a role="menuitem" href={href} target="_blank" rel="noreferrer" className={cls} onClick={onPick}>
        {children}
      </a>
    );
  return (
    <button type="button" role={on === undefined ? "menuitem" : "menuitemradio"} aria-checked={on} className={cls} onClick={onPick}>
      {children}
      {on && <Icon.Check className="h-4 w-4" />}
    </button>
  );
}
