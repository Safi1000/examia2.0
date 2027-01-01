"use client";

import { useRef, useState } from "react";
import { Button, Label } from "@/components/ui";
import { schemeProblem, type Scheme } from "@/lib/homework-scheme";

/** The mark scheme that goes with a homework, on both ways of setting it. Students never see it. */
export function SchemeField({ scheme, onPick, saved = false, papers = false, disabled }: { scheme: Scheme | null; onPick: (s: Scheme | null) => void; /** One is on this homework already. */ saved?: boolean; /** Past paper questions bring Cambridge's own. */ papers?: boolean; disabled?: boolean }) {
  const file = useRef<HTMLInputElement>(null);
  const [wrong, setWrong] = useState("");
  const name = scheme ? (typeof scheme === "string" ? "Copied from the other homework" : scheme.name) : saved ? "Mark scheme saved" : "";
  return (
    <div>
      <Label>{papers ? "Mark scheme for your own worksheet (optional)" : "Mark scheme"}</Label>
      <p className="mb-2 text-sm text-ink-3">{papers ? "The Cambridge mark scheme for each past paper question is already there." : "A PDF. Students never see it."}</p>
      <input
        ref={file}
        type="file"
        accept="application/pdf"
        className="sr-only"
        tabIndex={-1}
        aria-label="Attach the mark scheme PDF"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          const why = schemeProblem(f);
          setWrong(why);
          if (!why) onPick(f);
        }}
      />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {name && <span className="min-w-0 break-words text-base font-semibold text-ink">{name}</span>}
        <Button variant="secondary" size="sm" type="button" disabled={disabled} onClick={() => file.current?.click()}>{name ? "Replace" : "Attach mark scheme"}</Button>
        {scheme && <button type="button" disabled={disabled} onClick={() => onPick(null)} className="inline-flex min-h-11 items-center px-1 text-sm font-semibold text-ink-3 hover:text-ink">Remove</button>}
      </div>
      {wrong && <p role="alert" className="mt-1 text-sm font-medium text-error">{wrong}</p>}
    </div>
  );
}
