import { readFileSync, existsSync } from 'node:fs'
import { anglesFromPoint } from '../src/game/ballistics'
import { LEVELS } from '../src/game/levels'
import { CHAIN_CAP, CHAIN_WINDOW, chainMultiplier, chainPayout, chainStep } from '../src/game/chain'
import { POWER, POWERS, buyPower, consumePower, powerById, refundPower, type PowerId } from '../src/game/powers'
import {
  barrelTexture,
  coveTexture,
  pirateAmmo,
  pirateCannon,
  pirateFlightBall,
  pirateTarget,
  woodTexture,
  type MeshKit,
} from '../src/game/pirate'
import {
  caneTexture,
  christmasAmmo,
  christmasCannon,
  christmasFlightBall,
  christmasPedestal,
  christmasScenery,
  christmasShelf,
  christmasTarget,
  eveTexture,
  festiveWoodTexture,
  frostTexture,
  knitTexture,
  snowTexture,
  wrapTexture,
} from '../src/game/christmas'
import { ResourcePool } from '../src/game/gfx'
import { coinsToBank, depositCoins, freshSave, loadSave, progressUnlocked, writeSave } from '../src/game/storage'
import {
  THEMES,
  christmasShardColor,
  cycleTheme,
  pirateShardColor,
  themeCopy,
  themeMetaColor,
  themeOrOriginal,
  withTheme,
  type AmmoStyle,
  type ThemeId,
} from '../src/game/theme'
import type { Kind } from '../src/game/types'
import * as THREE from 'three'
import { Simulation } from '../src/game/sim'
import { RESTITUTION, SPECS, TUNING } from '../src/game/tuning'
import type { LevelDef, Shot } from '../src/game/types'

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message)
}

function checkCoins(): void {
  assert(coinsToBank(false, 33, 15) === 48, 'a first clear banks smash coins plus the life bonus')
  assert(coinsToBank(true, 33, 15) === 0, 'a replay does not add coins')
  assert(coinsToBank(true, 10, 0) === 0, 'a failed replay does not add coins')
  assert(coinsToBank(false, 10, 0) === 10, 'a first failed attempt keeps the smashed coins')
  assert(depositCoins(false, 30, 0, 0) === 30, 'a first fail banks the smash')
  assert(depositCoins(false, 40, 0, 30) === 10, 'a retry only banks smash above what that shelf already paid')
  assert(depositCoins(false, 20, 0, 30) === 0, 'a smaller retry adds nothing')
  assert(depositCoins(false, 33, 15, 30) === 18, 'a clear still pays the life bonus and any new smash')
  assert(depositCoins(false, 33, 15, 0) === 48, 'a clean clear banks smash plus the life bonus')
  assert(depositCoins(true, 40, 15, 10) === 0, 'a replay still banks nothing')
  assert(CHAIN_WINDOW >= 0.75 && CHAIN_WINDOW <= 1, 'the chain window is about a second')
  assert(chainStep(0, 0) === 1 && chainStep(1, CHAIN_WINDOW) === 2, 'a smash inside the window extends the chain')
  assert(chainStep(3, CHAIN_WINDOW + 0.01) === 1, 'a longer gap starts a new chain')
  assert(chainPayout(8, 1) === 8 && chainPayout(8, 2) === 16 && chainPayout(8, 3) === 24, 'the nth smash pays n times')
  assert(chainPayout(20, CHAIN_CAP) === 20 * CHAIN_CAP, 'the cap still pays')
  assert(chainPayout(20, CHAIN_CAP + 4) === 20 * CHAIN_CAP && chainMultiplier(CHAIN_CAP + 4) === CHAIN_CAP, 'the chain multiplier caps')
  assert(progressUnlocked(5, [1, 2, 3, 4, 5], 10) === 6, 'clearing the old finale unlocks the new level')
  assert(progressUnlocked(5, [1, 2, 3, 4], 10) === 5, 'an uncleared open level stays open')
  assert(progressUnlocked(10, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 10) === 10, 'a full clear stays on the last level')
  assert(progressUnlocked(1, [], 10) === 1, 'a fresh save opens level 1')
  assert(SPECS.jar.coins === 10 && SPECS.pot.coins === 8 && SPECS.vase.coins === 15, 'clay coin rates')
  assert(SPECS.bottle.coins === 20 && SPECS.stone.coins === 6 && SPECS.crate.coins === 8, 'stone and crate coin rates')
  assert(TUNING.lifeBonus === 5, 'life bonus')
}

function shelfCoins(level: LevelDef): number {
  let total = 0
  for (const object of level.objects) {
    if (object.kind === 'pedestal' || object.kind === 'shelf') continue
    total += SPECS[object.kind].coins
  }
  return total
}

function useMemoryStorage(): void {
  const mem = new Map<string, string>()
  const storage = {
    getItem: (key: string) => (mem.has(key) ? mem.get(key)! : null),
    setItem: (key: string, value: string) => {
      mem.set(key, String(value))
    },
    removeItem: (key: string) => {
      mem.delete(key)
    },
    clear: () => mem.clear(),
    key: (index: number) => [...mem.keys()][index] ?? null,
    get length() {
      return mem.size
    },
  }
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true })
}

