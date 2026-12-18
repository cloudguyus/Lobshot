/**
 * Cosmetic themes. Physics, colliders, and payouts do not read this module.
 * `original` is the kiln yard. Anything unrecognized stays on `original`.
 */

export const THEME_IDS = ['original', 'pirate', 'christmas'] as const

export type ThemeId = (typeof THEME_IDS)[number]

export type AmmoStyle = 'plain' | 'bouncy' | 'multi' | 'blast' | 'heavy'

export interface ThemeDef {
  id: ThemeId
  name: string
  blurb: string
}

export const THEMES: readonly ThemeDef[] = [
  { id: 'original', name: 'Original', blurb: 'The kiln yard.' },
  { id: 'pirate', name: 'Pirate', blurb: 'A cove, a cannon, and doubloons.' },
  { id: 'christmas', name: 'Christmas', blurb: 'A snowy evening, a sleigh cannon, and stars.' },
]

export interface ResultNumbers {
  win: boolean
  smash: number
  bonus: number
  round: number
  banked: number
}

export interface ThemeCopy {
  eyebrow: string
  tag: string
  shopTitle: string
  shopNote: string
  winKicker: string
  loseKicker: string
  loseTitle: string
  noteReplay: string
  noteBest: string
  noteFailReplay: string
  noteFail: string
  deviceLine: (coins: number) => string
  coinAria: (coins: number) => string
  bankLine: (coins: number) => string
  pendingLine: (pending: number) => string
  roundLine: (round: number) => string
  chainHud: (multiplier: number) => string
  floaterCoin: (coins: number) => string
  floaterChain: (multiplier: number) => string
  noteBestNamed: (best: number) => string
  marksLabel: (marks: number) => string
  hudTheme: (name: string) => string
  resultBody: (model: ResultNumbers) => string
}

const ORIGINAL_COPY: ThemeCopy = {
  eyebrow: 'Kiln yard',
  tag: 'A pocket cannon for the shelves.',
  shopTitle: 'Load a shot',
  shopNote: 'Each load is one shot. It leaves the barrel on the next fire.',
  winKicker: 'Level clear',
  loseKicker: 'Out of shot',
  loseTitle: 'The clay holds.',
  noteReplay: 'Already cleared. The coin bank stays the same.',
  noteBest: 'Best round on this device.',
  noteFailReplay: 'Already cleared. The coin bank stays the same.',
  noteFail: 'Five lives a level. The shelves reset when you try again.',
  deviceLine: (coins) => (coins > 0 ? `${coins} coins on this device.` : 'Progress stays on this device.'),
  coinAria: (coins) => `${coins} coins`,
  bankLine: (coins) => `${coins} in the bank`,
  pendingLine: (pending) => `${pending} from this shelf land in the bank when the level ends.`,
  roundLine: (round) => `+${round} this shelf`,
  chainHud: (multiplier) => `x${multiplier} chain`,
  floaterCoin: (coins) => `+${coins}`,
  floaterChain: (multiplier) => `x${multiplier} CHAIN!`,
  noteBestNamed: (best) => `Best ${best}.`,
  marksLabel: (marks) => `${marks} of 3 kiln marks`,
  hudTheme: (name) => `Theme: ${name}. Switches the look.`,
  resultBody: originalResult,
}

