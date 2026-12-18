import * as CANNON from 'cannon-es'
import { clampAngle, muzzleOf, speedFromPower, type Aabb } from './ballistics'
import { CHAIN_WINDOW, chainMultiplier, chainPayout, chainStep } from './chain'
import { POWER, powerById, type PowerId } from './powers'
import { GLAZES, RESTITUTION, SPECS, TUNING, isBreakKind, type BreakKind } from './tuning'
import type { Kind, LevelDef, LevelObject } from './types'

const GROUP = {
  static: 1,
  prop: 2,
  ball: 4,
  debris: 8,
} as const

const Z_AXIS = new CANNON.Vec3(0, 0, 1)

export interface Span {
  hx: number
  hy: number
  hz: number
}

export interface Actor {
  id: string
  kind: Kind
  required: boolean
  coins: number
  health: number
  broken: boolean
  queued: boolean
  static: boolean
  breakable: boolean
  body: CANNON.Body
  color: string
  span: Span
  hitVx: number
  hitVy: number
  shot: PowerId | null
  damageScale: number
  bounces: number
  detonate: boolean
  fuse: number
  slow: number
  /**
   * Which breakable a shard came from. The renderer uses it for theme colors.
   * Colliders, masses, and payouts ignore it.
   */
  debrisOf: Kind
}

export interface Impact {
  target: string
  other: string
  impact: number
  damage: number
  health: number
}

export interface BreakEvent {
  type: 'break'
  x: number
  y: number
  /** Coins paid, including the chain multiplier. */
  coins: number
  /** Piece value before the chain multiplier. */
  base: number
  /** 1 for a fresh smash, then 2, 3, … while the chain holds. */
  chain: number
  kind: Kind
  id: string
}

export interface BlastEvent {
  type: 'blast'
  x: number
  y: number
  radius: number
}

export type SimEvent = BreakEvent | BlastEvent

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function lockPlane(body: CANNON.Body): void {
  body.linearFactor.set(1, 1, 0)
  body.angularFactor.set(0, 0, 1)
}

/**
 * DOM-free cannon-es world. The browser renderer mirrors `actors`;
 * the level solver runs this same class in Node.
 *
 * Damage is applied on cannon's first-contact event, which is the impact
 * and not the resting contact that follows. Breaks are queued and flushed
 * after the step so the world is not mutated inside the solver.
 */
export class Simulation {
  readonly world: CANNON.World
  readonly actors: Actor[] = []
  readonly solids: Aabb[] = []
  readonly impacts: Impact[] = []
  readonly events: SimEvent[] = []
  readonly balls: Actor[] = []
  lives = TUNING.lives
  coins = 0
  calmTime = 0
  /** Sim seconds. Aiming advances this too, so a pause can break a chain. */
  time = 0
  chainLength = 0
  /** The next shot. Cleared when that shot actually leaves the barrel. */
  armed: PowerId | null = null

  private readonly byBody = new Map<CANNON.Body, Actor>()
  private readonly breakQueue: Actor[] = []
  private readonly ballMat: CANNON.Material
  private readonly bouncyMat: CANNON.Material
  private readonly heavyMat: CANNON.Material
  private readonly clayMat: CANNON.Material
  private readonly stoneMat: CANNON.Material
  private readonly woodMat: CANNON.Material
  private readonly nudge = new CANNON.Vec3()
  private readonly rng: () => number
  private acceptDamage = false
  private seq = 1
  private glaze = 0
  private shardCount = 0
  private lastBreakAt = -1

