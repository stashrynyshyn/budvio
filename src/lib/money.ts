/** Money helpers. Exact values stay unrounded; rounding happens once, for display. */

export const MONEY_STEP = 1000;

/** Rounds to the nearest step (default 1 000 UAH). */
export function roundTo(value: number, step = MONEY_STEP): number {
  return Math.round(value / step) * step;
}

/**
 * Rounds a set of non-negative parts so that they sum exactly to `total`
 * (largest-remainder method). `total` must be a multiple of `step`.
 * Parts are allocated proportionally to their exact values.
 */
export function allocate(parts: number[], total: number, step = MONEY_STEP): number[] {
  const safe = parts.map((p) => (Number.isFinite(p) && p > 0 ? p : 0));
  const sum = safe.reduce((s, p) => s + p, 0);
  if (sum === 0 || total <= 0) return safe.map(() => 0);
  const units = Math.round(total / step);
  const raw = safe.map((p) => (p / sum) * units);
  const floors = raw.map(Math.floor);
  let left = units - floors.reduce((s, f) => s + f, 0);
  const order = raw
    .map((r, i) => ({ i, frac: r - Math.floor(r) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    floors[i] += 1;
    left -= 1;
  }
  return floors.map((u) => u * step);
}

/** True for a finite, non-negative number. */
export const isMoney = (n: number) => Number.isFinite(n) && n >= 0;
