/** Breaks within this gap stay in one chain. A longer pause starts over at 1×. */
export const CHAIN_WINDOW = 0.85

/** The Nth smash pays N×, and this is as high as N goes. */
export const CHAIN_CAP = 5

/** Next chain index. `previous` is 0 before the first smash. */
export function chainStep(previous: number, gap: number, window = CHAIN_WINDOW): number {
  if (previous > 0 && gap <= window) return previous + 1
  return 1
}

export function chainMultiplier(index: number, cap = CHAIN_CAP): number {
  if (index < 1) return 1
  return Math.min(index, cap)
}

export function chainPayout(base: number, index: number, cap = CHAIN_CAP): number {
  return base * chainMultiplier(index, cap)
}