const PIRATE_COPY: ThemeCopy = {
  eyebrow: "Smuggler's cove",
  tag: 'A pocket cannon for the cove.',
  shopTitle: 'Powder & shot',
  shopNote: 'Each load is one shot. It leaves the muzzle on the next fire.',
  winKicker: 'Deck clear',
  loseKicker: 'Guns dry',
  loseTitle: 'The cove holds.',
  noteReplay: 'Already cleared. The chest stays as it is.',
  noteBest: 'Best haul on this device.',
  noteFailReplay: 'Already cleared. The chest stays as it is.',
  noteFail: 'Five shots a deck. The targets reset when you try again.',
  deviceLine: (coins) => (coins > 0 ? `${coins} doubloons on this device.` : 'The chest stays on this device.'),
  coinAria: (coins) => `${coins} doubloons`,
  bankLine: (coins) => `${coins} doubloons in the chest`,
  pendingLine: (pending) => `${pending} doubloons from this deck land in the chest when the level ends.`,
  roundLine: (round) => `+${round} this deck`,
  chainHud: (multiplier) => `x${multiplier} broadside`,
  floaterCoin: (coins) => `+${coins} dbl`,
  floaterChain: (multiplier) => `x${multiplier} BROADSIDE!`,
  noteBestNamed: (best) => `Best haul ${best}.`,
  marksLabel: (marks) => `${marks} of 3 cove marks`,
  hudTheme: (name) => `Theme: ${name}. Switches the look.`,
  resultBody: pirateResult,
}

const CHRISTMAS_COPY: ThemeCopy = {
  eyebrow: 'Winter evening',
  tag: 'A pocket cannon for the snow.',
  shopTitle: 'Pack a snowball',
  shopNote: 'Each load is one shot. It leaves the launcher on the next fire.',
  winKicker: 'Shelf clear',
  loseKicker: 'Out of snow',
  loseTitle: 'The snow holds.',
  noteReplay: 'Already cleared. The tin stays as it is.',
  noteBest: 'Best night on this device.',
  noteFailReplay: 'Already cleared. The tin stays as it is.',
  noteFail: 'Five shots a shelf. The targets reset when you try again.',
  deviceLine: (coins) => (coins > 0 ? `${coins} stars on this device.` : 'The tin stays on this device.'),
  coinAria: (coins) => `${coins} stars`,
  bankLine: (coins) => `${coins} stars in the tin`,
  pendingLine: (pending) => `${pending} stars from this shelf land in the tin when the level ends.`,
  roundLine: (round) => `+${round} this shelf`,
  chainHud: (multiplier) => `x${multiplier} carol`,
  floaterCoin: (coins) => `+${coins} ★`,
  floaterChain: (multiplier) => `x${multiplier} CAROL!`,
  noteBestNamed: (best) => `Best ${best}.`,
  marksLabel: (marks) => `${marks} of 3 holly marks`,
  hudTheme: (name) => `Theme: ${name}. Switches the look.`,
  resultBody: christmasResult,
}

const COPY: Record<ThemeId, ThemeCopy> = {
  original: ORIGINAL_COPY,
  pirate: PIRATE_COPY,
  christmas: CHRISTMAS_COPY,
}

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && (THEME_IDS as readonly string[]).includes(value)
}

/** Missing and unknown values stay on the kiln yard so older saves keep their look. */
export function themeOrOriginal(value: unknown): ThemeId {
  return isThemeId(value) ? value : 'original'
}

export function themeById(id: ThemeId): ThemeDef {
  const found = THEMES.find((theme) => theme.id === id)
  if (!found) return THEMES[0]
  return found
}

export function themeCopy(id: ThemeId): ThemeCopy {
  return COPY[id]
}

/** Browser chrome behind the canvas. Older saves never read this. */
export function themeMetaColor(id: ThemeId): string {
  if (id === 'pirate') return '#1c3358'
  if (id === 'christmas') return '#142033'
  return '#1b2438'
}

export function cycleTheme(id: ThemeId): ThemeId {
  const index = THEME_IDS.indexOf(id)
  return THEME_IDS[(index + 1) % THEME_IDS.length]
}

export function withTheme<T extends { theme: ThemeId }>(save: T, theme: ThemeId): T {
  return { ...save, theme }
}

export function ammoStyle(id: string | null): AmmoStyle {
  if (id === 'bouncy' || id === 'multi' || id === 'blast' || id === 'heavy') return id
  return 'plain'
}

/** Shard colors for the pirate reskin. The salt keeps one smash from being a single flat color. */
export function pirateShardColor(kind: string, salt: string): string {
  const palette = PIRATE_SHARDS[kind] ?? PIRATE_SHARDS.crate
  return palette[saltHash(salt) % palette.length]
}

