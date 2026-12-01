"use client";

import { useEffect, useState } from "react";

/**
 * "My mark" for one part of a question, kept on this device only. Every part
 * on the page shares one saved record, so the total adds itself.
 */

type Marks = Record<string, number>;
const KEY = (id: string) => `ht-qmark:${id}`;
const EVENT = "ht-qmark";

function read(id: string): Marks {
  try {
    return JSON.parse(localStorage.getItem(KEY(id)) ?? "{}") as Marks;
  } catch {
    return {};
  }
}
function write(id: string, m: Marks) {
  try {
    localStorage.setItem(KEY(id), JSON.stringify(m));
  } catch {}
  window.dispatchEvent(new CustomEvent(EVENT, { detail: id }));
}

function useMarks(id: string) {
  const [m, setM] = useState<Marks>({});
  useEffect(() => {
    const load = () => setM(read(id));
    load();
    window.addEventListener(EVENT, load);
    return () => window.removeEventListener(EVENT, load);
  }, [id]);
  return m;
}

const step =
  "grid size-11 place-items-center rounded-full text-xl text-foreground transition-colors duration-150 hover:bg-white/[0.06] disabled:opacity-30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

export function SelfMark({ id, part, max }: { id: string; part: string; max: number }) {
  const m = useMarks(id);
  const v = m[part];
  const set = (n: number) => write(id, { ...read(id), [part]: Math.max(0, Math.min(max, n)) });
  return (
    <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
      <span className="text-sm font-medium text-muted-foreground">My mark for {part}</span>
      <div className="flex items-center gap-1" role="group" aria-label={`My mark for ${part}, out of ${max}`}>
        <button type="button" className={step} onClick={() => set((v ?? 1) - 1)} disabled={v === undefined || v === 0} aria-label="One mark less">
          −
        </button>
        <span className="min-w-[4.5rem] text-center text-base tabular-nums text-foreground" aria-live="polite">
          {v === undefined ? (
            <span className="text-muted-foreground">? of {max}</span>
          ) : (
            <>
              <span className="font-semibold">{v}</span> of {max}
            </>
          )}
        </span>
        <button type="button" className={step} onClick={() => set((v ?? -1) + 1)} disabled={v === max} aria-label="One mark more">
          +
        </button>
      </div>
      {v === undefined && (
        <span className="flex gap-2">
          <button type="button" onClick={() => set(max)} className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-semibold text-foreground underline decoration-hairline-strong underline-offset-4 hover:decoration-foreground">
            Full marks
          </button>
          <button type="button" onClick={() => set(0)} className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-semibold text-muted-foreground underline decoration-hairline-strong underline-offset-4 hover:text-foreground">
            None
          </button>
        </span>
      )}
    </div>
  );
}

export function SelfMarkTotal({ id, parts, total }: { id: string; parts: string[]; total: number }) {
  const m = useMarks(id);
  const done = parts.filter((p) => m[p] !== undefined);
  if (!done.length) return null;
  const got = done.reduce((a, p) => a + m[p], 0);
  const left = parts.length - done.length;
  return (
    <div className="mt-14 flex flex-wrap items-baseline gap-x-5 gap-y-2" aria-live="polite">
      <p className="text-2xl font-extrabold tracking-tight text-foreground">
        My total: <span className="tabular-nums text-gold">{got}</span>
        <span className="text-muted-foreground"> of {total}</span>
      </p>
      {left > 0 && <p className="text-sm text-muted-foreground">{left} part{left === 1 ? "" : "s"} still to mark</p>}
      <button type="button" onClick={() => write(id, {})} className="inline-flex min-h-11 items-center text-sm font-semibold text-muted-foreground underline decoration-hairline-strong underline-offset-4 hover:text-foreground">
        Start again
      </button>
    </div>
  );
}
