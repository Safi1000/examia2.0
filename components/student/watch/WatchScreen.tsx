"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icons";
import { Spinner } from "@/components/ui/Spinner";
import { buttonClasses } from "@/components/ui/Button";
import { useBackToClose } from "@/components/student/useBackToClose";
import { RecordingPlayer } from "@/components/student/RecordingPlayer";
import { RecordingGuide } from "@/components/student/RecordingGuide";
import { askParts, askStream, ownPlayer, type Stream } from "@/lib/recording-stream";
import { driveAt, guideFor, secondsAt, type GuideSlot } from "@/lib/recording-guide";
import { playsBetterInDrive } from "@/lib/watch";
import { WatchPlayer, type WatchProps } from "./WatchPlayer";
import type { Part } from "./Timeline";

/**
 * One class recording, full screen. The portal's own player whenever it can
 * have one; Google's player otherwise, so a class always opens.
 */
export function WatchScreen({
  slot,
  fileId,
  onTime,
  onOpened,
  ...p
}: Omit<WatchProps, "parts"> & {
  slot: GuideSlot;
  fileId: string;
  /** Seconds Google's player was open (it doesn't say what was watched). */
  onTime: (seconds: number) => void;
  onOpened: () => void;
}) {
  const own = ownPlayer() && !savingData();
  const [mode, setMode] = useState<"asking" | "own" | "google">(own ? "asking" : "google");
  const [stream, setStream] = useState<Stream | null>(null);
  useBackToClose(p.onClose);

  const { recKey } = p;
  // The parts of the class: the hand written ones where they exist, else the topics from Google's notes.
  const guide = guideFor(slot);
  const byHand = !!guide;
  const [found, setFound] = useState<Part[]>([]);
  useEffect(() => {
    if (byHand) return;
    let on = true;
    void askParts(recKey).then((x) => on && setFound(x));
    return () => {
      on = false;
    };
  }, [byHand, recKey]);
  const parts: Part[] = guide ? guide.points.map(([at, label]) => ({ s: secondsAt(at), label })) : found;
  useEffect(() => {
    if (!own) return;
    let on = true;
    void askStream(recKey).then((s) => {
      if (!on) return;
      setStream(s);
      setMode((m) => (m === "asking" ? (s ? "own" : "google") : m));
    });
    return () => {
      on = false;
    };
  }, [own, recKey]);
  const renew = useCallback(() => askStream(recKey), [recKey]);
  const google = useCallback(() => setMode("google"), []);

  if (mode === "own" && stream)
    return <WatchPlayer {...p} parts={parts} stream={stream} renew={renew} onGoogle={google} />;
  if (mode === "asking") return <Waiting title={p.title} onClose={p.onClose} />;
  // iPhone and iPad: Google's player inside a page stops after a few minutes there, so offer Drive itself.
  if (own && playsBetterInDrive()) return <Waiting title={p.title} onClose={p.onClose} drive={p.url} />;
  return (
    <RecordingPlayer
      previous={p.previous}
      next={p.next}
      guideLabel={parts.length ? "Parts and notes" : "My notes"}
      guide={driveAt(p.url, "00:00") ? <RecordingGuide recording={{ ...slot, key: recKey, url: p.url }} parts={parts} studentId={p.studentId} onOpen={onOpened} /> : null}
      fileId={fileId}
      url={p.url}
      title={p.title}
      sub={p.sub}
      onTime={onTime}
      onClose={p.onClose}
    />
  );
}

/** The phone's own "data saver" is on: Google's player drops the picture quality to use less, ours can't. */
const savingData = () => typeof navigator !== "undefined" && (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;

/** The moment before the class starts, or (with `drive`) the way in when only Google Drive can play it. */
function Waiting({ title, onClose, drive }: { title: string; onClose: () => void; drive?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-label={`${title} recording`}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none bg-black p-0 text-ink"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <button
        type="button"
        aria-label="Back to recordings"
        onClick={onClose}
        className="absolute left-1 top-[max(0.375rem,env(safe-area-inset-top))] inline-flex size-11 items-center justify-center rounded-full outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-brand"
      >
        <Icon.ArrowLeft />
      </button>
      <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
        {drive ? (
          <>
            <p className="max-w-xs text-lg font-bold tracking-tight">This class plays in Google Drive right now</p>
            <a href={drive} target="_blank" rel="noreferrer" className={buttonClasses()} onClick={onClose}>
              Open in Google Drive
            </a>
          </>
        ) : (
          <>
            <Spinner size={36} />
            <p className="max-w-xs text-base text-ink-2">{title}</p>
          </>
        )}
      </div>
    </dialog>
  );
}
