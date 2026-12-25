/** The phone app in its two stores (both live, checked 25 Dec 2026). */
export const APP_STORE = "https://apps.apple.com/app/hamza-teaches/id6836979636";
export const GOOGLE_PLAY = "https://play.google.com/store/apps/details?id=com.hamzateaches.app";

const link =
  "inline-flex min-h-11 items-center font-semibold text-foreground underline decoration-gold/60 underline-offset-4 transition-colors hover:decoration-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

/**
 * One quiet line under the past papers: they are in the free app too. Not shown
 * inside the app itself (web-only, see app/globals.css).
 */
export function AppLine({ className = "" }: { className?: string }) {
  return (
    <p className={`web-only text-base leading-relaxed text-muted-foreground ${className}`}>
      Past papers are in my free app too, for{" "}
      <a href={APP_STORE} target="_blank" rel="noopener noreferrer" className={link}>
        iPhone
      </a>{" "}
      and{" "}
      <a href={GOOGLE_PLAY} target="_blank" rel="noopener noreferrer" className={link}>
        Android
      </a>
      .
    </p>
  );
}
