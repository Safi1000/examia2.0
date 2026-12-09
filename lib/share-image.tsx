import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * The picture that shows when a link is shared (WhatsApp, Instagram DMs,
 * Facebook, iMessage, X). One look for every page: the wordmark, the page's
 * own words in Inter Tight, and Hamza's cut-out portrait on dotted paper with
 * one gold line climbing behind them (Hamza picked this look on 9 Dec 2026).
 *
 * Fonts, logo and photo are read from assets/og at build time, so the images
 * are made once and served as plain files. The drawing is saved as a JPEG:
 * with a photo in it a PNG is about 500 KB, and WhatsApp skips heavy pictures.
 */
export const SHARE_SIZE = { width: 1200, height: 630 };
export const SHARE_TYPE = "image/jpeg";

const BG = "#202427";
const INK = "#F0EDE8";
const MUTED = "#B0B6BB";
const GOLD = "#FBC159";
const DOT = "#343A40";

const dir = join(process.cwd(), "assets/og");
let assets: Promise<{ bold: Buffer; medium: Buffer; logo: string; photo: string }> | null = null;

function load() {
  assets ??= (async () => {
    const [bold, medium, logo, photo] = await Promise.all([
      readFile(join(dir, "InterTight-800.ttf")),
      readFile(join(dir, "InterTight-500.ttf")),
      readFile(join(dir, "logo.png"), "base64"),
      readFile(join(dir, "hamza-cut.png"), "base64"),
    ]);
    return { bold, medium, logo: `data:image/png;base64,${logo}`, photo: `data:image/png;base64,${photo}` };
  })();
  return assets;
}

export type ShareImage = {
  /** The big line. */
  title: string;
  /** One calm line under the title. */
  line?: string;
  /** Small gold label above the title (articles: subject and level). */
  label?: string;
  /** Bottom left; defaults to the site address. */
  foot?: string;
};

function titleSize(title: string) {
  if (title.length <= 44) return 70;
  if (title.length <= 64) return 58;
  if (title.length <= 90) return 50;
  return 44;
}

const pen = { fill: "none", stroke: GOLD, strokeWidth: 9, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

/** Dotted paper, and the gold line that climbs behind the portrait into the arrow. */
function backdrop() {
  const dots = [];
  for (let y = 15; y < 630; y += 30) for (let x = 15; x < 1200; x += 30) dots.push(<circle key={`${x}-${y}`} cx={x} cy={y} r={1.7} fill={DOT} />);
  return (
    <svg width="1200" height="630" viewBox="0 0 1200 630" style={{ position: "absolute", left: 0, top: 0 }}>
      {dots}
      <path
        {...pen}
        d="M392 618 C430 612 452 590 498 594 C548 598 566 566 612 560 C652 555 672 528 706 508 C790 460 860 330 930 300 C990 274 1040 220 1080 170 C1104 140 1126 112 1150 84"
      />
      <path {...pen} d="M1150 84 L1098 92 M1150 84 L1146 136" />
      <circle cx={498} cy={594} r={9} fill={GOLD} />
      <circle cx={612} cy={560} r={9} fill={GOLD} />
    </svg>
  );
}

export async function shareImage({ title, line, label, foot }: ShareImage) {
  const a = await load();
  const size = titleSize(title);
  const drawn = new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          background: BG,
          color: INK,
          fontFamily: "Inter Tight",
        }}
      >
        {backdrop()}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={a.photo}
          alt=""
          width={610}
          height={610}
          style={{ position: "absolute", right: -30, bottom: 0 }}
        />
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            width: 700,
            height: "100%",
            padding: "44px 0 56px 76px",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={a.logo} alt="" width={280} height={130} style={{ marginLeft: -10 }} />
          <div style={{ display: "flex", flexDirection: "column" }}>
            {label ? (
              <div style={{ display: "flex", fontSize: 24, fontWeight: 500, color: GOLD, marginBottom: 18 }}>
                {label}
              </div>
            ) : null}
            <div
              style={{
                display: "flex",
                fontSize: size,
                fontWeight: 800,
                lineHeight: 1.06,
                letterSpacing: size >= 58 ? -1.5 : -1,
                maxWidth: 610,
              }}
            >
              {title}
            </div>
            {line ? (
              <div style={{ display: "flex", marginTop: 24, fontSize: 30, fontWeight: 500, color: MUTED, maxWidth: 580 }}>
                {line}
              </div>
            ) : null}
          </div>
          <div style={{ display: "flex", fontSize: 26, fontWeight: 500, color: GOLD }}>
            {foot ?? "hamzateaches.com"}
          </div>
        </div>
      </div>
    ),
    {
      ...SHARE_SIZE,
      fonts: [
        { name: "Inter Tight", data: a.bold, weight: 800, style: "normal" },
        { name: "Inter Tight", data: a.medium, weight: 500, style: "normal" },
      ],
    },
  );

  const png = Buffer.from(await drawn.arrayBuffer());
  try {
    const sharp = (await import("sharp")).default;
    const jpeg = await sharp(png).jpeg({ quality: 88, chromaSubsampling: "4:4:4", mozjpeg: true }).toBuffer();
    return new Response(new Uint8Array(jpeg), { headers: { "Content-Type": SHARE_TYPE } });
  } catch {
    // No image tool on this machine: the PNG still works, it is only heavier.
    return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png" } });
  }
}
