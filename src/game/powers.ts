/** One loaded shot, bought from the coin bank. Prices sit around one or two early clears. */

export const POWER_IDS = ['bouncy', 'multi', 'blast', 'heavy'] as const

export type PowerId = (typeof POWER_IDS)[number]

export const BALL_TINT = '#f6f1e6'

export const POWER = {
  bouncyRestitution: 0.82,
  bouncyBounces: 3,
  /** cannon-es damps with (1 - damping) ^ dt, so this stays below 1. */
  bouncyDamping: 0.92,
  multiSpread: 0.14,
  blastFuse: 1.2,
  blastRadius: 1.65,
  blastDamage: 6.4,
  blastImpulse: 4.8,
  heavyMass: 8.6,
  heavyRadius: 0.25,
  heavyDamage: 1.5,
  heavyRestitution: 0.03,
} as const

export interface PowerDef {
  id: PowerId
  name: string
  short: string
  blurb: string
  price: number
  color: string
}

export const POWERS: readonly PowerDef[] = [
  {
    id: 'bouncy',
    name: 'Super Bouncy',
    short: 'Bouncy',
    blurb: 'Much more rebound, and it keeps bouncing before it settles.',
    price: 60,
    color: '#ffd15c',
  },
  {
    id: 'multi',
    name: 'Multi-shot',
    short: 'Multi',
    blurb: 'One launch splits into three balls.',
    price: 100,
    color: '#b7e0d4',
  },
  {
    id: 'blast',
    name: 'Exploding',
    short: 'Blast',
    blurb: 'Detonates on a hit, or on a short fuse. Nearby pots break.',
    price: 120,
    color: '#ff6a45',
  },
  {
    id: 'heavy',
    name: 'Heavy Clay',
    short: 'Heavy',
    blurb: 'A denser ball that hits harder. Useful on a stone.',
    price: 75,
    color: '#9c9186',
  },
]

export interface Wallet {
  coins: number
  armed: PowerId | null
}

export interface Purchase {
  ok: boolean
  wallet: Wallet
  short: number
}

export function isPowerId(value: unknown): value is PowerId {
  return typeof value === 'string' && (POWER_IDS as readonly string[]).includes(value)
}

export function powerById(id: PowerId): PowerDef {
  const found = POWERS.find((power) => power.id === id)
  if (!found) throw new Error(`Unknown power ${id}`)
  return found
}

export function loadedLabel(id: PowerId | null): { kicker: string; name: string } {
  if (!id) return { kicker: 'Shop', name: 'Load' }
  return { kicker: 'Loaded', name: powerById(id).short }
}

/** Swap refunds the loaded shot, then charges the new price. The same load is free. */
export function buyPower(wallet: Wallet, id: PowerId): Purchase {
  if (wallet.armed === id) return { ok: true, wallet, short: 0 }
  const price = powerById(id).price
  const refund = wallet.armed ? powerById(wallet.armed).price : 0
  const funds = wallet.coins + refund
  if (funds < price) return { ok: false, wallet, short: price - funds }
  return { ok: true, wallet: { coins: funds - price, armed: id }, short: 0 }
}

export function refundPower(wallet: Wallet): Wallet {
  if (!wallet.armed) return wallet
  return { coins: wallet.coins + powerById(wallet.armed).price, armed: null }
}

/** A fired load is gone. The coins stay spent. */
export function consumePower(wallet: Wallet): Wallet {
  if (!wallet.armed) return wallet
  return { coins: wallet.coins, armed: null }
}