  constructor(readonly level: LevelDef) {
    this.rng = mulberry32(level.id * 100003 + 17)
    this.ballMat = new CANNON.Material('ball')
    this.bouncyMat = new CANNON.Material('bouncy')
    this.heavyMat = new CANNON.Material('heavy')
    this.clayMat = new CANNON.Material('clay')
    this.stoneMat = new CANNON.Material('stone')
    this.woodMat = new CANNON.Material('wood')

    const solver = new CANNON.GSSolver()
    solver.iterations = 12
    solver.tolerance = 0.001
    this.world = new CANNON.World({
      gravity: new CANNON.Vec3(0, -TUNING.gravity, 0),
      allowSleep: true,
      solver,
    })
    this.world.broadphase = new CANNON.NaiveBroadphase()
    this.world.defaultContactMaterial.friction = 0.4
    this.world.defaultContactMaterial.restitution = 0.05
    this.pair(this.ballMat, this.clayMat, 0.22, RESTITUTION.ballClay)
    this.pair(this.ballMat, this.stoneMat, 0.28, RESTITUTION.ballStone)
    this.pair(this.ballMat, this.woodMat, 0.32, RESTITUTION.ballWood)
    this.pair(this.bouncyMat, this.clayMat, 0.1, POWER.bouncyRestitution)
    this.pair(this.bouncyMat, this.stoneMat, 0.14, POWER.bouncyRestitution)
    this.pair(this.bouncyMat, this.woodMat, 0.1, POWER.bouncyRestitution)
    this.pair(this.heavyMat, this.clayMat, 0.4, POWER.heavyRestitution)
    this.pair(this.heavyMat, this.stoneMat, 0.45, POWER.heavyRestitution)
    this.pair(this.heavyMat, this.woodMat, 0.42, POWER.heavyRestitution)
    this.pair(this.clayMat, this.woodMat, 0.72, RESTITUTION.clayWood)
    this.pair(this.clayMat, this.clayMat, 0.5, RESTITUTION.clayClay)
    this.pair(this.stoneMat, this.woodMat, 0.78, RESTITUTION.stoneWood)
    this.pair(this.stoneMat, this.clayMat, 0.55, RESTITUTION.stoneClay)
    this.pair(this.stoneMat, this.stoneMat, 0.6, RESTITUTION.stoneStone)
    this.pair(this.woodMat, this.woodMat, 0.65, RESTITUTION.woodWood)

    this.addBounds()
    for (const object of level.objects) this.addObject(object)
  }

  private pair(a: CANNON.Material, b: CANNON.Material, friction: number, restitution: number): void {
    this.world.addContactMaterial(new CANNON.ContactMaterial(a, b, { friction, restitution }))
  }

  /** The first live ball, or null when the barrel is empty. */
  get ball(): Actor | null {
    return this.balls[0] ?? null
  }

  arm(id: PowerId | null): void {
    this.armed = id
  }

  /** Drop a shot that never came to rest so the next aim is not stuck. */
  abandonShot(): void {
    for (let i = this.balls.length - 1; i >= 0; i--) this.removeBall(this.balls[i])
  }

  /** Drop supports into contact, then freeze them so the opening frame is quiet. */
  settle(): number {
    this.acceptDamage = false
    const spawned = this.actors
      .filter((actor) => !actor.static)
      .map((actor) => ({ actor, x: actor.body.position.x, y: actor.body.position.y }))
    for (let i = 0; i < 240; i++) this.world.step(TUNING.fixedDt)
    let drift = 0
    for (const spawnedActor of spawned) {
      const dx = spawnedActor.actor.body.position.x - spawnedActor.x
      const dy = spawnedActor.actor.body.position.y - spawnedActor.y
      drift = Math.max(drift, Math.hypot(dx, dy))
      const speed = spawnedActor.actor.body.velocity.length()
      if (speed < 0.2) {
        spawnedActor.actor.body.velocity.set(0, 0, 0)
        spawnedActor.actor.body.angularVelocity.set(0, 0, 0)
        spawnedActor.actor.body.sleep()
      }
    }
    this.acceptDamage = true
    this.events.length = 0
    this.breakQueue.length = 0
    this.impacts.length = 0
    this.calmTime = 0
    this.time = 0
    this.chainLength = 0
    this.lastBreakAt = -1
    return drift
  }

  /** Wall-clock seconds while the world is not stepping, so aiming can end a chain. */
  noteIdle(dt: number): void {
    if (dt > 0) this.time += dt
  }

  /** Multiplier to show, or 0 once the chain window has passed. */
  chainShown(): number {
    if (this.chainLength < 2 || this.lastBreakAt < 0) return 0
    if (this.time - this.lastBreakAt > CHAIN_WINDOW) return 0
    return chainMultiplier(this.chainLength)
  }

  wakeAll(): void {
    for (const actor of this.actors) {
      if (!actor.static) actor.body.wakeUp()
    }
  }

  fire(angle: number, power: number): boolean {
    if (this.balls.length > 0 || this.lives <= 0) return false
    const shot = this.armed
    this.armed = null
    const offsets = shot === 'multi' ? [-POWER.multiSpread, 0, POWER.multiSpread] : [0]
    for (const offset of offsets) this.spawnBall(clampAngle(angle + offset), power, shot, offset)
    this.lives -= 1
    this.calmTime = 0
    this.impacts.length = 0
    this.wakeAll()
    return true
  }

