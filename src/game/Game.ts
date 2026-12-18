import { clampAngle, flightPath } from './ballistics'
import { Sfx } from './audio'
import { AimInput } from './input'
import { LEVELS, levelById } from './levels'
import { Simulation } from './sim'
import { Stage } from './stage'
import { BALL_TINT, POWER, POWERS, buyPower, consumePower, loadedLabel, powerById, refundPower, type PowerId } from './powers'
import { ammoStyle, themeCopy, type ThemeId } from './theme'
import { chainMultiplier } from './chain'
import { depositCoins, freshSave, loadSave, writeSave, type Save } from './storage'
import { TUNING } from './tuning'
import { Ui, type LevelButtonModel } from './ui'
import type { LevelDef } from './types'

type Mode = 'title' | 'levels' | 'aim' | 'flight' | 'won' | 'lost'

export class Game {
  private readonly stage: Stage
  private readonly input: AimInput
  private readonly ui: Ui
  private readonly audio = new Sfx()
  private readonly fine: boolean
  private readonly reduce: boolean
  private save: Save
  private sim: Simulation | null = null
  private level: LevelDef = LEVELS[0]
  private mode: Mode = 'title'
  private raf = 0
  private last = 0
  private acc = 0
  private flightTime = 0
  private celebrate = 0
  private committed = false
  private replay = false
  private finished = false
  private readonly visualViewport: VisualViewport | null
  private readonly resizeObserver: ResizeObserver
  private breaksThisShot = 0
  private shopOpen = false
  private resultView: {
    win: boolean
    smash: number
    bonus: number
    round: number
    banked: number
    marks: number
  } | null = null
  private previewKey = ''
  private previewCache: { x: number; y: number }[] = []
  private readonly onKey: (event: KeyboardEvent) => void
  private readonly onResize: () => void
  private readonly onLost: (event: Event) => void

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.fine = window.matchMedia('(pointer: fine)').matches
    this.reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    this.save = loadSave()
    this.audio.muted = this.save.muted
    this.stage = new Stage(canvas, this.save.theme)
    this.input = new AimInput(
      canvas,
      () => this.stage.camera,
      () => this.level.cannon,
      {
        engage: () => this.audio.unlock(),
        change: () => {
          this.ui.setCoach(this.coachLine())
          this.ui.setFireEnabled(this.canFire())
        },
        fire: () => this.launch(),
      },
    )
    this.ui = new Ui(document.querySelector('#ui') as HTMLElement, {
      continue: () => this.continue(),
      levels: () => this.openLevels(),
      back: () => this.showTitle(),
      start: (id) => this.startLevel(id),
      mute: () => this.toggleMute(),
      reset: () => this.resetProgress(),
      fire: () => this.launch(),
      shop: () => this.openShop(),
      closeShop: () => this.closeShop(),
      buy: (id) => this.buy(id),
      refund: () => this.refund(),
      theme: (id) => this.chooseTheme(id),
    })
    this.ui.setTheme(this.save.theme)
    this.ui.setMuted(this.save.muted)
    this.onKey = (event) => {
      if (event.key !== 'Escape') return
      if (this.shopOpen) {
        this.closeShop()
        return
      }
      if (this.mode === 'levels') this.showTitle()
      else if (this.mode !== 'title') this.openLevels()
    }
    this.onResize = () => this.stage.resize()
    this.onLost = (event) => {
      event.preventDefault()
      this.stop()
      const fallback = document.querySelector<HTMLElement>('#fallback')
      if (fallback) fallback.hidden = false
    }
    this.visualViewport = window.visualViewport
    this.resizeObserver = new ResizeObserver(() => this.stage.resize())
    this.resizeObserver.observe(canvas)
    window.addEventListener('keydown', this.onKey)
    window.addEventListener('resize', this.onResize)
    this.visualViewport?.addEventListener('resize', this.onResize)
    this.visualViewport?.addEventListener('scroll', this.onResize)
    canvas.addEventListener('webglcontextlost', this.onLost)
  }

  start(): void {
    this.showTitle()
    this.last = performance.now()
    this.raf = requestAnimationFrame(this.frame)
  }

  stop(): void {
    cancelAnimationFrame(this.raf)
  }

  destroy(): void {
    this.stop()
    this.input.destroy()
    this.stage.destroy()
    window.removeEventListener('keydown', this.onKey)
    window.removeEventListener('resize', this.onResize)
    this.visualViewport?.removeEventListener('resize', this.onResize)
    this.visualViewport?.removeEventListener('scroll', this.onResize)
    this.resizeObserver.disconnect()
    this.canvas.removeEventListener('webglcontextlost', this.onLost)
  }

  private frame = (now: number): void => {
    this.raf = requestAnimationFrame(this.frame)
    const raw = (now - this.last) / 1000
    this.last = now
    if (raw > 0.25) {
      this.acc = 0
      this.stage.render()
      return
    }
    const dt = Math.min(0.05, raw)
    this.tick(dt, now)
  }

  private tick(dt: number, now: number): void {
    if (this.mode === 'flight' && this.sim) {
      this.acc += dt
      let steps = 0
      let simulated = 0
      while (this.acc >= TUNING.fixedDt && steps < 8) {
        this.sim.step(TUNING.fixedDt)
        this.acc -= TUNING.fixedDt
        simulated += TUNING.fixedDt
        steps += 1
      }
      this.flightTime += simulated
      this.consumeBreaks()
      this.stage.setCannon(this.level.cannon.x, this.level.cannon.y, this.input.angle)
      this.stage.setTrajectory([])
      this.stage.setLoaded(false)
      if (!this.finished && this.sim.remainingRequired() === 0) {
        this.celebrate += dt
        if (this.celebrate >= 0.72) this.win()
      } else if (!this.finished && !this.sim.ball && this.sim.calmTime >= 0.4) {
        this.resolve()
      } else if (!this.finished && this.flightTime > this.flightCap()) {
        this.resolve()
      }
    } else if (this.mode === 'title' || this.mode === 'levels') {
      const bob = this.reduce ? 0 : Math.sin(now / 850) * 0.08
      this.stage.setCannon(this.level.cannon.x, this.level.cannon.y, Math.PI / 2 + bob)
      this.stage.setTrajectory([])
      this.stage.setLoaded(true)
    } else if (this.mode === 'aim' && this.sim) {
      this.sim.noteIdle(dt)
      this.stage.setCannon(this.level.cannon.x, this.level.cannon.y, this.input.angle)
      const showArc = Boolean(this.level.hint && !this.input.interacted) || this.input.interacted || this.input.dragging
      this.stage.setTrajectory(showArc ? this.previewPoints() : [])
      this.stage.setLoaded(true)
      this.ui.setPower(this.input.dragging || this.input.keyboard ? this.input.power : null)
      this.ui.setFireEnabled(this.canFire())
    } else {
      this.stage.setTrajectory([])
      this.stage.setLoaded(false)
    }

    if (this.sim && (this.mode === 'aim' || this.mode === 'flight')) {
      this.ui.setHud(this.save.coins, this.unbankedCoins(), this.sim.lives, TUNING.lives)
      this.ui.setChain(this.sim.chainShown())
    }
    if (this.sim) this.stage.sync(this.sim.actors)
    this.stage.render()
  }

  private showTitle(): void {
    this.input.setEnabled(false)
    this.mode = 'title'
    this.loadBackdrop(this.continueId())
    const label = this.save.cleared.length > 0 || this.save.unlocked > 1 ? 'Continue' : 'Play'
    this.ui.showTitle(label, this.save.coins)
    this.syncLook()
  }

  private openLevels(): void {
    if (this.sim && this.sim.remainingRequired() === 0 && (this.mode === 'aim' || this.mode === 'flight') && !this.finished) {
      this.win()
      return
    }
    if (this.mode === 'aim' || this.mode === 'flight') this.bank(0)
    this.input.setEnabled(false)
    this.mode = 'levels'
    if (!this.sim) this.loadBackdrop(this.continueId())
    this.ui.showLevels(this.levelButtons())
  }

  private continue(): void {
    this.audio.unlock()
    this.startLevel(this.continueId())
  }

  private startLevel(id: number): void {
    this.audio.unlock()
    if (id > this.save.unlocked) return
    this.shopOpen = false
    this.ui.hideShop()
    this.resultView = null
    this.level = levelById(id)
    this.sim = new Simulation(this.level)
    this.sim.settle()
    this.sim.arm(this.save.armed)
    this.stage.clearDynamics()
    this.stage.setField(this.level)
    this.replay = this.save.cleared.includes(id)
    this.committed = false
    this.finished = false
    this.flightTime = 0
    this.celebrate = 0
    this.acc = 0
    this.breaksThisShot = 0
    const hint = this.level.hint
    this.input.reset(hint?.angle ?? 1.2, hint?.power ?? 0.58)
    this.enterAim()
  }

  private enterAim(): void {
    this.mode = 'aim'
    this.input.setEnabled(true)
    this.ui.showPlay(`Level ${this.level.id}`, this.level.name)
    this.ui.setCoach(this.coachLine())
    this.ui.setFireEnabled(this.canFire())
    this.ui.setFireVisible(true)
    if (this.sim) this.ui.setHud(this.save.coins, this.unbankedCoins(), this.sim.lives, TUNING.lives)
    this.syncLook()
  }

  private launch(): void {
    if (!this.sim || !this.canFire()) return
    this.audio.unlock()
    const fired = this.sim.fire(this.input.angle, this.input.power)
    if (!fired) return
    if (this.save.armed) {
      const spent = consumePower({ coins: this.save.coins, armed: this.save.armed })
      this.save.coins = spent.coins
      this.save.armed = spent.armed
      writeSave(this.save)
    }
    this.input.interacted = true
    this.input.dragging = false
    this.mode = 'flight'
    this.flightTime = 0
    this.celebrate = 0
    this.breaksThisShot = 0
    this.input.setEnabled(false)
    this.stage.popMuzzle()
    this.stage.setLoaded(false)
    this.stage.kick(0.045)
    this.audio.fire()
    if (typeof navigator.vibrate === 'function') navigator.vibrate(12)
    this.ui.setCoach(null)
    this.ui.setPower(null)
    this.ui.setFireEnabled(false)
    this.ui.setFireVisible(false)
    this.syncLook()
  }

  /** A bouncy miss stays in the air longer than a clay ball. */
  private flightCap(): number {
    const balls = this.sim?.balls
    if (!balls) return 8
    for (let i = 0; i < balls.length; i++) {
      if (balls[i].shot === 'bouncy') return 10
    }
    return 8
  }

  private resolve(): void {
    if (!this.sim || this.finished || this.mode !== 'flight') return
    if (this.sim.balls.length > 0) this.sim.abandonShot()
    if (this.sim.remainingRequired() === 0) this.win()
    else if (this.sim.lives <= 0) this.lose()
    else this.enterAim()
  }

  private win(): void {
    if (!this.sim || this.finished) return
    const bonus = this.sim.lives * TUNING.lifeBonus
    const { smash, earned, banked } = this.bank(bonus)
    const key = String(this.level.id)
    const previousBest = this.save.best[key] ?? 0
    this.save.best[key] = Math.max(previousBest, earned)
    if (!this.save.cleared.includes(this.level.id)) this.save.cleared.push(this.level.id)
    if (this.level.id < LEVELS.length) this.save.unlocked = Math.max(this.save.unlocked, this.level.id + 1)
    writeSave(this.save)
    this.finished = true
    this.mode = 'won'
    this.input.setEnabled(false)
    this.audio.win()
    this.resultView = {
      win: true,
      smash,
      bonus,
      round: earned,
      banked,
      marks: kilnMarks(this.sim.lives),
    }
    this.presentResult()
    this.ui.setHud(this.save.coins, 0, this.sim.lives, TUNING.lives)
  }

  private lose(): void {
    if (!this.sim || this.finished) return
    const { smash, banked } = this.bank(0)
    this.finished = true
    this.mode = 'lost'
    this.input.setEnabled(false)
    this.audio.fail()
    this.resultView = { win: false, smash, bonus: 0, round: smash, banked, marks: 0 }
    this.presentResult()
    this.ui.setHud(this.save.coins, 0, this.sim.lives, TUNING.lives)
  }

  private presentResult(): void {
    if (!this.resultView || !this.sim) return
    const view = this.resultView
    const copy = themeCopy(this.save.theme)
    const best = this.save.best[String(this.level.id)] ?? 0
    const note = view.win
      ? this.replay
        ? copy.noteReplay
        : view.round >= best
          ? copy.noteBest
          : copy.noteBestNamed(best)
      : view.banked === 0 && this.replay
        ? copy.noteFailReplay
        : copy.noteFail
    const hasNext = this.level.id < LEVELS.length
    this.ui.showResult({
      win: view.win,
      kicker: view.win ? copy.winKicker : copy.loseKicker,
      title: view.win ? this.level.win : copy.loseTitle,
      smash: view.smash,
      bonus: view.bonus,
      round: view.round,
      banked: view.banked,
      marks: view.marks,
      note,
      actions: view.win
        ? [
            ...(hasNext ? [{ label: 'Next level', primary: true, run: () => this.startLevel(this.level.id + 1) }] : []),
            { label: 'Replay', primary: !hasNext, run: () => this.startLevel(this.level.id) },
            { label: 'Shop', run: () => this.openShop() },
            { label: 'Levels', run: () => this.openLevels() },
          ]
        : [
            { label: 'Try again', primary: true, run: () => this.startLevel(this.level.id) },
            { label: 'Shop', run: () => this.openShop() },
            { label: 'Levels', run: () => this.openLevels() },
          ],
    })
  }

  private bank(bonus: number): { smash: number; earned: number; banked: number } {
    if (!this.sim || this.committed) return { smash: 0, earned: 0, banked: 0 }
    const smash = this.sim.coins
    const earned = smash + bonus
    const key = String(this.level.id)
    const already = this.save.smashBanked[key] ?? 0
    const banked = depositCoins(this.replay, smash, bonus, already)
    if (!this.replay && smash > already) this.save.smashBanked[key] = smash
    this.save.coins += banked
    this.committed = true
    writeSave(this.save)
    return { smash, earned, banked }
  }

  private toggleMute(): void {
    this.audio.unlock()
    this.save.muted = !this.save.muted
    this.audio.muted = this.save.muted
    writeSave(this.save)
    this.ui.setMuted(this.save.muted)
  }

  private resetProgress(): void {
    this.shopOpen = false
    this.ui.hideShop()
    this.resultView = null
    this.save = freshSave()
    this.audio.muted = false
    writeSave(this.save)
    this.stage.setTheme('original')
    this.ui.setTheme('original')
    this.ui.setMuted(false)
    this.showTitle()
  }

  private chooseTheme(id: ThemeId): void {
    if (id === this.save.theme) return
    this.save.theme = id
    writeSave(this.save)
    this.stage.setTheme(id)
    if (this.sim) this.stage.sync(this.sim.actors)
    this.ui.setTheme(id)
    this.syncLook()
    if (this.mode === 'title') this.ui.setTitleCoins(this.save.coins)
    if (this.shopOpen) this.ui.showShop(this.shopModel())
    if ((this.mode === 'won' || this.mode === 'lost') && this.resultView) this.presentResult()
  }

  private loadBackdrop(id: number): void {
    this.level = levelById(id)
    this.sim = new Simulation(this.level)
    this.sim.settle()
    this.stage.clearDynamics()
    this.stage.setField(this.level)
    this.committed = true
    this.stage.sync(this.sim.actors)
  }

  private consumeBreaks(): void {
    if (!this.sim) return
    for (const event of this.sim.drainEvents()) {
      if (event.type === 'blast') {
        this.stage.blast(event.x, event.y, event.radius)
        this.stage.kick(0.16)
        this.audio.blast()
        if (typeof navigator.vibrate === 'function') navigator.vibrate(18)
        continue
      }
      const at = this.stage.project(event.x, event.y)
      const copy = themeCopy(this.save.theme)
      if (event.coins > 0) this.ui.floater(at.x, at.y, copy.floaterCoin(event.coins))
      const multiplier = chainMultiplier(event.chain)
      if (multiplier >= 2) this.ui.floater(at.x, at.y - 28, copy.floaterChain(multiplier))
      this.breaksThisShot += 1
      if (event.kind === 'stone') this.audio.stone()
      else this.audio.clay()
      this.stage.kick(event.kind === 'stone' ? 0.2 : 0.11)
      if (typeof navigator.vibrate === 'function') navigator.vibrate(event.kind === 'stone' ? 16 : 8)
    }
  }

  private canFire(): boolean {
    if (this.shopOpen || this.mode !== 'aim' || !this.sim || this.sim.lives <= 0 || this.input.power < 0.08) return false
    if (this.level.hint && !this.input.interacted) return true
    return this.input.interacted
  }

  private coachLine(): string | null {
    if (this.mode !== 'aim' || this.input.interacted) return null
    if (this.level.hint) {
      return this.fine
        ? 'Shot lined up. Press space or Fire, or drag to change it.'
        : 'Shot lined up. Drag to change it, or tap Fire.'
    }
    return this.fine
      ? `${this.level.blurb} Drag to aim. Space fires.`
      : `${this.level.blurb} Drag to aim, release to fire.`
  }

  private unbankedCoins(): number {
    if (!this.sim || this.committed || this.replay) return 0
    const already = this.save.smashBanked[String(this.level.id)] ?? 0
    return Math.max(0, this.sim.coins - already)
  }

  private previewPoints(): { x: number; y: number }[] {
    if (!this.sim) return []
    const key = `${this.level.id}:${this.input.angle}:${this.input.power}:${this.save.armed ?? ''}`
    if (key === this.previewKey) return this.previewCache
    const radius = this.save.armed === 'heavy' ? POWER.heavyRadius : TUNING.ballRadius
    const solids = this.previewSolids(radius)
    let points: { x: number; y: number }[]
    if (this.save.armed !== 'multi') {
      points = flightPath(this.level.cannon, this.input.angle, this.input.power, solids, radius)
    } else {
      points = []
      for (const offset of [-POWER.multiSpread, 0, POWER.multiSpread]) {
        const path = flightPath(this.level.cannon, clampAngle(this.input.angle + offset), this.input.power, solids, radius)
        for (let i = 0; i < path.length; i += 3) points.push(path[i])
      }
      points = points.slice(0, 36)
    }
    this.previewKey = key
    this.previewCache = points
    return points
  }

  /** Shelf boxes are stored with a normal ball's clearance. A heavy ball needs the extra. */
  private previewSolids(radius: number): { minX: number; maxX: number; minY: number; maxY: number }[] {
    const extra = radius - TUNING.ballRadius
    if (!this.sim || extra <= 0.001) return this.sim?.solids ?? []
    return this.sim.solids.map((box) => ({
      minX: box.minX - extra,
      maxX: box.maxX + extra,
      minY: box.minY - extra,
      maxY: box.maxY + extra,
    }))
  }

  private loadedLook(): { color: string; scale: number; style: ReturnType<typeof ammoStyle> } {
    const style = ammoStyle(this.save.armed)
    if (!this.save.armed) return { color: BALL_TINT, scale: 1, style }
    return {
      color: powerById(this.save.armed).color,
      scale: this.save.armed === 'heavy' ? POWER.heavyRadius / TUNING.ballRadius : 1,
      style,
    }
  }

  private syncLook(): void {
    const look = this.loadedLook()
    this.stage.setLoadedLook(look.color, look.scale, look.style)
    const label = loadedLabel(this.save.armed)
    this.ui.setShopLauncher(this.mode === 'aim' && !this.shopOpen, label.kicker, label.name, this.save.armed !== null)
  }

  private openShop(): void {
    if (this.mode === 'flight') return
    this.shopOpen = true
    this.input.setEnabled(false)
    this.ui.showShop(this.shopModel())
    this.syncLook()
  }

  private closeShop(): void {
    if (!this.shopOpen) return
    this.shopOpen = false
    this.ui.hideShop()
    if (this.mode === 'aim') this.input.setEnabled(true)
    this.syncLook()
    if (this.mode === 'title') this.ui.setTitleCoins(this.save.coins)
  }

  private buy(id: PowerId): void {
    const result = buyPower({ coins: this.save.coins, armed: this.save.armed }, id)
    if (!result.ok) {
      this.ui.showShop(this.shopModel())
      return
    }
    if (result.wallet.coins === this.save.coins && result.wallet.armed === this.save.armed) {
      this.ui.showShop(this.shopModel())
      return
    }
    this.save.coins = Math.max(0, result.wallet.coins)
    this.save.armed = result.wallet.armed
    writeSave(this.save)
    this.afterWalletChange()
  }

  private refund(): void {
    if (!this.save.armed) return
    const next = refundPower({ coins: this.save.coins, armed: this.save.armed })
    this.save.coins = next.coins
    this.save.armed = next.armed
    writeSave(this.save)
    this.afterWalletChange()
  }

  private afterWalletChange(): void {
    if (this.mode === 'aim' && this.sim) this.sim.arm(this.save.armed)
    this.syncLook()
    if (this.sim && this.mode !== 'title' && this.mode !== 'levels') {
      this.ui.setHud(this.save.coins, this.unbankedCoins(), this.sim.lives, TUNING.lives)
    }
    if (this.mode === 'title') this.ui.setTitleCoins(this.save.coins)
    if (this.shopOpen) this.ui.showShop(this.shopModel())
  }

  private shopModel(): {
    coins: number
    pending: number
    armed: boolean
    items: { id: PowerId; name: string; blurb: string; price: number; state: 'buy' | 'armed' | 'short'; short: number }[]
  } {
    const coins = this.save.coins
    const armed = this.save.armed
    return {
      coins,
      pending: this.unbankedCoins(),
      armed: armed !== null,
      items: POWERS.map((power) => {
        const quote = buyPower({ coins, armed }, power.id)
        const state = armed === power.id ? 'armed' : quote.ok ? 'buy' : 'short'
        return {
          id: power.id,
          name: power.name,
          blurb: power.blurb,
          price: power.price,
          state,
          short: quote.short,
        }
      }),
    }
  }

  private continueId(): number {
    for (const level of LEVELS) {
      if (!this.save.cleared.includes(level.id) && level.id <= this.save.unlocked) return level.id
    }
    return LEVELS[LEVELS.length - 1].id
  }

  private levelButtons(): LevelButtonModel[] {
    return LEVELS.map((level) => ({
      id: level.id,
      name: level.name,
      blurb: level.blurb,
      locked: level.id > this.save.unlocked,
      cleared: this.save.cleared.includes(level.id),
      best: this.save.best[String(level.id)] ?? null,
    }))
  }
}

function kilnMarks(livesLeft: number): number {
  if (livesLeft >= 3) return 3
  if (livesLeft >= 1) return 2
  return 1
}
