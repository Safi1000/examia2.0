/** The player's own icons, in the same line style as components/ui/Icons. */
const Line = ({ children, className = "h-6 w-6" }: { children: React.ReactNode; className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {children}
  </svg>
);
type P = { className?: string };

export const PlayIcon = ({ className = "h-7 w-7" }: P) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
    <path d="M7.5 4.9c0-1 1.1-1.6 2-1.1l10.6 6.9c.8.5.8 1.7 0 2.2L9.5 19.9c-.9.6-2-.1-2-1.1z" />
  </svg>
);
export const PauseIcon = ({ className = "h-7 w-7" }: P) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
    <rect x="6" y="4.5" width="4.2" height="15" rx="1.3" />
    <rect x="13.8" y="4.5" width="4.2" height="15" rx="1.3" />
  </svg>
);
/** Ten seconds back, or (flip) forward. */
export const TenIcon = ({ className, flip }: P & { flip?: boolean }) => (
  <Line className={className}>
    <g transform={flip ? "translate(24 0) scale(-1 1)" : undefined}>
      <path d="M4.5 12a7.5 7.5 0 1 0 2.7-5.8" />
      <path d="M7.8 2.7 7 6.4l3.7.8" />
    </g>
    <text x="12" y="15" textAnchor="middle" fontSize="7.5" fontWeight="700" fill="currentColor" stroke="none">
      10
    </text>
  </Line>
);
export const BoardIcon = ({ className }: P) => (
  <Line className={className}>
    <rect x="3" y="4.5" width="18" height="13" rx="2" />
    <path d="M9 21l3-3.5 3 3.5" />
    <circle cx="16.8" cy="13.3" r="1.7" />
  </Line>
);
export const WholeIcon = ({ className }: P) => (
  <Line className={className}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="M15.5 5v14" />
  </Line>
);
export const FullIcon = ({ className, on }: P & { on?: boolean }) => (
  <Line className={className}>
    {on ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /> : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}
  </Line>
);
export const NoteIcon = ({ className }: P) => (
  <Line className={className}>
    <path d="M4 20h4L19 9l-4-4L4 16v4ZM13 7l4 4" />
  </Line>
);
export const ChatIcon = ({ className }: P) => (
  <Line className={className}>
    <path d="M20 11.5a7.5 7.5 0 0 1-11 6.6L4.5 19.5 6 15.4A7.5 7.5 0 1 1 20 11.5Z" />
  </Line>
);
export const DotsIcon = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className ?? "h-6 w-6"} fill="currentColor" aria-hidden>
    <circle cx="5.5" cy="12" r="1.7" />
    <circle cx="12" cy="12" r="1.7" />
    <circle cx="18.5" cy="12" r="1.7" />
  </svg>
);
export const SoundIcon = ({ className, off }: P & { off?: boolean }) => (
  <Line className={className}>
    <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4Z" />
    {off ? <path d="m16 9.5 5 5M21 9.5l-5 5" /> : <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" />}
  </Line>
);
export const SpeedIcon = ({ className }: P) => (
  <Line className={className}>
    <path d="M4.5 17a8.5 8.5 0 1 1 15 0" />
    <path d="m12 14 3.8-4.8" />
  </Line>
);