  step(dt: number): void {
    this.time += dt
    this.world.step(dt)
    this.flushBreaks()
    this.updateBalls(dt)
    if (this.isCalm()) this.calmTime += dt
    else this.calmTime = 0
  }

  runUntilCalm(maxSeconds = 8): void {
    const maxSteps = Math.ceil(maxSeconds / TUNING.fixedDt)
    for (let i = 0; i < maxSteps; i++) {
      this.step(TUNING.fixedDt)
      const resting = !this.ball && this.calmTime >= 0.35
      const cleared = this.remainingRequired() === 0 && !this.ball && this.calmTime >= 0.2
      if (resting || cleared) return
    }
  }

  remainingRequired(): number {
    let count = 0
    for (const actor of this.actors) {
      if (actor.required && !actor.broken) count += 1
    }
    return count
  }

  drainEvents(): SimEvent[] {
    return this.events.splice(0, this.events.length)
  }

  private isCalm(): boolean {
    for (const ball of this.balls) {
      if (this.moving(ball.body)) return false
    }
    for (const actor of this.actors) {
      if (actor.static || actor.kind === 'ball') continue
      if (actor.body.sleepState === CANNON.Body.SLEEPING) continue
      if (this.moving(actor.body)) return false
    }
    return true
  }

  private moving(body: CANNON.Body): boolean {
    return body.velocity.length() > 0.5 || body.angularVelocity.length() > 0.9
  }

  private spawnBall(angle: number, power: number, shot: PowerId | null, offset: number): void {
    const speed = speedFromPower(power)
    const muzzle = muzzleOf(this.level.cannon, angle)
    const heavy = shot === 'heavy'
    const radius = heavy ? POWER.heavyRadius : TUNING.ballRadius
    const lateral = shot === 'multi' ? Math.sign(offset) * 0.1 : 0
    const actor = this.makeActor({
      kind: 'ball',
      x: muzzle.x - Math.sin(angle) * lateral,
      y: muzzle.y + Math.cos(angle) * lateral,
      mass: heavy ? POWER.heavyMass : TUNING.ballMass,
      health: 1e9,
      coins: 0,
      required: false,
      breakable: false,
      color: shot ? powerById(shot).color : '#f6f1e6',
      span: { hx: radius, hy: radius, hz: radius },
      group: GROUP.ball,
      mask: GROUP.static | GROUP.prop | GROUP.debris,
      material: shot === 'bouncy' ? this.bouncyMat : heavy ? this.heavyMat : this.ballMat,
      damping: 0,
      angularDamping: 0.02,
    })
    actor.shot = shot
    actor.damageScale = heavy ? POWER.heavyDamage : 1
    actor.fuse = shot === 'blast' ? POWER.blastFuse : 0
    actor.body.velocity.set(Math.cos(angle) * speed, Math.sin(angle) * speed, 0)
    actor.body.angularVelocity.set(0, 0, speed * 0.12)
    this.balls.push(actor)
    if (shot === 'bouncy') {
      actor.body.addEventListener('collide', (event: { body?: CANNON.Body }) => {
        const other = event.body ? this.byBody.get(event.body) : undefined
        if (other?.kind === 'shard') return
        actor.bounces += 1
      })
    } else if (shot === 'blast') {
      actor.body.addEventListener('collide', (event: { body?: CANNON.Body; contact?: CANNON.ContactEquation }) => {
        if (actor.detonate || !event.body || !event.contact) return
        if (Math.abs(event.contact.getImpactVelocityAlongNormal()) < TUNING.minImpact) return
        const other = this.byBody.get(event.body)
        if (other?.kind === 'shard') return
        actor.detonate = true
      })
    }
  }