function saltHash(salt: string): number {
  let hash = 0
  for (let i = 0; i < salt.length; i++) hash = (hash * 33 + salt.charCodeAt(i)) >>> 0
  return hash
}

/** Shard colors for the Christmas reskin. The salt keeps one smash from being a single flat color. */
export function christmasShardColor(kind: string, salt: string): string {
  const palette = CHRISTMAS_SHARDS[kind] ?? CHRISTMAS_SHARDS.crate
  return palette[saltHash(salt) % palette.length]
}

const CHRISTMAS_SHARDS: Record<string, readonly string[]> = {
  jar: ['#c4232c', '#f0c14b', '#f7f1e4', '#1f6b3a'],
  pot: ['#e23b3b', '#fffaf6', '#b4232a'],
  vase: ['#d0232c', '#f0c14b', '#1f7a45', '#3a7bd5'],
  bottle: ['#c4232c', '#1f6b3a', '#f7f3ee'],
  stone: ['#e7eef6', '#c5d4e4', '#f7fbff'],
  crate: ['#8a5a32', '#c4232c', '#f0c14b'],
}

const PIRATE_SHARDS: Record<string, readonly string[]> = {
  jar: ['#a86b3c', '#e0b15a', '#6b4428'],
  pot: ['#8d5a32', '#5c3a22', '#c4a574'],
  vase: ['#efe6d6', '#d9cbb8', '#b7aa96'],
  bottle: ['#2f6b4f', '#1e4634', '#d9c89a'],
  stone: ['#c4b49a', '#8a7b68', '#6e6256'],
  crate: ['#9a6238', '#c4a574', '#4e3422'],
}

function originalResult(model: ResultNumbers): string {
  if (model.win) {
    if (model.banked <= 0) {
      return `Smashed ${model.smash}. Lives left would add ${model.bonus}. Nothing new goes in the bank.`
    }
    if (model.banked < model.round) {
      return `Smashed ${model.smash}. Lives left add ${model.bonus}. ${model.banked} new in the bank.`
    }
    return `Smashed ${model.smash}. Lives left add ${model.bonus}. This round ${model.round}.`
  }
  if (model.banked <= 0) return `Smashed ${model.smash}. Nothing new goes in the bank.`
  if (model.banked < model.smash) return `Smashed ${model.smash}. ${model.banked} more go in the bank.`
  return `Smashed ${model.smash}. Those coins stay on this device.`
}

function pirateResult(model: ResultNumbers): string {
  if (model.win) {
    if (model.banked <= 0) {
      return `Smashed ${model.smash}. Lives left would add ${model.bonus}. No new doubloons in the chest.`
    }
    if (model.banked < model.round) {
      return `Smashed ${model.smash}. Lives left add ${model.bonus}. ${model.banked} new doubloons in the chest.`
    }
    return `Smashed ${model.smash}. Lives left add ${model.bonus}. This haul ${model.round}.`
  }
  if (model.banked <= 0) return `Smashed ${model.smash}. No new doubloons in the chest.`
  if (model.banked < model.smash) return `Smashed ${model.smash}. ${model.banked} more doubloons in the chest.`
  return `Smashed ${model.smash}. Those doubloons stay on this device.`
}

function christmasResult(model: ResultNumbers): string {
  if (model.win) {
    if (model.banked <= 0) {
      return `Smashed ${model.smash}. Lives left would add ${model.bonus}. No new stars in the tin.`
    }
    if (model.banked < model.round) {
      return `Smashed ${model.smash}. Lives left add ${model.bonus}. ${model.banked} new stars in the tin.`
    }
    return `Smashed ${model.smash}. Lives left add ${model.bonus}. This night ${model.round}.`
  }
  if (model.banked <= 0) return `Smashed ${model.smash}. No new stars in the tin.`
  if (model.banked < model.smash) return `Smashed ${model.smash}. ${model.banked} more stars in the tin.`
  return `Smashed ${model.smash}. Those stars stay on this device.`
}
