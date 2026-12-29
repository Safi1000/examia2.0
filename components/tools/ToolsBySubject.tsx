"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { MY_SUBJECTS, type MySubject } from "@/lib/my-subjects-list";
import { useMySubjects } from "@/lib/my-subjects";

export interface ToolRow {
  href: string;
  name: string;
  what: string;
  /** The page of the same tool for each syllabus that has one, by past paper code. */
  own?: Record<string, string>;
}
export interface ToolGroup {
  title: string;
  tools: ToolRow[];
}

const SUBJECTS = ["Accounting", "Business", "Economics"] as const;
type Subject = (typeof SUBJECTS)[number];
const focus = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold";
const isSubject = (x: string): x is Subject => (SUBJECTS as readonly string[]).includes(x);

function Rows({ tools, mine }: { tools: ToolRow[]; mine?: MySubject }) {
  return (
    <ul className="pc-surface divide-y divide-hairline overflow-hidden rounded-card">
      {tools.map((t) => {
        const own = mine && t.own?.[mine.code];
        return (
          <li key={t.href}>
            <Link prefetch={false} href={own || t.href} className={`row-link group flex min-h-16 items-center gap-4 px-5 py-4 focus-visible:outline-offset-[-2px] ${focus}`}>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold text-foreground">{t.name}</span>
                <span className="mt-1 block text-sm leading-relaxed tabular-nums text-muted-foreground">{own ? `For ${mine.name}` : t.what}</span>
              </span>
              <svg aria-hidden viewBox="0 0 20 20" className="h-5 w-5 shrink-0 text-faint transition-[color,transform] duration-150 group-hover:translate-x-0.5 group-hover:text-foreground motion-reduce:transition-none" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="m8 5 5 5-5 5" />
              </svg>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The tools, with one question on top. Unanswered, every group sits in its own
 * order (that is also what the server sends). Answered, that subject comes first and the
 * other two wait under one button.
 */
export function ToolsBySubject({ groups }: { groups: ToolGroup[] }) {
  const { codes, ready } = useMySubjects();
  const [subject, setSubject] = useState<Subject | null>(null);
  const [others, setOthers] = useState(false);
  const chosen = useRef(false);

  // The address wins, then the first kept subject. Read once, after load, and never over a tap.
  useEffect(() => {
    if (!ready || chosen.current) return;
    const t = setTimeout(() => {
      if (chosen.current) return;
      chosen.current = true;
      const asked = new URLSearchParams(window.location.search).get("subject") ?? "";
      const named = SUBJECTS.find((s) => s.toLowerCase() === asked.toLowerCase());
      setSubject(named ?? MY_SUBJECTS.find((s) => s.code === codes[0])?.subject ?? null);
    }, 0);
    return () => clearTimeout(t);
  }, [ready, codes]);

  const pick = (s: Subject) => {
    const next = subject === s ? null : s;
    chosen.current = true;
    setSubject(next);
    setOthers(false);
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${next ? `?subject=${next.toLowerCase()}` : ""}`);
  };

  const mine = subject ? MY_SUBJECTS.find((s) => s.code === codes.find((c) => MY_SUBJECTS.some((x) => x.code === c && x.subject === subject))) : undefined;
  const rest = subject ? groups.filter((g) => isSubject(g.title) && g.title !== subject) : [];
  const first = subject ? ["Plan and track", "Grades"].reduce<ToolGroup[]>((out, title) => [...groups.filter((g) => g.title === title), ...out], []) : groups;
  const shown = subject ? [...groups.filter((g) => g.title === subject), ...first] : first;

  const section = (g: ToolGroup) => (
    <section key={g.title} aria-label={g.title} className="mt-14">
      <h2 className="text-2xl font-bold leading-tight text-foreground md:text-3xl">{g.title}</h2>
      <div className="mt-6">
        <Rows tools={g.tools} mine={mine} />
      </div>
    </section>
  );

  return (
    <div>
      <div role="group" aria-labelledby="tools-subject" className="mt-10">
        <p id="tools-subject" className="text-base font-semibold text-foreground">
          What do you study?
        </p>
        <div className="mt-3 grid grid-cols-3 gap-2 sm:flex">
          {SUBJECTS.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={subject === s}
              onClick={() => pick(s)}
              className={`min-h-12 rounded-full border px-2 text-base font-semibold transition-colors duration-150 focus-visible:outline-offset-2 sm:px-6 ${subject === s ? "border-white/25 bg-white/[0.1] text-ink" : "border-hairline-strong text-muted-foreground hover:text-foreground"} ${focus}`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>
      {shown.map(section)}
      {rest.length > 0 &&
        (others ? (
          rest.map(section)
        ) : (
          <button
            type="button"
            onClick={() => setOthers(true)}
            className={`mt-10 inline-flex min-h-11 items-center text-lg font-semibold text-body underline decoration-hairline-strong underline-offset-4 transition-colors duration-150 hover:text-ink focus-visible:outline-offset-2 ${focus}`}
          >
            Tools for other subjects
          </button>
        ))}
    </div>
  );
}