function checkShop(): void {
  useMemoryStorage()
  const fresh = freshSave()
  assert(fresh.coins === 0 && fresh.armed === null, 'a new save has an empty bank and nothing loaded')
  localStorage.setItem(
    'lobshot.save.v1',
    JSON.stringify({ v: 1, unlocked: 3, coins: 48, best: { '1': 48 }, cleared: [1, 2], muted: true }),
  )
  const legacy = loadSave()
  assert(legacy.coins === 48, 'an older save keeps its coin bank')
  assert(legacy.armed === null, 'an older save has no loaded shot')
  assert(legacy.theme === 'original', 'an older save with no theme field stays on original')
  assert(legacy.unlocked === 3 && legacy.cleared.join() === '1,2' && legacy.muted === true, 'an older save keeps progress')
  assert(legacy.best['1'] === 48, 'an older save keeps the best round')
  assert(Object.keys(legacy.smashBanked).length === 0, 'an older save has no per-level smash record')

  const poor = buyPower({ coins: 10, armed: null }, 'blast')
  assert(!poor.ok && poor.short === 100 && poor.wallet.coins === 10 && poor.wallet.armed === null, 'a short bank buys nothing')
  const loaded = buyPower({ coins: 80, armed: null }, 'bouncy')
  assert(loaded.ok && loaded.wallet.coins === 40 && loaded.wallet.armed === 'bouncy', 'super bouncy costs 40')
  const same = buyPower(loaded.wallet, 'bouncy')
  assert(same.ok && same.wallet.coins === 40 && same.wallet.armed === 'bouncy', 'loading the same shot does not charge again')
  const swapShort = buyPower({ coins: 20, armed: 'bouncy' }, 'blast')
  assert(!swapShort.ok && swapShort.wallet.coins === 20 && swapShort.wallet.armed === 'bouncy', 'a swap that is still short leaves the load')
  const swapped = buyPower({ coins: 70, armed: 'bouncy' }, 'blast')
  assert(swapped.ok && swapped.wallet.coins === 0 && swapped.wallet.armed === 'blast', 'a swap refunds the previous load')
  const refunded = refundPower(swapped.wallet)
  assert(refunded.coins === 110 && refunded.armed === null, 'unload returns the price')
  const spent = consumePower({ coins: 40, armed: 'heavy' })
  assert(spent.coins === 40 && spent.armed === null, 'firing keeps the coins spent and clears the load')
  const idle = consumePower({ coins: 40, armed: null })
  assert(idle.coins === 40 && idle.armed === null, 'firing with nothing loaded changes nothing')

  const priceOrder = ['bouncy', 'heavy', 'multi', 'blast'] as const
  for (let i = 1; i < priceOrder.length; i++) {
    assert(
      powerById(priceOrder[i]).price > powerById(priceOrder[i - 1]).price,
      'power prices stay in the same order',
    )
  }
  assert(powerById('bouncy').price === 40 && powerById('heavy').price === 55, 'bouncy and heavy prices')
  assert(powerById('multi').price === 80 && powerById('blast').price === 110, 'multi and blast prices')
  assert(POWERS.length === 4, 'four loads')
  assert(POWER.blastDamage < SPECS.stone.health, 'a blast alone does not erase a stone')
  assert(
    POWER.blastDamage * (1 - 0.9 / POWER.blastRadius) >= SPECS.pot.health,
    'a pot about a meter away is inside the blast',
  )

  const saved = loadSave()
  saved.coins = loaded.wallet.coins
  saved.armed = loaded.wallet.armed
  saved.smashBanked = { '1': 30, bad: -1 }
  writeSave(saved)
  const reloaded = loadSave()
  assert(reloaded.coins === 40 && reloaded.armed === 'bouncy', 'a purchase survives a reload')
  assert(reloaded.cleared.join() === '1,2', 'a purchase keeps the cleared levels')
  assert(reloaded.smashBanked['1'] === 30 && reloaded.smashBanked.bad === undefined, 'paid smash survives a reload')
  localStorage.setItem('lobshot.save.v1', JSON.stringify({ ...reloaded, armed: 'nope', coins: 9 }))
  const repaired = loadSave()
  assert(repaired.armed === null && repaired.coins === 9, 'an unknown load is dropped and the bank stays')
}

