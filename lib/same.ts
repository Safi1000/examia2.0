/**
 * Are two plain values (rows from the database, answers from the server) the
 * same all the way down? Stops at the first difference. Used so a re-read that
 * brought nothing new leaves the screen alone instead of redrawing it.
 */
export function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    const other = b as unknown[];
    if (a.length !== other.length) return false;
    for (let i = 0; i < a.length; i++) if (!same(a[i], other[i])) return false;
    return true;
  }
  // Only plain objects: a Date or a Map has no fields to compare, so it always counts as changed.
  if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b) || (Object.getPrototypeOf(a) !== Object.prototype && Object.getPrototypeOf(a) !== null)) return false;
  const x = a as Record<string, unknown>;
  const y = b as Record<string, unknown>;
  // A field set to undefined and a missing field read the same everywhere.
  for (const k in x) if (!same(x[k], y[k])) return false;
  for (const k in y) if (!(k in x) && y[k] !== undefined) return false;
  return true;
}

/** The new value, or the very same old one when nothing in it changed. */
export const keepSame = <T,>(before: T, next: T): T => (same(before, next) ? before : next);
