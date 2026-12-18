import { LEVELS } from './levels'
import { isPowerId, type PowerId } from './powers'
import { themeOrOriginal, type ThemeId } from './theme'

const KEY = 'lobshot.save.v1'

export interface Save {
  v: 1
  unlocked: number
  coins: number
  best: Record<string, number>
  cleared: number[]
  muted: boolean
  /** A power bought and not yet fired. Missing on saves from before the shop. */
  armed: PowerId | null
  /** Highest smash total already paid for each level. Retries only add the difference. */
  smashBanked: Record<string, number>
  /** Missing on saves from before themes. Those stay on the kiln yard. */
  theme: ThemeId
}

/** First clear banks the round. A replay keeps the device total where it is. */
export function coinsToBank(alreadyCleared: boolean, smash: number, bonus: number): number {
  if (alreadyCleared) return 0
  return smash + bonus
}

/**
 * What actually enters the bank. Smash coins for a level are paid once, up to the
 * best smash so far. The life bonus is still paid on the first clear.
 */
export function depositCoins(alreadyCleared: boolean, smash: number, bonus: number, alreadySmashed: number): number {
  if (alreadyCleared) return 0
  const paid = Number.isFinite(alreadySmashed) ? Math.max(0, alreadySmashed) : 0
  return Math.max(0, smash - paid) + bonus
}

export function freshSave(): Save {
  return { v: 1, unlocked: 1, coins: 0, best: {}, cleared: [], muted: false, armed: null, smashBanked: {}, theme: 'original' }
}

/**
 * A clear unlocks the next id. Saves written when the last level had no
 * successor stay on that id; once more levels exist, the clear opens the new one.
 */
export function progressUnlocked(unlocked: number, cleared: readonly number[], levelCount = LEVELS.length): number {
  const highest = cleared.reduce((max, id) => (Number.isInteger(id) ? Math.max(max, id) : max), 0)
  const next = Math.max(Number.isInteger(unlocked) ? unlocked : 1, highest + 1)
  if (!Number.isInteger(next)) return 1
  return Math.max(1, Math.min(levelCount, next))
}

export function loadSave(): Save {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return freshSave()
    const data: unknown = JSON.parse(raw)
    if (!data || typeof data !== 'object') return freshSave()
    const record = data as Partial<Save>
    const best = numberRecord(record.best)
    const smashBanked = numberRecord(record.smashBanked)
    const cleared = Array.isArray(record.cleared)
      ? record.cleared.filter((id) => Number.isInteger(id) && id >= 1 && id <= LEVELS.length)
      : []
    return {
      v: 1,
      unlocked: progressUnlocked(
        typeof record.unlocked === 'number' ? record.unlocked : 1,
        cleared,
      ),
      coins: typeof record.coins === 'number' && Number.isFinite(record.coins) ? Math.max(0, record.coins) : 0,
      best,
      cleared,
      muted: record.muted === true,
      armed: isPowerId(record.armed) ? record.armed : null,
      smashBanked,
      theme: themeOrOriginal(record.theme),
    }
  } catch {
    return freshSave()
  }
}

function numberRecord(value: unknown): Record<string, number> {
  const out: Record<string, number> = {}
  if (!value || typeof value !== 'object') return out
  for (const [id, entry] of Object.entries(value)) {
    if (typeof entry === 'number' && Number.isFinite(entry) && entry >= 0) out[id] = entry
  }
  return out
}

export function writeSave(save: Save): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(save))
  } catch {
    // Private mode and full storage still let the round play; progress just stays in memory.
  }
}
