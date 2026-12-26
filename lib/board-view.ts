/**
 * Finding the board inside a Meet recording. While the board is shared, Meet
 * keeps a strip on the right for the camera and leaves dark bars above and
 * below, so the board fills only about 60% of the picture. From a small copy of
 * the frame this works out where the board is, and where the one camera is, so
 * the player can fill the screen with the board and keep the face in a corner.
 * No answer (null) means: show the picture as it is.
 */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface BoardView {
  board: Box;
  /** The single camera tile, or null (none, or several people). */
  face: Box | null;
}

/** Size of the small copy that is looked at. */
export const LOOK_W = 160;
export const LOOK_H = 90;
/** Meet gives the shared screen three quarters of the width. */
const SPLIT = 0.75;

export function findBoard(px: Uint8ClampedArray, w = LOOK_W, h = LOOK_H): BoardView | null {
  const luma = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    return 0.3 * px[i] + 0.59 * px[i + 1] + 0.11 * px[i + 2];
  };
  const split = Math.round(w * SPLIT);
  // The strip: black, apart from the camera tile(s). Rows of it that are lit:
  const lit: boolean[] = [];
  for (let y = 0; y < h; y++) {
    let bright = 0;
    for (let x = split + 2; x < w - 1; x++) if (luma(x, y) > 22) bright++;
    lit.push(bright > (w - split) * 0.12);
  }
  const litRows = lit.filter(Boolean).length;
  // Mostly lit: the camera or the screen fills the whole picture. (An empty strip is fine: nobody's camera is on.)
  if (litRows > h * 0.62) return null;
  // Its top and bottom edges are always black when it really is Meet's strip.
  const edge = Math.round(h * 0.06);
  if (lit.slice(0, edge).some(Boolean) || lit.slice(h - edge).some(Boolean)) return null;

  // The bars: rows that are one flat dark colour, the same as the corner's.
  const flat = (y: number) => {
    const c = luma(2, y);
    if (c > 40) return false;
    for (let x = 1; x < split - 1; x++) if (Math.abs(luma(x, y) - c) > 7) return false;
    return Math.abs(c - luma(2, 0)) <= 7;
  };
  let top = 0;
  while (top < h / 2 && flat(top)) top++;
  let bottom = h;
  while (bottom > h / 2 && flat(bottom - 1)) bottom--;
  // All dark (a pause between slides), or a sliver: not a board.
  if ((bottom - top) / h < 0.45) return null;
  // A real board starts and stops all along its edge. A name and a round profile picture (cameras off) don't.
  const across = (y: number) => {
    const c = luma(2, 0);
    let n = 0;
    for (let x = 1; x < split - 1; x++) if (Math.abs(luma(x, y) - c) > 3) n++;
    return n / (split - 2);
  };
  if (across(top) < 0.5 || across(bottom - 1) < 0.5) return null;

  // One lit stretch about a quarter of the height is one camera.
  let face: Box | null = null;
  const from = lit.indexOf(true);
  if (from >= 0) {
    const to = lit.lastIndexOf(true) + 1;
    const solid = litRows / (to - from);
    const tall = (to - from) / h;
    if (solid > 0.85 && tall > 0.15 && tall < 0.34) face = { x: SPLIT, y: from / h, w: 1 - SPLIT, h: tall };
  }
  return { board: { x: 0, y: top / h, w: SPLIT, h: (bottom - top) / h }, face };
}

/** Same picture as before, give or take a row? Then nothing should move. */
export const sameView = (a: BoardView | null, b: BoardView | null) => {
  if (!a || !b) return a === b;
  const near = (p: Box, q: Box) => Math.abs(p.y - q.y) < 0.03 && Math.abs(p.h - q.h) < 0.03;
  return near(a.board, b.board) && !!a.face === !!b.face && (!a.face || !b.face || near(a.face, b.face));
};

/** Whole picture. */
export const FULL: Box = { x: 0, y: 0, w: 1, h: 1 };

/**
 * How to place a picture of `vw`x`vh` so that `box` of it fills a stage of
 * `sw`x`sh`: the picture's size and where its top left corner goes.
 */
export function place(box: Box, vw: number, vh: number, sw: number, sh: number) {
  const k = Math.min(sw / (box.w * vw), sh / (box.h * vh));
  return { k, w: vw * k, h: vh * k, x: (sw - box.w * vw * k) / 2 - box.x * vw * k, y: (sh - box.h * vh * k) / 2 - box.y * vh * k };
}