function checkThemes(): void {
  useMemoryStorage()
  assert(THEMES.map((theme) => theme.id).join() === 'original,pirate,christmas', 'the registry is original, pirate, then christmas')
  assert(themeOrOriginal(undefined) === 'original' && themeOrOriginal('nope') === 'original', 'unknown themes fall back')
  assert(themeOrOriginal('pirate') === 'pirate', 'pirate is a real theme')
  assert(themeOrOriginal('christmas') === 'christmas', 'christmas is a real theme')
  assert(freshSave().theme === 'original', 'a new save uses original')
  assert(cycleTheme('original') === 'pirate' && cycleTheme('pirate') === 'christmas' && cycleTheme('christmas') === 'original', 'the theme control cycles all three')
  assert(themeMetaColor('original') === '#1b2438' && themeMetaColor('pirate') === '#1c3358', 'original and pirate keep their chrome colors')
  assert(themeMetaColor('christmas') === '#142033', 'christmas uses a winter evening chrome color')

  const base = freshSave()
  base.coins = 12
  const switched = withTheme(base, 'pirate')
  assert(switched.theme === 'pirate' && switched.coins === 12 && base.theme === 'original', 'switching copies the save')

  localStorage.setItem(
    'lobshot.save.v1',
    JSON.stringify({
      v: 1,
      unlocked: 4,
      coins: 120,
      best: { '2': 15 },
      cleared: [1, 2, 3],
      muted: false,
      armed: 'heavy',
      smashBanked: { '2': 15 },
    }),
  )
  const legacy = loadSave()
  assert(legacy.theme === 'original', 'a pre-theme save defaults to original')
  assert(legacy.coins === 120 && legacy.armed === 'heavy', 'a pre-theme save keeps the bank and the loaded shot')
  assert(legacy.cleared.join() === '1,2,3' && legacy.unlocked === 4, 'a pre-theme save keeps progress')
  assert(legacy.best['2'] === 15 && legacy.smashBanked['2'] === 15, 'a pre-theme save keeps the shelf records')

  writeSave(withTheme(legacy, 'pirate'))
  const pirate = loadSave()
  assert(pirate.theme === 'pirate', 'the chosen theme survives a reload')
  assert(pirate.coins === 120 && pirate.armed === 'heavy' && pirate.cleared.join() === '1,2,3', 'a theme switch keeps coins, power-ups, and clears')
  writeSave(withTheme(pirate, 'christmas'))
  const christmas = loadSave()
  assert(christmas.theme === 'christmas', 'christmas survives a reload in lobshot.save.v1')
  assert(
    christmas.coins === 120 && christmas.armed === 'heavy' && christmas.cleared.join() === '1,2,3',
    'a christmas switch keeps coins, power-ups, and clears',
  )
  assert(christmas.unlocked === 4 && christmas.best['2'] === 15 && christmas.smashBanked['2'] === 15, 'a christmas switch keeps the shelf records')
  writeSave(withTheme(christmas, 'pirate'))
  const back = loadSave()
  assert(back.theme === 'pirate' && back.coins === 120 && back.armed === 'heavy', 'an existing pirate save still loads after christmas exists')
  localStorage.setItem('lobshot.save.v1', JSON.stringify({ ...back, theme: 'space' }))
  const repaired = loadSave()
  assert(repaired.theme === 'original' && repaired.coins === 120 && repaired.armed === 'heavy', 'a bad theme value is dropped and the bank stays')

  const original = themeCopy('original')
  const cove = themeCopy('pirate')
  assert(original.floaterCoin(8) === '+8' && original.floaterChain(3) === 'x3 CHAIN!', 'original popups stay the kiln copy')
  assert(original.deviceLine(4) === '4 coins on this device.' && original.deviceLine(0) === 'Progress stays on this device.', 'original device line')
  assert(cove.floaterCoin(8) === '+8 dbl' && cove.floaterChain(3) === 'x3 BROADSIDE!', 'pirate popups name the haul')
  assert(cove.deviceLine(4) === '4 doubloons on this device.', 'pirate counts doubloons')
  assert(
    original.resultBody({ win: true, smash: 33, bonus: 15, round: 48, banked: 48 }) ===
      'Smashed 33. Lives left add 15. This round 48.',
    'original clear copy',
  )
  assert(
    original.resultBody({ win: false, smash: 10, bonus: 0, round: 10, banked: 10 }) ===
      'Smashed 10. Those coins stay on this device.',
    'original fail copy',
  )
  assert(cove.resultBody({ win: true, smash: 33, bonus: 15, round: 48, banked: 0 }).includes('doubloons'), 'pirate clear copy')
  const eve = themeCopy('christmas')
  assert(eve.floaterCoin(8) === '+8 ★' && eve.floaterChain(3) === 'x3 CAROL!', 'christmas popups name the stars')
  assert(eve.deviceLine(4) === '4 stars on this device.' && eve.deviceLine(0) === 'The tin stays on this device.', 'christmas device line')
  assert(eve.bankLine(12) === '12 stars in the tin' && eve.coinAria(12) === '12 stars', 'christmas counts stars')
  assert(eve.resultBody({ win: true, smash: 33, bonus: 15, round: 48, banked: 0 }).includes('stars'), 'christmas clear copy')
  assert(
    eve.resultBody({ win: true, smash: 33, bonus: 15, round: 48, banked: 48 }) ===
      'Smashed 33. Lives left add 15. This night 48.',
    'christmas full clear copy',
  )
  assert(
    eve.resultBody({ win: false, smash: 10, bonus: 0, round: 10, banked: 10 }) === 'Smashed 10. Those stars stay on this device.',
    'christmas fail copy',
  )
  assert(eve.shopTitle === 'Pack a snowball' && eve.eyebrow === 'Winter evening', 'christmas shop and title copy')
  assert(pirateShardColor('jar', 'jar-1') === pirateShardColor('jar', 'jar-1'), 'shard colors are stable')
  assert(christmasShardColor('jar', 'present') === christmasShardColor('jar', 'present'), 'christmas shard colors are stable')
  assert(christmasShardColor('jar', 'present') !== christmasShardColor('bottle', 'stocking'), 'a present and a stocking do not share a shard color')
  const bone = pirateShardColor('vase', 'skull')
  const glass = pirateShardColor('bottle', 'rum')
  assert(bone !== glass, 'a skull and a bottle do not share a shard color')

  const pool = new ResourcePool()
  let builds = 0
  const first = pool.geo('box', () => {
    builds += 1
    return new THREE.BoxGeometry(1, 1, 1)
  })
  const second = pool.geo('box', () => {
    builds += 1
    return new THREE.BoxGeometry(1, 1, 1)
  })
  const material = pool.mat('clay', () => new THREE.MeshStandardMaterial({ color: '#e07a45' }))
  pool.texture(new THREE.Texture())
  assert(first === second && builds === 1, 'a theme reuses one geometry')
  assert(pool.counts().geos === 1 && pool.counts().mats === 1 && pool.counts().textures === 1, 'the pool tracks every resource')
  pool.disposeAll()
  assert(pool.counts().geos === 0 && pool.counts().mats === 0 && pool.counts().textures === 0, 'leaving a theme disposes its resources')
  assert(material.uuid.length > 0, 'the disposed material is the one the pool owned')
  checkThemeDisposal()
}

