import wordmark from "@/logo/wordmark.svg";
import { cn } from "@/lib/cn";

/**
 * The official HamzaTeaches logo — statically imported from the project's
 * `logo/` folder, which is the single source of truth. The bundler resolves the
 * import to a hashed, served URL, so nothing is copied into `public/` and the
 * site always reflects whatever image sits in that folder.
 *
 * Plain <img> (the project does not use next/image); height is set by callers
 * and width stays `auto` with `object-contain`, so the aspect ratio is never
 * stretched or cropped.
 *
 * Since 27 Dec 2026 it is the flat gold wordmark, a drawing (SVG, about 5 KB
 * sent), so one file is sharp at every size and on every screen. The masters
 * and the other versions live in "logo-pack/" beside the site folder.
 * logo-web.png is the same drawing as a picture, in the same 480 x 223 frame,
 * for places that cannot use an SVG (PDFs, share pictures). logo.png is the
 * old shiny logo, kept but no longer used.
 */
const ALT = "Hamza Teaches";
/** Next types .svg imports loosely, so the shape is stated here. */
const logo: { src: string; width: number; height: number } = wordmark;

export function Logo({ className }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={logo.src} alt={ALT} width={logo.width} height={logo.height} decoding="async" className={cn("w-auto object-contain", className)} />
  );
}

// The lettering sits at 23..461 x 71..143 inside its 480 x 223 frame: the rest is
// empty space. LogoTight lays out by the box below, so a height set by a caller
// gives the same width as before; the lettering stands about 3 units taller than
// the box, top and bottom, which the clip lets through. The file is never changed.
const TRIM = { x: 23, y: 74, w: 438, h: 67 };

/** The wordmark with its empty margins cropped away. Height sets the lettering size. */
export function LogoTight({ className }: { className?: string }) {
  return (
    <span
      className={cn("relative inline-block", className)}
      style={{ aspectRatio: `${TRIM.w} / ${TRIM.h}`, clipPath: "inset(-7% 0)" }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={logo.src}
        alt={ALT}
        decoding="async"
        className="absolute max-w-none"
        style={{
          width: `${(logo.width / TRIM.w) * 100}%`,
          left: `${(-TRIM.x / TRIM.w) * 100}%`,
          top: `${(-TRIM.y / TRIM.h) * 100}%`,
        }}
      />
    </span>
  );
}
