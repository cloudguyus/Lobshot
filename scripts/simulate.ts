import { readFileSync, existsSync } from 'node:fs'
import { anglesFromPoint } from '../src/game/ballistics'
import { LEVELS } from '../src/game/levels'
import { coinsToBank, progressUnlocked } from '../src/game/storage'
import { Simulation } from '../src/game/sim'
import { SPECS, TUNING } from '../src/game/tuning'
import type { LevelDef, Shot } from '../src/game/types'

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message)
}

function checkCoins(): void {
  assert(coinsToBank(false, 33, 15) === 48, 'a first clear banks smash coins plus the life bonus')
  assert(coinsToBank(true, 33, 15) === 0, 'a replay does not add coins')
  assert(coinsToBank(true, 10, 0) === 0, 'a failed replay does not add coins')
  assert(coinsToBank(false, 10, 0) === 10, 'a first failed attempt keeps the smashed coins')
  assert(progressUnlocked(5, [1, 2, 3, 4, 5], 10) === 6, 'clearing the old finale unlocks the new level')
  assert(progressUnlocked(5, [1, 2, 3, 4], 10) === 5, 'an uncleared open level stays open')
  assert(progressUnlocked(10, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 10) === 10, 'a full clear stays on the last level')
  assert(progressUnlocked(1, [], 10) === 1, 'a fresh save opens level 1')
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