function installFakeDocument(): void {
  if (typeof document !== 'undefined') return
  const canvas = {
    width: 128,
    height: 128,
    getContext() {
      const gradient = { addColorStop() {} }
      return new Proxy(
        {},
        {
          get(_target, prop) {
            if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => gradient
            if (prop === 'canvas') return canvas
            return () => {}
          },
          set() {
            return true
          },
        },
      )
    },
  }
  Object.defineProperty(globalThis, 'document', {
    value: { createElement: () => canvas },
    configurable: true,
  })
}

function checkThemeDisposal(): void {
  installFakeDocument()
  const ids: ThemeId[] = ['original', 'pirate', 'christmas']
  for (const from of ids) {
    for (const to of ids) {
      if (from === to) continue
      const pool = new ResourcePool()
      leaveTheme(from, to, pool)
      assert(pool.counts().geos === 0 && pool.counts().mats === 0 && pool.counts().textures === 0, `leaving ${from} for ${to} clears the pool`)
      leaveTheme(to, from, pool)
      assert(pool.counts().geos === 0 && pool.counts().mats === 0 && pool.counts().textures === 0, `leaving ${to} for ${from} clears the pool again`)
    }
  }
}

function leaveTheme(from: ThemeId, to: ThemeId, pool: ResourcePool): void {
  const counters = { geos: 0, mats: 0, textures: 0 }
  const kit = kitFor(pool, counters)
  const track = (texture: THREE.Texture) => {
    texture.addEventListener('dispose', () => {
      counters.textures += 1
    })
    return pool.texture(texture)
  }
  if (from === 'christmas') buildChristmasLook(kit, track)
  else if (from === 'pirate') buildPirateLook(kit, track)
  else buildOriginalLook(pool, counters, track)
  const dotGeo = pool.geo(`${from}-dot`, () => listenGeo(new THREE.SphereGeometry(0.055, 8, 6), counters))
  const dotMat = pool.mat(`${from}-dots`, () => listenMat(new THREE.MeshBasicMaterial({ color: 0xffd56a }), counters))
  const dots = new THREE.InstancedMesh(dotGeo, dotMat, 8)
  let matrixDisposed = false
  dots.instanceMatrix.addEventListener('dispose', () => {
    matrixDisposed = true
  })
  const trail = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0)])
  let trailDisposed = false
  trail.addEventListener('dispose', () => {
    trailDisposed = true
  })
  const snap = pool.counts()
  assert(snap.geos > 0 && snap.mats > 0 && snap.textures > 0, `${from} allocates geometry, materials, and textures before ${to}`)
  dots.dispose()
  trail.dispose()
  pool.disposeAll()
  assert(matrixDisposed, `leaving ${from} for ${to} disposes the aim-dot instance buffer`)
  assert(trailDisposed, `leaving ${from} for ${to} disposes the live trail geometry`)
  assert(counters.geos === snap.geos, `leaving ${from} for ${to} disposes every geometry`)
  assert(counters.mats === snap.mats, `leaving ${from} for ${to} disposes every material`)
  assert(counters.textures === snap.textures, `leaving ${from} for ${to} disposes every texture, including canvas textures`)
}

