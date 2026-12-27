/**
 * The icons of the student bar (27 Dec 2026): solid shapes in two tones, a body and one detail. At rest both
 * are grey; on the open page the body is off white and the detail is gold. The phone app draws the same
 * shapes (mobile-1.2/scripts/nav-icons.mjs): change both together. 28px grid.
 */
import { useId } from "react";
import { cn } from "@/lib/cn";

type P = { active?: boolean; /** On the gold disc of a live class: dark, with a gold lens. */ live?: boolean; className?: string };

function Shape({ active, live, className, body, detail, cut }: P & { body: React.ReactNode; detail: React.ReactNode; /** Taken out of the body, so the bar shows through. */ cut?: React.ReactNode }) {
  const id = useId();
  return (
    <svg viewBox="0 0 28 28" aria-hidden className={cn("h-7 w-7 shrink-0", className)}>
      {cut && (
        <mask id={id}>
          <rect width="28" height="28" fill="#fff" />
          <g color="#000">{cut}</g>
        </mask>
      )}
      <g mask={cut ? `url(#${id})` : undefined} className={live ? "text-on-brand" : active ? "text-ink" : "text-[#9BA3A8]"}>
        {body}
      </g>
      <g className={live || active ? "text-brand" : "text-[#D5D9DB]"}>{detail}</g>
    </svg>
  );
}

export const BarIcon = {
  Home: function Home(p: P) {
    return (
      <Shape
        {...p}
        body={
          <>
            <path d="M12.6 3.7a2.2 2.2 0 012.8 0l8.3 6.9a2.2 2.2 0 01.8 1.7v9.5a2.8 2.8 0 01-2.8 2.8H6.3a2.8 2.8 0 01-2.8-2.8v-9.5a2.2 2.2 0 01.8-1.7z" fill="currentColor" />
          </>
        }
        detail={
          <>
            <path d="M10.9 24.6v-5.4a3.1 3.1 0 016.2 0v5.4z" fill="currentColor" />
          </>
        }
      />
    );
  },
  Notes: function Notes(p: P) {
    return (
      <Shape
        {...p}
        body={
          <>
            <path d="M13.1 7.3C10.7 5.7 7.7 5 4.6 5.1A1.7 1.7 0 003 6.8v13.3a1.7 1.7 0 001.7 1.7c3 0 6 .8 8.4 2.3z" fill="currentColor" />
            <path d="M14.9 7.3c2.4-1.6 5.4-2.3 8.5-2.2A1.7 1.7 0 0125 6.8v13.3a1.7 1.7 0 01-1.7 1.7c-3 0-6 .8-8.4 2.3z" fill="currentColor" />
          </>
        }
        detail={
          <>
            <path d="M17.8 4.2h4.4v9.3l-2.2-1.7-2.2 1.7z" fill="currentColor" />
          </>
        }
        cut={
          <>
            <path d="M6 10.3c1.5.1 2.9.4 4.2.9M6 14.5c1.5.1 2.9.4 4.2.9" fill="none" strokeWidth="1.7" strokeLinecap="round" stroke="currentColor" />
          </>
        }
      />
    );
  },
  Classes: function Classes(p: P) {
    return (
      <Shape
        {...p}
        body={
          <>
            <rect x="2.4" y="6.6" width="16.4" height="14.8" rx="4.2" fill="currentColor" />
            <path d="M20.5 12.4l3.5-2.5a1.1 1.1 0 011.7.9v6.4a1.1 1.1 0 01-1.7.9l-3.5-2.5z" fill="currentColor" />
          </>
        }
        detail={
          <>
            <circle cx="10.6" cy="14" r="3.3" fill="currentColor" />
          </>
        }
      />
    );
  },
  Tests: function Tests(p: P) {
    return (
      <Shape
        {...p}
        body={
          <>
            <path d="M9.3 5.2H8.2A3.2 3.2 0 005 8.4v13.4A3.2 3.2 0 008.2 25h11.6a3.2 3.2 0 003.2-3.2V8.4a3.2 3.2 0 00-3.2-3.2h-1.1v.4a2.6 2.6 0 01-2.6 2.6h-4.2a2.6 2.6 0 01-2.6-2.6z" fill="currentColor" />
            <rect x="11" y="2.9" width="6" height="3.6" rx="1.5" fill="currentColor" />
          </>
        }
        detail={
          <>
            <path d="M9.9 16.2l3 3 5.3-6" fill="none" strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round" stroke="currentColor" />
          </>
        }
      />
    );
  },
  Topics: function Topics(p: P) {
    return (
      <Shape
        {...p}
        body={
          <>
            <rect x="2.9" y="14.7" width="10.4" height="9.9" rx="2.7" fill="currentColor" />
            <rect x="14.7" y="14.7" width="10.4" height="9.9" rx="2.7" fill="currentColor" />
          </>
        }
        detail={
          <>
            <rect x="8.8" y="3.4" width="10.4" height="9.9" rx="2.7" fill="currentColor" />
          </>
        }
      />
    );
  },
};
