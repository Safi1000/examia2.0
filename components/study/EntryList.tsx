"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { dayCalendar, type DayEvent } from "@/lib/ics";
import { Chips } from "./YourResult";

export interface EntryPaper {
  num: number;
  /** YYYY-MM-DD */
  date: string;
  /** "19 May" */
  day: string;
  stage: "AS" | "A2" | null;
}
export interface EntryChoice {
  code: string;
  subject: string;
  /** "O Level", "IGCSE" or "AS and A Level" */
  level: string;
  /** In date order. */
  papers: EntryPaper[];
  /** The past papers to practise with. */
  practice: string;
}

type Stage = "AS" | "A2" | "all";
interface Picked {
  codes: string[];
  stages: Record<string, Stage>;
}

const NONE: Picked = { codes: [], stages: {} };
/** Kept for this tab only: a phone often drops a page while another one is open. */
const KEY = "ht-entry-list";
const focus = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";
const link = `font-semibold text-ink underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:decoration-current ${focus}`;

const hasStages = (c: EntryChoice) => c.papers.some((p) => p.stage);

/**
 * The list a family takes into the registration system: each subject with its
 * code and exam dates. Nothing is sent anywhere unless the visitor shares it.
 */
export function EntryList({
  choices,
  series,
  deadline,
}: {
  choices: EntryChoice[];
  /** "May/June 2027" */
  series: string;
  /** The date to register and pay by, or null once entries have closed. */
  deadline: { date: string; words: string; late: boolean } | null;
}) {
  const [picked, setPicked] = useState<Picked>(NONE);
  const [note, setNote] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const v = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Picked | null;
        if (v && Array.isArray(v.codes)) setPicked({ codes: v.codes.filter((c) => choices.some((x) => x.code === c)), stages: v.stages && typeof v.stages === "object" ? v.stages : {} });
      } catch {
        // Storage blocked: the list still works while the page is open.
      }
    }, 0);
    return () => clearTimeout(t);
  }, [choices]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const change = (next: Picked) => {
    setPicked(next);
    setNote("");
    try {
      sessionStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // Same as above.
    }
  };
  const toggle = (code: string) => change({ ...picked, codes: picked.codes.includes(code) ? picked.codes.filter((c) => c !== code) : [...picked.codes, code] });

  // Always in the order of the choices, however they were tapped.
  const mine = choices
    .filter((c) => picked.codes.includes(c.code))
    .map((c) => {
      const stage = picked.stages[c.code];
      const asks = hasStages(c) && !stage;
      return { c, asks, stage, papers: asks ? [] : c.papers.filter((p) => !hasStages(c) || stage === "all" || p.stage === stage) };
    });
  const levels = [...new Set(choices.map((c) => c.level))];
  const twice = [...new Set(mine.map((m) => m.c.subject))].filter((s) => ["O Level", "IGCSE"].every((l) => mine.some((m) => m.c.subject === s && m.c.level === l)));
  const waiting = mine.some((m) => m.asks);

  const name = (c: EntryChoice, stage?: Stage) => `${stage === "AS" ? "AS Level" : c.level} ${c.subject}`;
  const dates = (papers: EntryPaper[]) => papers.map((p) => `Paper ${p.num} on ${p.day}`).join(", ");
  const byDate = mine.flatMap((m) => m.papers.map((p) => ({ ...p, c: m.c, stage: m.stage }))).sort((a, b) => a.date.localeCompare(b.date));
  const shared = [...new Set(byDate.map((p) => p.date))].map((d) => byDate.filter((p) => p.date === d)).filter((x) => x.length > 1);
  const by = deadline ? (deadline.late ? `Late entry: register and pay by ${deadline.words}. It costs more.` : `Register and pay by ${deadline.words}.`) : null;

  const say = (words: string) => {
    setNote(words);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setNote(""), 4000);
  };
  const send = async () => {
    const url = `${window.location.origin}${window.location.pathname}#your-list`;
    const text = [
      `My subjects for ${series}`,
      "",
      ...mine.map((m) => `${name(m.c, m.stage)}, code ${m.c.code}. ${dates(m.papers)}${m.stage === "A2" ? " (AS carried forward)" : ""}`),
      "",
      ...(by ? [by] : []),
      "Exam dates are for Pakistan. Check them on the Statement of Entry.",
    ].join("\n");
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "My list for registration", text, url });
        return;
      } catch (e) {
        // Closing the share sheet is not a problem to fix.
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(`${text}\n\n${url}`);
      say("Copied");
    } catch {
      say("I could not copy it. Take a screenshot instead.");
    }
  };
  const calendar = () => {
    const events: DayEvent[] = [
      ...(deadline ? [{ id: `entry-${deadline.date}`, date: deadline.date, title: `Last day to register and pay for ${series}`, note: "British Council Pakistan, Cambridge exams. Check the date in SRS.", remind: 7 }] : []),
      ...byDate.map((p) => ({ id: `${p.c.code}-${p.num}-${p.date}`, date: p.date, title: `${name(p.c, p.stage)} Paper ${p.num}`, note: `Code ${p.c.code}. Check the time on your Statement of Entry.` })),
    ];
    const file = URL.createObjectURL(new Blob([dayCalendar(events)], { type: "text/calendar;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = file;
    a.download = "my-exam-dates.ics";
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(file), 10_000);
    say("Open the file to add the dates");
  };

  return (
    <div>
      <div className="space-y-6">
        {levels.map((level) => (
          <fieldset key={level} className="min-w-0">
            <legend className="text-base font-semibold text-foreground">{level}</legend>
            <div className="mt-3 grid grid-cols-3 gap-2 sm:max-w-xl">
              {choices
                .filter((c) => c.level === level)
                .map((c) => (
                  <button
                    key={c.code}
                    type="button"
                    aria-pressed={picked.codes.includes(c.code)}
                    onClick={() => toggle(c.code)}
                    className={`min-h-16 rounded-tile border px-1 py-2.5 text-center transition-colors duration-150 ${
                      picked.codes.includes(c.code) ? "border-white/25 bg-white/[0.1] text-ink" : "border-hairline-strong text-muted-foreground hover:text-foreground"
                    } ${focus}`}
                  >
                    <span className="block text-base font-semibold">{c.subject}</span>
                    <span className="mt-0.5 block text-base tabular-nums">{c.code}</span>
                  </button>
                ))}
            </div>
          </fieldset>
        ))}
        {mine
          .filter((m) => hasStages(m.c))
          .map((m) => (
            <Chips<Stage>
              key={m.c.code}
              legend={`Which ${m.c.subject} papers?`}
              options={[
                { value: "AS", label: "AS only" },
                { value: "A2", label: "A2 only, AS carried forward" },
                { value: "all", label: "All four papers" },
              ]}
              value={m.stage ?? null}
              onChange={(v) => change({ ...picked, stages: { ...picked.stages, [m.c.code]: v } })}
            />
          ))}
      </div>

      <div aria-live="polite" className="mt-9">
        {!mine.length ? (
          <p className="text-lg text-muted-foreground">Your list will appear here.</p>
        ) : (
          <>
            <ul className="space-y-5">
              {mine.map((m) => (
                <li key={m.c.code}>
                  <p className="text-lg font-semibold tabular-nums text-foreground">
                    {name(m.c, m.stage)}, code {m.c.code}
                  </p>
                  <p className="mt-0.5 text-lg tabular-nums leading-relaxed text-body">{m.asks ? "Pick which papers above." : `${dates(m.papers)}.`}</p>
                </li>
              ))}
            </ul>
            {twice.map((s) => (
              <p key={s} className="mt-5 text-lg leading-relaxed text-foreground">
                {s}: pick O Level or IGCSE. Cambridge does not allow both in one session.
              </p>
            ))}
            {!twice.length && shared.length > 0 && (
              <p className="mt-5 text-lg leading-relaxed text-body">
                You have more than one paper on {shared.map((x) => x[0].day).join(" and ")}. Check the times on the Statement of Entry.
              </p>
            )}
            {by && <p className="mt-6 text-lg font-semibold leading-relaxed text-foreground">{by}</p>}
            <p className="mt-2 text-base leading-relaxed text-muted-foreground">These exam dates are for Pakistan. Check them on the Statement of Entry.</p>
          </>
        )}
      </div>

      {mine.length > 0 && !waiting && !twice.length && (
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <button type="button" onClick={send} className={`inline-flex min-h-12 items-center justify-center rounded-full bg-gold px-7 text-base font-semibold text-band-b transition-colors duration-150 hover:bg-gold-hover ${focus}`}>
            Send this list
          </button>
          {/* The phone app cannot open a downloaded file, so the button stays on the website. */}
          <button type="button" onClick={calendar} className={`web-only inline-flex min-h-12 items-center justify-center rounded-full border border-hairline-strong px-7 text-base font-semibold text-foreground transition-colors duration-150 hover:border-white/25 ${focus}`}>
            Add the dates to my calendar
          </button>
        </div>
      )}
      <p role="status" className="mt-3 min-h-6 text-base text-muted-foreground">
        {note}
      </p>
      <p className="mt-2 text-lg text-body">
        <Link href={mine[0]?.c.practice ?? "/past-papers"} prefetch={false} className={`inline-flex min-h-11 items-center ${link}`}>
          Practise with the real papers
        </Link>
      </p>
    </div>
  );
}