function buildChristmasLook(kit: MeshKit, track: (texture: THREE.Texture) => THREE.Texture): void {
  const cane = track(caneTexture())
  const wrap = track(wrapTexture())
  const knit = track(knitTexture())
  const wood = track(festiveWoodTexture())
  track(eveTexture())
  track(snowTexture())
  track(frostTexture())
  const flash = kit.std('flash', '#ffe1a8', 0.4, 0)
  christmasCannon(kit, flash)
  const maps = { cane, wrap, knit, wood }
  for (const kind of ['jar', 'pot', 'vase', 'bottle', 'stone', 'crate'] as const) {
    const span = { hx: SPECS[kind].halfW, hy: SPECS[kind].halfH, hz: SPECS[kind].halfD }
    const mesh = christmasTarget(kind, span, kit, maps, kind)
    assert(mesh, `${kind} is a christmas target`)
  }
  assert(christmasTarget('pedestal' as Kind, { hx: 0.2, hy: 0.4, hz: 0.2 }, kit, maps, 'post') === null, 'a pedestal is not a breakable christmas target')
  for (const style of ['plain', 'bouncy', 'multi', 'blast', 'heavy'] as const) christmasAmmo(style, kit)
  christmasFlightBall(null, 0.17, kit)
  christmasFlightBall('bouncy', 0.17, kit)
  christmasFlightBall('blast', 0.17, kit)
  christmasFlightBall('heavy', 0.25, kit)
  christmasPedestal({ hx: 0.3, hy: 0.6, hz: 0.3 }, kit)
  christmasShelf({ hx: 0.8, hy: 0.09, hz: 0.4 }, kit, wood)
  const moon = kit.std('moon', '#fff6e4', 1, 0)
  const moonGlow = kit.std('moon-glow', '#ffe1b0', 1, 0)
  const wire = kit.std('wire', '#163528', 1, 0)
  const flakes = kit.std('flakes', '#fffaf4', 1, 0)
  christmasScenery(kit, 12.2, { moon, moonGlow, wire, flakes })
}

function buildPirateLook(kit: MeshKit, track: (texture: THREE.Texture) => THREE.Texture): void {
  const wood = track(woodTexture())
  const barrel = track(barrelTexture())
  track(coveTexture())
  const flash = kit.std('flash', '#ffc56b', 0.4, 0)
  pirateCannon(kit, flash)
  for (const kind of ['jar', 'pot', 'vase', 'bottle', 'stone', 'crate'] as const) {
    const span = { hx: SPECS[kind].halfW, hy: SPECS[kind].halfH, hz: SPECS[kind].halfD }
    assert(pirateTarget(kind, span, kit, { wood, barrel }), `${kind} keeps its pirate mesh`)
  }
  for (const style of ['plain', 'bouncy', 'multi', 'blast', 'heavy'] as const satisfies readonly AmmoStyle[]) pirateAmmo(style, kit)
  pirateFlightBall(null, 0.17, kit)
  pirateFlightBall('blast', 0.17, kit)
}

function buildOriginalLook(
  pool: ResourcePool,
  counters: { geos: number; mats: number; textures: number },
  track: (texture: THREE.Texture) => THREE.Texture,
): void {
  pool.geo('o-box', () => listenGeo(new THREE.BoxGeometry(1, 1, 1), counters))
  pool.geo('o-ball', () => listenGeo(new THREE.SphereGeometry(0.17, 12, 8), counters))
  pool.mat('o-clay', () => listenMat(new THREE.MeshStandardMaterial({ color: '#e07a45' }), counters))
  const canvas = document.createElement('canvas')
  canvas.width = 32
  canvas.height = 32
  track(new THREE.CanvasTexture(canvas))
}

function kitFor(pool: ResourcePool, counters: { geos: number; mats: number; textures: number }): MeshKit {
  return {
    geo(key, build) {
      return pool.geo(key, () => listenGeo(build(), counters))
    },
    std(key, color, roughness, metalness, opts) {
      const id = `${key}|${color}|${roughness}|${metalness}|${opts?.emissive ?? ''}|${opts?.emissiveIntensity ?? 0}|${opts?.map?.uuid ?? ''}`
      return pool.mat(id, () => {
        const material = new THREE.MeshStandardMaterial({ color, roughness, metalness })
        if (opts?.map) material.map = opts.map
        if (opts?.emissive) {
          material.emissive.set(opts.emissive)
          material.emissiveIntensity = opts.emissiveIntensity ?? 1
        }
        return listenMat(material, counters)
      })
    },
  }
}

function listenGeo(geometry: THREE.BufferGeometry, counters: { geos: number }): THREE.BufferGeometry {
  geometry.addEventListener('dispose', () => {
    counters.geos += 1
  })
  return geometry
}

function listenMat<T extends THREE.Material>(material: T, counters: { mats: number }): T {
  material.addEventListener('dispose', () => {
    counters.mats += 1
  })
  return material
}

function openRange(): LevelDef {
  return {
    id: 2,
    name: 'Range',
    blurb: 'Open ground.',
    win: 'Open ground.',
    field: { halfW: 3.15, height: 12.2 },
    cannon: { x: 0, y: 0.42 },
    objects: [],
  }
}

function endShot(sim: Simulation): void {
  for (const ball of sim.balls) {
    ball.detonate = false
    ball.fuse = 10
    ball.body.position.set(0, -4, 0)
    ball.body.velocity.set(0, 0, 0)
  }
  sim.step(TUNING.fixedDt)
  assert(sim.balls.length === 0, 'the shot should leave the field')
}

