import type { Place } from "@/lib/site-menu";

/**
 * The menu's icons: solid shapes in two tones, a body and one detail, the same family as the
 * student bar (components/nav/BarIcons.tsx). Colours come from site-menu.css. 28px grid.
 */
const fill = { fill: "currentColor" } as const;
const line = { fill: "none", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round" } as const;

const SHAPE: Record<Place, { body: React.ReactNode; detail: React.ReactNode }> = {
  papers: {
    // The two lines of writing are holes in the page, so the bar shows through.
    body: (
      <path
        {...fill}
        fillRule="evenodd"
        d="M8.2 3.4h7.3v4.9a3 3 0 0 0 3 3h4.9v10.3a3.2 3.2 0 0 1-3.2 3.2H8.2A3.2 3.2 0 0 1 5 21.6V6.6a3.2 3.2 0 0 1 3.2-3.2zM9.6 14.35a.95.95 0 0 0 0 1.9h8.8a.95.95 0 0 0 0-1.9zM9.6 18.65a.95.95 0 0 0 0 1.9h5.6a.95.95 0 0 0 0-1.9z"
      />
    ),
    detail: <path {...fill} d="M17.6 3.9c0-.5.6-.8 1-.4l4.3 4.3c.4.4.1 1.1-.4 1.1h-3.3a1.6 1.6 0 0 1-1.6-1.6z" />,
  },
  topics: {
    body: (
      <>
        <rect x="2.9" y="14.7" width="10.4" height="9.9" rx="2.7" {...fill} />
        <rect x="14.7" y="14.7" width="10.4" height="9.9" rx="2.7" {...fill} />
      </>
    ),
    detail: <rect x="8.8" y="3.4" width="10.4" height="9.9" rx="2.7" {...fill} />,
  },
  search: {
    body: <circle cx="12.2" cy="12.2" r="7.6" {...line} strokeWidth="3.4" />,
    detail: <path d="M19.6 19.6l4 4" {...line} strokeWidth="4" />,
  },
  grades: {
    body: <path d="M4.6 23.2L10.8 6.6h.8l6.2 16.6M7 17.7h8.4" {...line} strokeWidth="3.5" />,
    detail: <path d="M21.6 4.2v7M18.6 5.95l6 3.5M24.6 5.95l-6 3.5" {...line} strokeWidth="2.3" />,
  },
  more: {
    body: (
      <>
        <circle cx="5.6" cy="14" r="3" {...fill} />
        <circle cx="14" cy="14" r="3" {...fill} />
      </>
    ),
    detail: <circle cx="22.4" cy="14" r="3" {...fill} />,
  },
};

export function MenuIcon({ place }: { place: Place }) {
  return (
    <svg viewBox="0 0 28 28" aria-hidden className="sm-icon">
      <g className="sm-body">{SHAPE[place].body}</g>
      <g className="sm-detail">{SHAPE[place].detail}</g>
    </svg>
  );
}