  private updateBalls(dt: number): void {
    const height = this.level.field.height
    const halfW = this.level.field.halfW
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const ball = this.balls[i]
      const { x, y } = ball.body.position
      const inField = y > -0.2 && y < height + 0.6 && Math.abs(x) < halfW + 0.4
      if (ball.shot === 'blast') {
        ball.fuse -= dt
        if (ball.detonate || ball.fuse <= 0) {
          if (inField) this.explode(ball)
          else this.removeBall(ball)
          continue
        }
      } else if (ball.shot === 'bouncy' && ball.bounces >= POWER.bouncyBounces) {
        // The landing that reaches the cap can leave a deep contact. Keep the speed down
        // for the frames after it, or the solver launches another full arc.
        ball.body.material = this.ballMat
        ball.body.linearDamping = POWER.bouncyDamping
        ball.body.angularDamping = POWER.bouncyDamping
        const speed = ball.body.velocity.length()
        if (speed > 1.2) ball.body.velocity.scale(1.2 / speed, ball.body.velocity)
      }
      if (y < -1 || y > height + 1.4 || Math.abs(x) > halfW + 0.85) {
        this.removeBall(ball)
        continue
      }
      if (ball.shot === 'blast') continue
      if (ball.body.velocity.length() < 0.45 || ball.body.sleepState === CANNON.Body.SLEEPING) {
        ball.slow += dt
        if (ball.slow > 0.35) this.removeBall(ball)
      } else {
        ball.slow = 0
      }
    }
  }

  /** Radial hit after the solver step, so the world is not edited inside a contact callback. */
  private explode(ball: Actor): void {
    const index = this.balls.indexOf(ball)
    if (index < 0) return
    const x = ball.body.position.x
    const y = ball.body.position.y
    const radius = POWER.blastRadius
    this.events.push({ type: 'blast', x, y, radius })
    this.removeBall(ball)
    const targets = this.actors.slice()
    for (const actor of targets) {
      if (actor.static || actor.broken || actor.kind === 'ball' || actor.kind === 'shard') continue
      const dx = actor.body.position.x - x
      const dy = actor.body.position.y - y
      const dist = Math.hypot(dx, dy)
      if (dist > radius) continue
      const falloff = 1 - dist / radius
      const nx = dist < 1e-4 ? 0 : dx / dist
      const ny = dist < 1e-4 ? 1 : dy / dist
      if (actor.breakable && !actor.queued) {
        actor.health -= POWER.blastDamage * falloff
        if (actor.health <= 0) {
          actor.queued = true
          actor.hitVx = nx * 4
          actor.hitVy = Math.abs(ny) * 3 + 1.2
          this.breakQueue.push(actor)
          continue
        }
      }
      if (actor.body.mass <= 0) continue
      actor.body.wakeUp()
      this.nudge.set(nx * POWER.blastImpulse * falloff, ny * POWER.blastImpulse * falloff + 0.35 * falloff, 0)
      actor.body.applyImpulse(this.nudge)
      const speed = actor.body.velocity.length()
      if (speed > 8) actor.body.velocity.scale(8 / speed, actor.body.velocity)
    }
    this.flushBreaks()
  }

  private removeBall(actor: Actor): void {
    const index = this.balls.indexOf(actor)
    if (index < 0) return
    this.balls.splice(index, 1)
    this.removeActor(actor)
  }

  private flushBreaks(): void {
    if (this.breakQueue.length === 0) return
    const queued = this.breakQueue.splice(0, this.breakQueue.length)
    for (const actor of queued) {
      if (actor.broken) continue
      this.shatter(actor)
    }
  }

  private shatter(actor: Actor): void {
    actor.broken = true
    actor.health = 0
    const x = actor.body.position.x
    const y = actor.body.position.y
    const color = actor.color
    const span = actor.span
    const vx = actor.hitVx
    const vy = actor.hitVy
    const kind = actor.kind
    const gap = this.lastBreakAt < 0 ? Number.POSITIVE_INFINITY : this.time - this.lastBreakAt
    this.chainLength = chainStep(this.chainLength, gap)
    this.lastBreakAt = this.time
    const paid = chainPayout(actor.coins, this.chainLength)
    if (paid > 0) this.coins += paid
    this.events.push({
      type: 'break',
      x,
      y,
      coins: paid,
      base: actor.coins,
      chain: this.chainLength,
      kind,
      id: actor.id,
    })
    this.removeActor(actor)
    this.spawnShards(kind, color, span, x, y, vx, vy)
    this.wakeAll()
  }

  private spawnShards(
    kind: Kind,
    color: string,
    span: Span,
    x: number,
    y: number,
    vx: number,
    vy: number,
  ): void {
    const count = kind === 'bottle' ? 4 : kind === 'stone' ? 5 : 6
    for (let i = 0; i < count; i++) {
      if (this.shardCount >= TUNING.shardCap) return
      const angle = (i / count) * Math.PI * 2 + this.rng() * 0.4
      const dist = Math.max(span.hx, span.hy) * 0.18
      const hx = 0.055 + this.rng() * 0.035
      const hy = 0.045 + this.rng() * 0.03
      const hz = 0.05 + this.rng() * 0.03
      const actor = this.makeActor({
        kind: 'shard',
        x: x + Math.cos(angle) * dist,
        y: y + Math.sin(angle) * dist * 0.45,
        mass: 0.16,
        health: 1e9,
        coins: 0,
        required: false,
        breakable: false,
        color,
        span: { hx, hy, hz },
        group: GROUP.debris,
        mask: GROUP.static | GROUP.prop | GROUP.ball,
        material: kind === 'stone' ? this.stoneMat : kind === 'crate' ? this.woodMat : this.clayMat,
        damping: 0.2,
        angularDamping: 0.28,
        debrisOf: kind,
      })
      const speed = 1.4 + this.rng() * 2.1
      let svx = vx * 0.12 + Math.cos(angle) * speed
      let svy = vy * 0.12 + Math.abs(Math.sin(angle)) * speed + 0.8
      const mag = Math.hypot(svx, svy)
      if (mag > 6) {
        svx = (svx / mag) * 6
        svy = (svy / mag) * 6
      }
      actor.body.velocity.set(svx, svy, 0)
      actor.body.angularVelocity.set(0, 0, (this.rng() * 2 - 1) * 4)
      actor.body.quaternion.setFromAxisAngle(Z_AXIS, this.rng() * Math.PI * 2)
      this.shardCount += 1
    }
  }

  private onHit(actor: Actor, otherBody: CANNON.Body, contact: CANNON.ContactEquation): void {
    if (!this.acceptDamage || !actor.breakable || actor.broken || actor.queued) return
    const other = this.byBody.get(otherBody)
    if (!other) return
    const impact = Math.abs(contact.getImpactVelocityAlongNormal())
    let damage = 0
    if (impact >= TUNING.minImpact) {
      if (other.kind === 'ball') damage = impact * TUNING.ballScale * other.damageScale
      else if (other.kind === 'shard') damage = impact * TUNING.shardScale
      else if (other.static) damage = impact * TUNING.staticScale
      else damage = impact * TUNING.propScale * Math.sqrt(Math.max(other.body.mass, 0.2))
    }
    if (this.impacts.length < 80) {
      this.impacts.push({
        target: actor.id,
        other: other.id,
        impact,
        damage,
        health: actor.health - damage,
      })
    }
    if (damage <= 0) return
    actor.health -= damage
    if (actor.health <= 0) {
      actor.queued = true
      actor.hitVx = other.body.velocity.x
      actor.hitVy = other.body.velocity.y
      this.breakQueue.push(actor)
    }
  }

  private addBounds(): void {
    const { halfW, height } = this.level.field
    this.addBox({
      kind: 'ground',
      x: 0,
      y: -0.28,
      w: halfW * 2 + 1.6,
      h: 0.56,
      d: 2.6,
      color: '#6b4630',
    })
    this.addBox({
      kind: 'wall',
      x: -halfW - 0.16,
      y: height / 2,
      w: 0.32,
      h: height + 0.8,
      d: 2.2,
      color: '#2c241e',
    })
    this.addBox({
      kind: 'wall',
      x: halfW + 0.16,
      y: height / 2,
      w: 0.32,
      h: height + 0.8,
      d: 2.2,
      color: '#2c241e',
    })
  }

  private addObject(object: LevelObject): void {
    if (object.kind === 'pedestal') {
      const radius = (object.w ?? 0.36) / 2
      const height = object.h ?? 1
      const shape = new CANNON.Cylinder(radius, radius * 1.06, height, 8)
      this.makeActor({
        kind: 'pedestal',
        x: object.x,
        y: object.y,
        mass: 0,
        health: 1e9,
        coins: 0,
        required: false,
        breakable: false,
        color: '#7a5136',
        span: { hx: radius, hy: height / 2, hz: radius },
        group: GROUP.static,
        mask: GROUP.prop | GROUP.ball | GROUP.debris,
        material: this.woodMat,
        damping: 0,
        angularDamping: 0,
        shape,
        solid: { hx: radius, hy: height / 2 },
      })
      return
    }
    if (object.kind === 'shelf') {
      this.addBox({
        kind: 'shelf',
        x: object.x,
        y: object.y,
        w: object.w ?? 1,
        h: object.h ?? 0.18,
        d: object.d ?? 1.25,
        color: '#8a5a38',
      })
      return
    }
    if (!isBreakKind(object.kind)) return
    const spec = SPECS[object.kind]
    // Boxes sit still on shelves. cannon-es cylinders are convex hulls and kick off thin platforms.
    const shape = new CANNON.Box(new CANNON.Vec3(spec.halfW, spec.halfH, spec.halfD))
    const required = object.required ?? spec.required
    this.makeActor({
      kind: object.kind,
      x: object.x,
      y: object.y,
      mass: spec.mass,
      health: spec.health,
      coins: spec.coins,
      required,
      breakable: true,
      color: this.colorFor(object.kind),
      span: { hx: spec.halfW, hy: spec.halfH, hz: spec.halfD },
      group: GROUP.prop,
      mask: GROUP.static | GROUP.prop | GROUP.ball | GROUP.debris,
      material: this.materialFor(object.kind),
      damping: 0.05,
      angularDamping: 0.14,
      shape,
    })
  }

  private addBox(opts: {
    kind: Kind
    x: number
    y: number
    w: number
    h: number
    d: number
    color: string
  }): void {
    const hx = opts.w / 2
    const hy = opts.h / 2
    const hz = opts.d / 2
    this.makeActor({
      kind: opts.kind,
      x: opts.x,
      y: opts.y,
      mass: 0,
      health: 1e9,
      coins: 0,
      required: false,
      breakable: false,
      color: opts.color,
      span: { hx, hy, hz },
      group: GROUP.static,
      mask: GROUP.prop | GROUP.ball | GROUP.debris,
      material: this.woodMat,
      damping: 0,
      angularDamping: 0,
      shape: new CANNON.Box(new CANNON.Vec3(hx, hy, hz)),
      solid: { hx, hy },
    })
  }

  private makeActor(opts: {
    kind: Kind
    x: number
    y: number
    mass: number
    health: number
    coins: number
    required: boolean
    breakable: boolean
    color: string
    span: Span
    group: number
    mask: number
    material: CANNON.Material
    damping: number
    angularDamping: number
    shape?: CANNON.Shape
    solid?: { hx: number; hy: number }
    debrisOf?: Kind
  }): Actor {
    const shape = opts.shape ?? new CANNON.Sphere(opts.span.hx)
    const body = new CANNON.Body({
      mass: opts.mass,
      shape,
      position: new CANNON.Vec3(opts.x, opts.y, 0),
      material: opts.material,
      linearDamping: opts.damping,
      angularDamping: opts.angularDamping,
      collisionFilterGroup: opts.group,
      collisionFilterMask: opts.mask,
      allowSleep: true,
      sleepSpeedLimit: opts.kind === 'ball' ? 0.4 : 0.28,
      sleepTimeLimit: 0.4,
    })
    lockPlane(body)
    const actor: Actor = {
      id: `${opts.kind}-${this.seq++}`,
      kind: opts.kind,
      required: opts.required,
      coins: opts.coins,
      health: opts.health,
      broken: false,
      queued: false,
      static: opts.mass === 0,
      breakable: opts.breakable,
      body,
      color: opts.color,
      span: opts.span,
      hitVx: 0,
      hitVy: 0,
      shot: null,
      damageScale: 1,
      bounces: 0,
      detonate: false,
      fuse: 0,
      slow: 0,
      debrisOf: opts.debrisOf ?? opts.kind,
    }
    if (opts.breakable) {
      body.addEventListener('collide', (event: { body?: CANNON.Body; contact?: CANNON.ContactEquation }) => {
        if (!event.body || !event.contact) return
        this.onHit(actor, event.body, event.contact)
      })
    }
    this.world.addBody(body)
    this.actors.push(actor)
    this.byBody.set(body, actor)
    if (opts.solid) {
      const r = TUNING.ballRadius
      this.solids.push({
        minX: opts.x - opts.solid.hx - r,
        maxX: opts.x + opts.solid.hx + r,
        minY: opts.y - opts.solid.hy - r,
        maxY: opts.y + opts.solid.hy + r,
      })
    }
    return actor
  }

  private removeActor(actor: Actor): void {
    this.world.removeBody(actor.body)
    this.byBody.delete(actor.body)
    const index = this.actors.indexOf(actor)
    if (index >= 0) this.actors.splice(index, 1)
  }

  private materialFor(kind: BreakKind): CANNON.Material {
    if (kind === 'stone') return this.stoneMat
    if (kind === 'crate') return this.woodMat
    return this.clayMat
  }

  private colorFor(kind: BreakKind): string {
    if (kind === 'stone') return '#b7b1a6'
    if (kind === 'crate') return '#c4894f'
    const color = GLAZES[this.glaze % GLAZES.length]
    this.glaze += 1
    return color
  }
}