function checkPowers(): void {
  const ids: PowerId[] = ['bouncy', 'multi', 'blast', 'heavy']
  for (const id of ids) {
    const sim = new Simulation(openRange())
    sim.settle()
    const lives = sim.lives
    sim.arm(id)
    assert(sim.fire(Math.PI / 2, 0.35), `${id} should fire`)
    assert(sim.armed === null, `${id} is consumed by the shot`)
    assert(sim.lives === lives - 1, `${id} spends one life`)
    if (id === 'multi') {
      assert(sim.balls.length === 3, 'multi-shot launches three balls')
      const vx = sim.balls.map((ball) => ball.body.velocity.x)
      assert(Math.max(...vx) - Math.min(...vx) > 0.4, 'the three balls leave on different lines')
    } else {
      assert(sim.balls.length === 1, `${id} launches one ball`)
    }
    for (const ball of sim.balls) assert(ball.shot === id, `${id} marks the ball it fired`)
    if (id === 'heavy') {
      const ball = sim.balls[0]
      assert(ball.body.mass === POWER.heavyMass, 'heavy clay is denser')
      assert(ball.span.hx === POWER.heavyRadius, 'heavy clay is larger')
      assert(ball.damageScale === POWER.heavyDamage, 'heavy clay hits harder')
    }
    if (id === 'bouncy') {
      assert(sim.balls[0].body.material?.name === 'bouncy', 'bouncy uses the bouncy material')
    }
    assert(sim.fire(Math.PI / 2, 0.35) === false, `${id} cannot fire again while the first shot is live`)
    sim.arm('heavy')
    assert(sim.fire(Math.PI / 2, 0.35) === false, 'a load armed during flight waits')
    assert(sim.armed === 'heavy', 'a blocked fire does not spend the new load')
    sim.arm(null)
    endShot(sim)
    assert(sim.fire(Math.PI / 2, 0.35), `${id} leaves the next shot plain`)
    assert(sim.balls.length === 1 && sim.balls[0].shot === null, `${id} does not stick to the next shot`)
    assert(sim.balls[0].body.mass === TUNING.ballMass, 'the next shot is a normal ball')
    assert(sim.balls[0].body.material?.name === 'ball', 'the next shot uses the normal material')
  }

  const bouncy = new Simulation(openRange())
  bouncy.settle()
  const bouncyWood = pairRestitution(bouncy, 'bouncy', 'wood')
  const plainWood = pairRestitution(bouncy, 'ball', 'wood')
  assert(plainWood === RESTITUTION.ballWood && plainWood > 0.22, 'the everyday ball bounces off wood more than before')
  assert(pairRestitution(bouncy, 'ball', 'clay') === RESTITUTION.ballClay && RESTITUTION.ballClay > 0.06, 'the ball caroms off clay')
  assert(pairRestitution(bouncy, 'clay', 'clay') === RESTITUTION.clayClay && RESTITUTION.clayClay > 0.02, 'pots carom off each other')
  assert(bouncyWood >= 0.8 && bouncyWood >= plainWood + 0.4, 'super bouncy is clearly bouncier than the new base')
  bouncy.arm('bouncy')
  bouncy.fire(Math.PI / 2, 0.45)
  let peak = 0
  const limit = Math.ceil(12 / TUNING.fixedDt)
  for (let i = 0; i < limit; i++) {
    bouncy.step(TUNING.fixedDt)
    for (const ball of bouncy.balls) peak = Math.max(peak, ball.bounces)
    if (!bouncy.ball && bouncy.calmTime >= 0.35) break
  }
  assert(peak >= 3, `super bouncy should take extra bounces, saw ${peak}`)
  assert(!bouncy.ball, 'a bouncy shot still settles')

  const spec = SPECS.pot
  const bay: LevelDef = {
    id: 3,
    name: 'Blast bay',
    blurb: 'Two pots.',
    win: 'Two pots.',
    field: { halfW: 3.15, height: 12.2 },
    cannon: { x: 0, y: 0.42 },
    objects: [
      { kind: 'pot', x: -0.8, y: 3 },
      { kind: 'pot', x: 0.8, y: 3 },
    ],
  }
  const blast = new Simulation(bay)
  blast.arm('blast')
  assert(blast.fire(Math.PI / 2, 0.3), 'blast fires')
  const ball = blast.balls[0]
  ball.body.position.set(0, 3, 0)
  ball.body.velocity.set(0, 0, 0)
  ball.body.angularVelocity.set(0, 0, 0)
  ball.collisionResponse = false
  ball.detonate = true
  blast.step(TUNING.fixedDt)
  const pots = blast.events.filter((event) => event.type === 'break' && event.kind === 'pot')
  assert(pots.length === 2, `blast should break both pots, broke ${pots.length}`)
  assert(pots[0].type === 'break' && pots[0].base === spec.coins && pots[0].chain === 1 && pots[0].coins === spec.coins, 'the first pot pays face value')
  assert(pots[1].type === 'break' && pots[1].base === spec.coins && pots[1].chain === 2 && pots[1].coins === spec.coins * 2, 'the second pot in the same instant is a chain')
  assert(blast.coins === spec.coins * 3, 'pot coins add up on the shot')
  assert(blast.events.some((event) => event.type === 'blast'), 'the blast is visible to the renderer')
  assert(blast.armed === null && blast.balls.length === 0, 'the exploding ball is spent')
  assert(blast.fire(Math.PI / 2, 0.3), 'the shot after a blast is available')
  assert(blast.balls.length === 1 && blast.balls[0].shot === null, 'the shot after a blast is plain')
}

function pairRestitution(sim: Simulation, a: string, b: string): number {
  const key = [a, b].sort().join(':')
  const found = sim.world.contactmaterials.find((material) => {
    const names = [material.materials[0].name, material.materials[1].name].sort().join(':')
    return names === key
  })
  assert(found, `missing contact ${a}/${b}`)
  return found.restitution
}

function checkBallistics(): void {
  const angles = anglesFromPoint(0, 0, 10, 0, 20, 10).sort((a, b) => a - b)
  const s = Math.asin(0.25)
  const expected = [s / 2, (Math.PI - s) / 2]
  assert(angles.length === 2, `expected two loft angles, got ${angles.join(', ')}`)
  for (let i = 0; i < 2; i++) {
    const delta = Math.abs(angles[i] - expected[i])
    assert(delta < 0.02, `angle ${angles[i]} != ${expected[i]}`)
  }
}

function boxOf(object: (typeof LEVELS)[number]['objects'][number]): { minX: number; maxX: number; minY: number; maxY: number } {
  if (object.kind === 'pedestal') {
    const radius = (object.w ?? 0.36) / 2
    const height = object.h ?? 1
    return { minX: object.x - radius, maxX: object.x + radius, minY: object.y - height / 2, maxY: object.y + height / 2 }
  }
  if (object.kind === 'shelf') {
    const w = object.w ?? 1
    const h = object.h ?? 0.18
    return { minX: object.x - w / 2, maxX: object.x + w / 2, minY: object.y - h / 2, maxY: object.y + h / 2 }
  }
  const spec = SPECS[object.kind]
  return {
    minX: object.x - spec.halfW,
    maxX: object.x + spec.halfW,
    minY: object.y - spec.halfH,
    maxY: object.y + spec.halfH,
  }
}

function overlaps(a: { minX: number; maxX: number; minY: number; maxY: number }, b: typeof a): boolean {
  return a.minX < b.maxX - 1e-3 && a.maxX > b.minX + 1e-3 && a.minY < b.maxY - 1e-3 && a.maxY > b.minY + 1e-3
}

function variety(): void {
  assert(LEVELS.length === 10, 'expected 10 levels')
  assert(TUNING.lives === 5, 'a level gives 5 lives')
  const names = new Set<string>()
  for (let i = 0; i < LEVELS.length; i++) {
    const level = LEVELS[i]
    assert(level.id === i + 1, `level ${level.id} is out of order`)
    assert(level.name.length > 0 && level.blurb.length > 0 && level.win.length > 0, `${level.name} is missing copy`)
    assert(!names.has(level.name), `duplicate level name ${level.name}`)
    names.add(level.name)
    const breakables = level.objects.filter((object) => object.kind !== 'pedestal' && object.kind !== 'shelf')
    assert(breakables.length > 0 && breakables.length <= 12, `${level.name} has ${breakables.length} breakables`)
    assert(level.objects.length <= 24, `${level.name} has too many bodies for a phone`)
    assert(
      breakables.some((object) => object.required !== false),
      `${level.name} has no required target`,
    )
    const boxes = level.objects.map(boxOf)
    for (const box of boxes) {
      assert(box.minY > -0.02, `${level.name} intersects the floor`)
      assert(box.maxY < level.field.height, `${level.name} is above the field`)
      assert(box.minX > -level.field.halfW + 0.04 && box.maxX < level.field.halfW - 0.04, `${level.name} intersects a wall`)
    }
    for (let a = 0; a < boxes.length; a++) {
      for (let b = a + 1; b < boxes.length; b++) {
        assert(!overlaps(boxes[a], boxes[b]), `${level.name} has overlapping props`)
      }
    }
  }
  const kinds = new Set(LEVELS.flatMap((level) => level.objects.map((object) => object.kind)))
  for (const kind of ['jar', 'pot', 'vase', 'bottle', 'stone', 'crate', 'pedestal']) {
    assert(kinds.has(kind), `missing ${kind}`)
  }
  const stacked = LEVELS.some((level) => {
    const props = level.objects.filter((object) => object.kind !== 'pedestal' && object.kind !== 'shelf')
    return props.some((a, i) =>
      props.slice(i + 1).some((b) => a.kind === b.kind && Math.abs(a.x - b.x) < 0.05 && Math.abs(a.y - b.y) > 0.2),
    )
  })
  assert(stacked, 'need a stacked structure')
  const breakableCount = (level: (typeof LEVELS)[number]) =>
    level.objects.filter((object) => object.kind !== 'pedestal' && object.kind !== 'shelf').length
  for (let i = 1; i < LEVELS.length; i++) {
    if (i < 5) continue
    assert(
      breakableCount(LEVELS[i]) >= breakableCount(LEVELS[i - 1]),
      `${LEVELS[i].name} should be at least as full as ${LEVELS[i - 1].name}`,
    )
  }
}

function board(sim: Simulation, level: LevelDef): string {
  const rows = 24
  const cols = 29
  const { halfW, height } = level.field
  const grid = Array.from({ length: rows }, () => Array.from({ length: cols }, () => '·'))
  const paint = (x: number, y: number, ch: string) => {
    const c = Math.round(((x + halfW) / (halfW * 2)) * (cols - 1))
    const r = rows - 1 - Math.round((y / height) * (rows - 1))
    if (grid[r]?.[c] !== undefined) grid[r][c] = ch
  }
  paint(level.cannon.x, level.cannon.y, 'C')
  for (const actor of sim.actors) {
    if (actor.static) continue
    paint(actor.body.position.x, actor.body.position.y, actor.required ? actor.kind[0].toUpperCase() : actor.kind[0])
  }
  return grid.map((row) => row.join('')).join('\n')
}

function settleCheck(level: LevelDef): void {
  const sim = new Simulation(level)
  const drift = sim.settle()
  assert(drift < 0.18, `${level.name} moved ${drift.toFixed(3)} while settling`)
  const start = sim.remainingRequired()
  assert(start > 0, `${level.name} has no targets`)
  sim.wakeAll()
  for (let i = 0; i < 120; i++) sim.step(TUNING.fixedDt)
  assert(sim.remainingRequired() === start, `${level.name} broke before the first shot\n${board(sim, level)}`)
}

function play(level: LevelDef, shots: Shot[]): Simulation {
  const sim = new Simulation(level)
  sim.settle()
  for (const shot of shots) {
    if (sim.remainingRequired() === 0 || sim.lives <= 0) break
    sim.fire(shot.angle, shot.power)
    sim.runUntilCalm()
  }
  return sim
}

function parseShots(argv: string[]): Shot[] {
  const shots: Shot[] = []
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--shot') {
      const [angle, power] = (argv[i + 1] ?? '').split(',').map(Number)
      shots.push({ angle, power })
      i += 1
    }
  }
  return shots
}

function main(): void {
  checkBallistics()
  checkCoins()
  checkShop()
  checkThemes()
  checkPowers()
  variety()
  const argv = process.argv.slice(2)
  const levelFlag = argv.indexOf('--level')
  if (levelFlag >= 0) {
    const id = Number(argv[levelFlag + 1])
    const level = LEVELS.find((entry) => entry.id === id)
    assert(level, `no level ${id}`)
    const shots = parseShots(argv)
    const sim = play(level, shots)
    console.log(board(sim, level))
    console.log(`remaining ${sim.remainingRequired()} lives ${sim.lives} coins ${sim.coins}`)
    for (const impact of sim.impacts.slice(-12)) {
      console.log(
        `  ${impact.target} <- ${impact.other} impact ${impact.impact.toFixed(2)} dmg ${impact.damage.toFixed(2)} hp ${impact.health.toFixed(2)}`,
      )
    }
    return
  }

  for (const level of LEVELS) settleCheck(level)

  const tutorial = LEVELS[0]
  if (tutorial.hint) {
    const fresh = new Simulation(tutorial)
    fresh.settle()
    const start = fresh.remainingRequired()
    const after = play(tutorial, [tutorial.hint])
    assert(after.remainingRequired() < start, 'level 1 lined-up shot should break a target')
  }

  const file = new URL('./solutions.json', import.meta.url)
  if (!existsSync(file)) {
    console.error('Missing scripts/solutions.json. Run npm run solve.')
    process.exit(1)
  }
  const saved = JSON.parse(readFileSync(file, 'utf8')) as { levels: Record<string, Shot[]> }
  for (const level of LEVELS) {
    const shots = saved.levels[String(level.id)]
    assert(shots?.length, `${level.name} has no saved solution`)
    assert(shots.length <= TUNING.lives, `${level.name} solution uses more than 5 shots`)
    const sim = play(level, shots)
    if (sim.remainingRequired() !== 0) {
      console.error(board(sim, level))
      for (const impact of sim.impacts.slice(-15)) {
        console.error(
          `  ${impact.target} <- ${impact.other} impact ${impact.impact.toFixed(2)} dmg ${impact.damage.toFixed(2)}`,
        )
      }
      throw new Error(`${level.name} still has ${sim.remainingRequired()} targets`)
    }
    let base = 0
    let paid = 0
    for (const event of sim.events) {
      if (event.type !== 'break') continue
      assert(event.kind in SPECS, `${level.name} broke a ${event.kind}`)
      const spec = SPECS[event.kind as keyof typeof SPECS]
      assert(event.base === spec.coins, `${level.name} ${event.kind} base ${event.base}`)
      assert(event.coins === chainPayout(event.base, event.chain), `${level.name} chain payout`)
      base += event.base
      paid += event.coins
    }
    assert(base === shelfCoins(level), `${level.name} broke every piece`)
    assert(sim.coins === paid, `${level.name} coined ${sim.coins}, events sum to ${paid}`)
    if (level.id === 1) {
      const earned = sim.coins + sim.lives * TUNING.lifeBonus
      assert(shots.length >= 2, 'level 1’s saved clear is not a one-shot')
      assert(
        earned >= powerById('bouncy').price,
        `level 1 clear earns ${earned}, under the cheapest load ${powerById('bouncy').price}`,
      )
      console.log(`Level 1 first clear banks ${earned} (smash ${sim.coins} + lives ${sim.lives * TUNING.lifeBonus})`)
    }
    console.log(
      `Level ${level.id} ${level.name}: cleared in ${shots.length} shots, ${sim.lives} lives left, ${sim.coins} coins`,
    )
  }
}

try {
  main()
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
}
