import * as THREE from 'three'
import { ResourcePool } from './gfx'
import {
  barrelTexture,
  coveTexture,
  deckTexture,
  pirateAmmo,
  pirateCannon,
  pirateFlightBall,
  pirateTarget,
  timberTexture,
  woodTexture,
  type MeshKit,
} from './pirate'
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
  type ChristmasMaps,
} from './christmas'
import { TUNING } from './tuning'
import { christmasShardColor, pirateShardColor, type AmmoStyle, type ThemeId } from './theme'
import type { LevelDef } from './types'
import type { Actor } from './sim'

const MAX_DOTS = 36

function profile(kind: string, radius: number, halfH: number): THREE.Vector2[] {
  const r = radius
  const y = halfH
  const pairs: [number, number][] =
    kind === 'vase'
      ? [
          [0.001, -y],
          [r * 0.62, -y],
          [r, -y * 0.42],
          [r * 0.78, y * 0.05],
          [r * 0.42, y * 0.48],
          [r * 0.34, y * 0.78],
          [r * 0.55, y],
          [0.001, y],
        ]
      : kind === 'bottle'
        ? [
            [0.001, -y],
            [r * 0.78, -y],
            [r, -y * 0.42],
            [r * 0.92, -y * 0.02],
            [r * 0.38, y * 0.38],
            [r * 0.34, y * 0.72],
            [r * 0.48, y],
            [0.001, y],
          ]
        : kind === 'pot'
          ? [
              [0.001, -y],
              [r * 0.86, -y],
              [r, -y * 0.2],
              [r * 0.9, y * 0.35],
              [r * 0.48, y * 0.72],
              [r * 0.66, y],
              [0.001, y],
            ]
          : [
              [0.001, -y],
              [r * 0.7, -y],
              [r, -y * 0.4],
              [r * 0.94, y * 0.08],
              [r * 0.58, y * 0.5],
              [r * 0.46, y * 0.76],
              [r * 0.64, y],
              [0.001, y],
            ]
  return pairs.map(([px, py]) => new THREE.Vector2(px, py))
}

export class Stage {
  readonly scene = new THREE.Scene()
  readonly camera: THREE.PerspectiveCamera
  private readonly renderer: THREE.WebGLRenderer
  private readonly pool = new ResourcePool()
  private readonly meshes = new Map<string, THREE.Object3D>()
  private readonly hemi: THREE.HemisphereLight
  private readonly sun: THREE.DirectionalLight
  private readonly rim: THREE.DirectionalLight
  private rig: THREE.Group | null = null
  private pivot: THREE.Group | null = null
  private loaded: THREE.Group | null = null
  private flash: THREE.Mesh | null = null
  private loadedMat: THREE.MeshStandardMaterial | null = null
  private dots: THREE.InstancedMesh | null = null
  private readonly dummy = new THREE.Object3D()
  private backboard: THREE.Mesh | null = null
  private brick: THREE.CanvasTexture | null = null
  private deckMap: THREE.Texture | null = null
  private fortMap: THREE.Texture | null = null
  private woodMap: THREE.Texture | null = null
  private barrelMap: THREE.Texture | null = null
  private snowMap: THREE.Texture | null = null
  private frostMap: THREE.Texture | null = null
  private caneMap: THREE.Texture | null = null
  private wrapMap: THREE.Texture | null = null
  private knitMap: THREE.Texture | null = null
  private scenery: THREE.Group | null = null
  private sunDisc: THREE.Object3D | null = null
  private trail: THREE.Line | null = null
  private trailGeo: THREE.BufferGeometry | null = null
  private trailDirty = false
  private readonly trailPts: THREE.Vector3[] = []
  private readonly blastSlots: { group: THREE.Group; ring: THREE.MeshBasicMaterial; disc: THREE.MeshBasicMaterial; life: number; radius: number }[] = []
  private loadedKey = ''
  private readonly base = new THREE.Vector3()
  private readonly look = new THREE.Vector3()
  private readonly projector = new THREE.Vector3()
  private field: LevelDef['field'] = { halfW: 3.15, height: 12.2 }
  private aspect = 1
  private shake = 0
  private flashT = 0
  private readonly reduce: boolean
  private sawBall = false
  private themeId: ThemeId

  constructor(
    private readonly canvas: HTMLCanvasElement,
    theme: ThemeId = 'original',
  ) {
    this.themeId = theme
    this.reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    })
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap

    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 80)

    this.hemi = new THREE.HemisphereLight(0xffe1c4, 0x243049, 0.9)
    this.sun = new THREE.DirectionalLight(0xfff2dc, 1.35)
    this.sun.position.set(4.2, 11, 9)
    this.sun.target.position.set(0, 4.5, 0)
    this.sun.castShadow = true
    const shadow = window.matchMedia('(pointer: coarse)').matches ? 512 : 1024
    this.sun.shadow.mapSize.set(shadow, shadow)
    this.sun.shadow.camera.near = 0.5
    this.sun.shadow.camera.far = 36
    this.sun.shadow.camera.left = -8
    this.sun.shadow.camera.right = 8
    this.sun.shadow.camera.top = 8
    this.sun.shadow.camera.bottom = -8
    this.sun.shadow.bias = -0.00025
    this.sun.shadow.normalBias = 0.035
    this.rim = new THREE.DirectionalLight(0x9eb4dd, 0.45)
    this.rim.position.set(-6, 5, 4)
    this.scene.add(this.hemi, this.sun, this.sun.target, this.rim)

    this.rebuildTheme()
    this.resize()
  }

  /** Drops the previous theme's geometries, materials, and textures, then builds the next look. */
  setTheme(id: ThemeId): void {
    if (id === this.themeId) return
    this.themeId = id
    this.rebuildTheme()
  }

  resize(): void {
    const width = this.canvas.clientWidth || window.innerWidth
    const height = this.canvas.clientHeight || window.innerHeight
    const coarse = window.matchMedia('(pointer: coarse)').matches
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 1.75))
    this.renderer.setSize(width, height, false)
    this.aspect = width / Math.max(1, height)
    this.frame()
  }

  setField(level: LevelDef): void {
    this.field = level.field
    this.layoutBackdrop()
    this.frame()
  }

  setCannon(x: number, y: number, angle: number): void {
    if (!this.rig || !this.pivot) return
    this.rig.position.set(x, y, 0)
    this.pivot.rotation.z = angle
  }

  setLoaded(visible: boolean): void {
    if (this.loaded) this.loaded.visible = visible
  }

  setLoadedLook(color: string, scale: number, style: AmmoStyle = 'plain'): void {
    if (!this.loaded) return
    const key = `${this.themeId}:${style}:${color}:${scale.toFixed(3)}`
    if (key === this.loadedKey) return
    this.loadedKey = key
    while (this.loaded.children.length > 0) this.loaded.remove(this.loaded.children[0])
    if (this.themeId === 'pirate') this.loaded.add(pirateAmmo(style, this.kit()))
    else if (this.themeId === 'christmas') this.loaded.add(christmasAmmo(style, this.kit()))
    else {
      this.loaded.add(this.originalAmmo())
      this.loadedMat?.color.set(color)
    }
    this.loaded.scale.setScalar(scale)
  }

  blast(x: number, y: number, radius: number): void {
    const slot = this.blastSlots.find((entry) => entry.life <= 0) ?? this.blastSlots[0]
    if (!slot) return
    slot.life = 1
    slot.radius = radius
    slot.group.visible = true
    slot.group.position.set(x, y, 0.46)
    const start = this.reduce ? radius / 0.5 : 0.35
    slot.group.scale.setScalar(start)
    slot.ring.opacity = 0.9
    slot.disc.opacity = 0.55
  }

  setTrajectory(points: { x: number; y: number }[]): void {
    if (!this.dots) return
    const count = Math.min(points.length, MAX_DOTS)
    this.dots.count = count
    for (let i = 0; i < count; i++) {
      const point = points[i]
      this.dummy.position.set(point.x, point.y, 0.42)
      this.dummy.scale.setScalar(i === count - 1 ? 1.35 : 0.8)
      this.dummy.rotation.set(0, 0, 0)
      this.dummy.updateMatrix()
      this.dots.setMatrixAt(i, this.dummy.matrix)
    }
    this.dots.instanceMatrix.needsUpdate = true
    this.dots.visible = count > 0
  }

  popMuzzle(): void {
    this.flashT = 1
  }

  kick(amount: number): void {
    if (this.reduce) return
    this.shake = Math.min(0.26, this.shake + amount)
  }

  project(x: number, y: number): { x: number; y: number } {
    this.projector.set(x, y, 0).project(this.camera)
    const rect = this.canvas.getBoundingClientRect()
    return {
      x: (this.projector.x * 0.5 + 0.5) * rect.width,
      y: (-this.projector.y * 0.5 + 0.5) * rect.height,
    }
  }

  clearDynamics(): void {
    for (const mesh of this.meshes.values()) this.disposeObject(mesh)
    this.meshes.clear()
    this.clearTrail()
    this.clearBlasts()
  }

  sync(actors: Actor[]): void {
    const seen = new Set<string>()
    let ball = false
    for (const actor of actors) {
      seen.add(actor.id)
      let mesh = this.meshes.get(actor.id)
      if (!mesh) {
        mesh = this.createMesh(actor)
        this.meshes.set(actor.id, mesh)
        this.scene.add(mesh)
      }
      mesh.position.set(actor.body.position.x, actor.body.position.y, actor.body.position.z)
      mesh.quaternion.set(
        actor.body.quaternion.x,
        actor.body.quaternion.y,
        actor.body.quaternion.z,
        actor.body.quaternion.w,
      )
      if (actor.kind === 'ball') {
        ball = true
        this.noteBall(actor.body.position.x, actor.body.position.y)
      }
    }
    const drop: string[] = []
    for (const id of this.meshes.keys()) if (!seen.has(id)) drop.push(id)
    for (const id of drop) {
      const mesh = this.meshes.get(id)
      if (!mesh) continue
      this.disposeObject(mesh)
      this.meshes.delete(id)
    }
    if (!ball && this.sawBall) this.clearTrail()
    this.sawBall = ball
  }

  render(): void {
    if (this.shake > 0.004 && !this.reduce) {
      this.camera.position.set(
        this.base.x + (Math.random() - 0.5) * this.shake,
        this.base.y + (Math.random() - 0.5) * this.shake,
        this.base.z,
      )
      this.shake *= 0.84
    } else {
      this.camera.position.copy(this.base)
      this.shake = 0
    }
    this.camera.lookAt(this.look)
    this.tickBlasts()
    if (this.flash && this.flashT > 0.04) {
      this.flash.visible = true
      const scale = 0.25 + this.flashT * 0.55
      this.flash.scale.setScalar(scale)
      const material = this.flash.material
      if (material instanceof THREE.MeshBasicMaterial) material.opacity = this.flashT * 0.8
      this.flashT *= 0.84
    } else {
      if (this.flash) this.flash.visible = false
      this.flashT = 0
    }
    this.renderer.render(this.scene, this.camera)
  }

  destroy(): void {
    this.clearDynamics()
    this.dropCannon()
    this.dropGuides()
    this.dropScenery()
    this.pool.disposeAll()
    this.renderer.dispose()
  }

  private rebuildTheme(): void {
    this.clearDynamics()
    this.dropCannon()
    this.dropGuides()
    this.dropScenery()
    this.pool.disposeAll()
    this.brick = null
    this.deckMap = null
    this.fortMap = null
    this.woodMap = null
    this.barrelMap = null
    this.snowMap = null
    this.frostMap = null
    this.caneMap = null
    this.wrapMap = null
    this.knitMap = null
    this.loadedKey = ''
    this.loadedMat = null
    this.trailDirty = false
    this.applyAtmosphere()
    this.buildScenery()
    this.buildCannon()
    this.buildGuides()
    this.layoutBackdrop()
    this.frame()
  }

  private applyAtmosphere(): void {
    if (this.themeId === 'christmas') {
      this.renderer.setClearColor(0x142033, 1)
      this.scene.background = new THREE.Color(0x142033)
      this.renderer.toneMappingExposure = 1.05
      this.hemi.color.set(0xc9d7ee)
      this.hemi.groundColor.set(0xf0f4f8)
      this.hemi.intensity = 1.02
      this.sun.color.set(0xffd2a6)
      this.sun.intensity = 1.22
      this.sun.position.set(3.2, 10.5, 8.2)
      this.rim.color.set(0x9eb6e0)
      this.rim.intensity = 0.55
      this.rim.position.set(-6.2, 5.4, 4.2)
      return
    }
    if (this.themeId === 'pirate') {
      this.renderer.setClearColor(0x1c3358, 1)
      this.scene.background = new THREE.Color(0x1c3358)
      this.renderer.toneMappingExposure = 1.12
      this.hemi.color.set(0xffc9a0)
      this.hemi.groundColor.set(0x1e3a4a)
      this.hemi.intensity = 0.95
      this.sun.color.set(0xffb06a)
      this.sun.intensity = 1.55
      this.sun.position.set(7.2, 9.2, 6.2)
      this.rim.color.set(0x8ec4d8)
      this.rim.intensity = 0.4
      this.rim.position.set(-6, 4, 5)
      return
    }
    this.renderer.setClearColor(0x1b2438, 1)
    this.scene.background = new THREE.Color(0x1b2438)
    this.renderer.toneMappingExposure = 1.08
    this.hemi.color.set(0xffe1c4)
    this.hemi.groundColor.set(0x243049)
    this.hemi.intensity = 0.9
    this.sun.color.set(0xfff2dc)
    this.sun.intensity = 1.35
    this.sun.position.set(4.2, 11, 9)
    this.rim.color.set(0x9eb4dd)
    this.rim.intensity = 0.45
    this.rim.position.set(-6, 5, 4)
  }

  private buildScenery(): void {
    if (this.themeId === 'christmas') {
      this.buildChristmasScenery()
      return
    }
    if (this.themeId === 'pirate') {
      const cove = this.pool.texture(coveTexture())
      this.deckMap = this.pool.texture(deckTexture())
      this.fortMap = this.pool.texture(timberTexture())
      this.woodMap = this.pool.texture(woodTexture())
      this.barrelMap = this.pool.texture(barrelTexture())
      this.backboard = new THREE.Mesh(
        this.sharedGeo('cove-plane', () => new THREE.PlaneGeometry(1, 1)),
        this.pool.mat('cove', () => new THREE.MeshBasicMaterial({ map: cove, depthWrite: true })),
      )
      this.backboard.receiveShadow = false
      this.scene.add(this.backboard)
      this.scenery = new THREE.Group()
      const sun = new THREE.Mesh(
        this.sharedGeo('sun', () => new THREE.CircleGeometry(0.7, 28)),
        this.pool.mat('sun', () => new THREE.MeshBasicMaterial({ color: 0xfff6d0, depthWrite: false })),
      )
      const glow = new THREE.Mesh(
        this.sharedGeo('sun-glow', () => new THREE.CircleGeometry(1.35, 28)),
        this.pool.mat(
          'sun-glow',
          () => new THREE.MeshBasicMaterial({ color: 0xffb15a, transparent: true, opacity: 0.38, depthWrite: false }),
        ),
      )
      glow.position.z = -0.02
      sun.add(glow)
      this.sunDisc = sun
      this.scenery.add(sun)
      this.scene.add(this.scenery)
      return
    }
    this.brick = brickTexture()
    this.pool.texture(this.brick)
    const map = this.brick
    this.backboard = new THREE.Mesh(
      this.sharedGeo('brick-plane', () => new THREE.PlaneGeometry(1, 1)),
      this.pool.mat('brick', () => new THREE.MeshStandardMaterial({ map, roughness: 1, metalness: 0 })),
    )
    this.backboard.receiveShadow = true
    this.scene.add(this.backboard)
  }

  private layoutBackdrop(): void {
    if (!this.backboard) return
    const { height } = this.field
    this.backboard.scale.set(36, height + 1.6, 1)
    this.backboard.position.set(0, height / 2 - 0.2, -1.05)
    if (this.brick) this.brick.repeat.set(12, height / 2.4)
    if (this.sunDisc) {
      const x = 1.7
      const y = this.themeId === 'christmas' ? height * 0.86 : height * 0.46
      this.sunDisc.position.set(x, y, -1)
    }
  }

  private buildChristmasScenery(): void {
    const eve = this.pool.texture(eveTexture())
    this.snowMap = this.pool.texture(snowTexture())
    this.frostMap = this.pool.texture(frostTexture())
    this.caneMap = this.pool.texture(caneTexture())
    this.wrapMap = this.pool.texture(wrapTexture())
    this.knitMap = this.pool.texture(knitTexture())
    this.woodMap = this.pool.texture(festiveWoodTexture())
    this.backboard = new THREE.Mesh(
      this.sharedGeo('eve-plane', () => new THREE.PlaneGeometry(1, 1)),
      this.pool.mat('eve', () => new THREE.MeshBasicMaterial({ map: eve, depthWrite: true })),
    )
    this.backboard.receiveShadow = false
    this.scene.add(this.backboard)
    const moon = this.pool.mat('c-moon', () => new THREE.MeshBasicMaterial({ color: 0xfff6e4, depthWrite: false }))
    const moonGlow = this.pool.mat(
      'c-moon-glow',
      () => new THREE.MeshBasicMaterial({ color: 0xffd7a0, transparent: true, opacity: 0.22, depthWrite: false }),
    )
    const wire = this.pool.mat('c-wire', () => new THREE.LineBasicMaterial({ color: 0x163528 }))
    const flakes = this.pool.mat(
      'c-flakes',
      () =>
        new THREE.PointsMaterial({
          color: 0xfffaf4,
          size: 0.065,
          transparent: true,
          opacity: 0.75,
          depthWrite: false,
          sizeAttenuation: true,
        }),
    )
    const built = christmasScenery(this.kit(), this.field.height, { moon, moonGlow, wire, flakes })
    this.scenery = built.group
    this.sunDisc = built.moon
    this.scene.add(this.scenery)
  }

  private buildCannon(): void {
    if (this.themeId === 'christmas') {
      const flashMat = this.pool.mat(
        'flash',
        () => new THREE.MeshBasicMaterial({ color: 0xffe1a8, transparent: true, opacity: 0.85 }),
      )
      const built = christmasCannon(this.kit(), flashMat)
      this.rig = built.rig
      this.pivot = built.pivot
      this.loaded = built.loaded
      this.flash = built.flash
      this.scene.add(this.rig)
      return
    }
    if (this.themeId === 'pirate') {
      const flashMat = this.pool.mat(
        'flash',
        () => new THREE.MeshBasicMaterial({ color: 0xffc56b, transparent: true, opacity: 0.85 }),
      )
      const built = pirateCannon(this.kit(), flashMat)
      this.rig = built.rig
      this.pivot = built.pivot
      this.loaded = built.loaded
      this.flash = built.flash
      this.scene.add(this.rig)
      return
    }
    const wood = this.standard('wood', '#6b422c', 0.86, 0.02)
    const woodDark = this.standard('wood-dark', '#3a2a22', 0.9, 0.04)
    const brass = this.standard('brass', '#e6b25a', 0.32, 0.78)
    const bore = this.standard('bore', '#1a140f', 0.72, 0.08)
    this.loadedMat = this.standard('loaded', '#f6f1e6', 0.4, 0.05)
    const rig = new THREE.Group()
    const carriage = new THREE.Mesh(this.sharedGeo('carriage', () => new THREE.BoxGeometry(0.64, 0.16, 0.4)), wood)
    carriage.position.set(-0.06, -0.2, 0)
    carriage.castShadow = true
    const wheelGeo = this.sharedGeo('wheel', () => new THREE.CylinderGeometry(0.22, 0.22, 0.08, 16))
    const wheelA = new THREE.Mesh(wheelGeo, woodDark)
    wheelA.rotation.x = Math.PI / 2
    wheelA.position.set(-0.16, -0.18, 0.16)
    wheelA.castShadow = true
    const wheelB = wheelA.clone()
    wheelB.position.z = -0.16
    const pivot = new THREE.Group()
    const barrel = new THREE.Mesh(this.sharedGeo('barrel', () => new THREE.CylinderGeometry(0.11, 0.155, 0.9, 18)), brass)
    barrel.rotation.z = -Math.PI / 2
    barrel.position.x = 0.36
    barrel.castShadow = true
    const band = new THREE.Mesh(this.sharedGeo('band', () => new THREE.TorusGeometry(0.148, 0.022, 8, 18)), brass)
    band.rotation.y = Math.PI / 2
    band.position.x = 0.52
    const lip = new THREE.Mesh(this.sharedGeo('lip-cannon', () => new THREE.TorusGeometry(0.128, 0.03, 8, 18)), brass)
    lip.rotation.y = Math.PI / 2
    lip.position.x = 0.8
    const hole = new THREE.Mesh(this.sharedGeo('bore-hole', () => new THREE.CircleGeometry(0.075, 14)), bore)
    hole.rotation.y = Math.PI / 2
    hole.position.x = 0.812
    const loaded = new THREE.Group()
    loaded.position.set(0.74, 0, 0)
    const flash = new THREE.Mesh(
      this.sharedGeo('flash-geo', () => new THREE.SphereGeometry(0.2, 10, 8)),
      this.pool.mat('flash', () => new THREE.MeshBasicMaterial({ color: 0xffe1a8, transparent: true, opacity: 0.8 })),
    )
    flash.position.set(TUNING.muzzle, 0, 0)
    flash.visible = false
    pivot.add(barrel, band, lip, hole, loaded, flash)
    rig.add(carriage, wheelA, wheelB, pivot)
    this.rig = rig
    this.pivot = pivot
    this.loaded = loaded
    this.flash = flash
    this.scene.add(rig)
  }

  private originalAmmo(): THREE.Object3D {
    const group = new THREE.Group()
    const ball = new THREE.Mesh(
      this.sharedGeo('loaded-sphere', () => new THREE.SphereGeometry(TUNING.ballRadius * 0.92, 18, 14)),
      this.loadedMat ?? this.standard('loaded', '#f6f1e6', 0.4, 0.05),
    )
    ball.castShadow = true
    const stripe = new THREE.Mesh(
      this.sharedGeo('loaded-stripe', () => new THREE.TorusGeometry(TUNING.ballRadius * 0.72, 0.022, 6, 16)),
      this.standard('stripe', '#e07a45', 0.48, 0.05),
    )
    stripe.rotation.y = Math.PI / 2
    group.add(ball, stripe)
    return group
  }

  private buildGuides(): void {
    const dotColor = this.themeId === 'pirate' ? 0xffe1a0 : this.themeId === 'christmas' ? 0xffd56a : 0xf6ead0
    const trailColor = this.themeId === 'pirate' ? 0xffd78a : this.themeId === 'christmas' ? 0xffe7a8 : 0xf6e7c4
    this.dots = new THREE.InstancedMesh(
      this.sharedGeo('dot', () => new THREE.SphereGeometry(0.055, 8, 6)),
      this.pool.mat('dots', () => new THREE.MeshBasicMaterial({ color: dotColor })),
      MAX_DOTS,
    )
    this.dots.count = 0
    this.dots.frustumCulled = false
    this.scene.add(this.dots)

    this.trailGeo = this.sharedGeo('trail', () => new THREE.BufferGeometry())
    this.trail = new THREE.Line(
      this.trailGeo,
      this.pool.mat('trail', () => new THREE.LineBasicMaterial({ color: trailColor, transparent: true, opacity: 0.75 })),
    )
    this.trail.frustumCulled = false
    this.trail.visible = false
    this.scene.add(this.trail)
    this.initBlasts()
  }

  private dropCannon(): void {
    if (this.rig) this.scene.remove(this.rig)
    this.rig = null
    this.pivot = null
    this.loaded = null
    this.flash = null
  }

  private dropGuides(): void {
    this.releaseTrail()
    if (this.dots) {
      this.scene.remove(this.dots)
      this.dots.dispose()
    }
    if (this.trail) this.scene.remove(this.trail)
    for (const slot of this.blastSlots) this.scene.remove(slot.group)
    this.dots = null
    this.trail = null
    this.trailGeo = null
    this.trailPts.length = 0
    this.blastSlots.length = 0
  }

  private dropScenery(): void {
    if (this.backboard) this.scene.remove(this.backboard)
    if (this.scenery) this.scene.remove(this.scenery)
    this.backboard = null
    this.scenery = null
    this.sunDisc = null
  }

  private frame(): void {
    const { halfW, height } = this.field
    const minX = -halfW - 0.42
    const maxX = halfW + 0.42
    const minY = -0.85
    const maxY = height + 0.4
    const worldW = maxX - minX
    const worldH = maxY - minY
    const cx = (minX + maxX) / 2
    const cy = (minY + maxY) / 2 + 0.05
    const fov = (30 * Math.PI) / 180
    const distH = worldH / 2 / Math.tan(fov / 2)
    const distW = worldW / 2 / (Math.tan(fov / 2) * this.aspect)
    this.camera.fov = 30
    this.camera.aspect = this.aspect
    this.camera.position.set(cx, cy, Math.max(distH, distW) * 1.02)
    this.camera.lookAt(cx, cy, 0)
    this.camera.updateProjectionMatrix()
    this.base.copy(this.camera.position)
    this.look.set(cx, cy, 0)
  }

  private noteBall(x: number, y: number): void {
    if (!this.trail) return
    const last = this.trailPts[this.trailPts.length - 1]
    if (last && Math.hypot(last.x - x, last.y - y) < 0.08) return
    this.trailPts.push(new THREE.Vector3(x, y, 0.3))
    if (this.trailPts.length > 8) this.trailPts.shift()
    if (this.trailPts.length > 1) {
      const next = new THREE.BufferGeometry().setFromPoints(this.trailPts)
      if (this.trailDirty) this.trail.geometry.dispose()
      this.trail.geometry = next
      this.trailDirty = true
      this.trail.visible = true
    }
  }

  private clearTrail(): void {
    this.trailPts.length = 0
    this.releaseTrail()
    if (this.trail) this.trail.visible = false
  }

  /** The live trail is a one-off geometry. Put the pooled placeholder back before the pool is disposed. */
  private releaseTrail(): void {
    if (!this.trail || !this.trailGeo || !this.trailDirty) return
    this.trail.geometry.dispose()
    this.trail.geometry = this.trailGeo
    this.trailDirty = false
  }

  private initBlasts(): void {
    const ringGeo = this.sharedGeo('blast-ring', () => new THREE.RingGeometry(0.38, 0.55, 28))
    const discGeo = this.sharedGeo('blast-disc', () => new THREE.CircleGeometry(0.34, 20))
    const ringColor = this.themeId === 'pirate' ? 0xff9a3c : this.themeId === 'christmas' ? 0xd0232c : 0xffc56b
    const discColor = this.themeId === 'pirate' ? 0xffe0b0 : this.themeId === 'christmas' ? 0xffe7a8 : 0xfff1d2
    for (let i = 0; i < 2; i++) {
      const ringMat = this.pool.mat(
        `blast-ring-${i}`,
        () =>
          new THREE.MeshBasicMaterial({
            color: ringColor,
            transparent: true,
            opacity: 0.9,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
      )
      const discMat = this.pool.mat(
        `blast-disc-${i}`,
        () =>
          new THREE.MeshBasicMaterial({
            color: discColor,
            transparent: true,
            opacity: 0.5,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
      )
      const ring = new THREE.Mesh(ringGeo, ringMat)
      const disc = new THREE.Mesh(discGeo, discMat)
      const group = new THREE.Group()
      group.add(disc, ring)
      group.visible = false
      group.frustumCulled = false
      this.scene.add(group)
      this.blastSlots.push({ group, ring: ringMat, disc: discMat, life: 0, radius: 1 })
    }
  }

  private tickBlasts(): void {
    for (const slot of this.blastSlots) {
      if (slot.life <= 0) continue
      slot.life *= 0.9
      if (slot.life < 0.08) {
        slot.life = 0
        slot.group.visible = false
        continue
      }
      slot.ring.opacity = slot.life * 0.85
      slot.disc.opacity = slot.life * 0.45
      const span = this.reduce ? slot.radius / 0.5 : (slot.radius / 0.5) * (1.05 - slot.life * 0.7)
      slot.group.scale.setScalar(Math.max(0.2, span))
    }
  }

  private clearBlasts(): void {
    for (const slot of this.blastSlots) {
      slot.life = 0
      slot.group.visible = false
    }
  }

  private createMesh(actor: Actor): THREE.Object3D {
    if (this.themeId === 'pirate') return this.createPirateMesh(actor)
    if (this.themeId === 'christmas') return this.createChristmasMesh(actor)
    return this.createOriginalMesh(actor)
  }

  private createChristmasMesh(actor: Actor): THREE.Object3D {
    const maps = this.christmasMaps()
    if (!maps) return this.createOriginalMesh(actor)
    const themed = christmasTarget(actor.kind, actor.span, this.kit(), maps, actor.id)
    if (themed) return themed
    if (actor.kind === 'ball') return christmasFlightBall(actor.shot, actor.span.hx, this.kit())
    if (actor.kind === 'shard') {
      const color = christmasShardColor(actor.debrisOf, actor.id)
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(actor.span.hx * 2, actor.span.hy * 2, actor.span.hz * 2),
        this.standard(`c-shard-${color}`, color, 0.55, 0.12),
      )
      mesh.userData.disposeGeo = true
      mesh.castShadow = true
      return mesh
    }
    if (actor.kind === 'pedestal') return christmasPedestal(actor.span, this.kit())
    if (actor.kind === 'shelf') return christmasShelf(actor.span, this.kit(), maps.wood)
    const { hx, hy, hz } = actor.span
    const geo = new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2)
    const material =
      actor.kind === 'ground' ? this.snowGround() : actor.kind === 'wall' ? this.frostWall() : this.standard('c-timber', '#6b422c', 0.84, 0.04)
    const mesh = new THREE.Mesh(geo, material)
    mesh.userData.disposeGeo = true
    mesh.castShadow = actor.kind !== 'ground'
    mesh.receiveShadow = true
    if (actor.kind === 'ground') mesh.scale.set(5, 1, 1.6)
    return mesh
  }

  private christmasMaps(): ChristmasMaps | null {
    if (!this.caneMap || !this.wrapMap || !this.knitMap || !this.woodMap) return null
    return { cane: this.caneMap, wrap: this.wrapMap, knit: this.knitMap, wood: this.woodMap }
  }

  private snowGround(): THREE.MeshStandardMaterial {
    const map = this.snowMap ?? undefined
    return this.pool.mat('c-snow-ground', () => new THREE.MeshStandardMaterial({ map, color: '#f7fbff', roughness: 0.94, metalness: 0.02 }))
  }

  private frostWall(): THREE.MeshStandardMaterial {
    const map = this.frostMap ?? undefined
    return this.pool.mat('c-frost-wall', () => new THREE.MeshStandardMaterial({ map, color: '#ffffff', roughness: 0.9, metalness: 0.04 }))
  }

  private createPirateMesh(actor: Actor): THREE.Object3D {
    const { hx, hy, hz } = actor.span
    if (!this.woodMap || !this.barrelMap) return this.createOriginalMesh(actor)
    const themed = pirateTarget(actor.kind, actor.span, this.kit(), { wood: this.woodMap, barrel: this.barrelMap })
    if (themed) return themed
    if (actor.kind === 'ball') return pirateFlightBall(actor.shot, hx, this.kit())
    if (actor.kind === 'shard') {
      const color = pirateShardColor(actor.debrisOf, actor.id)
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2),
        this.standard(`shard-${color}`, color, 0.64, 0.12),
      )
      mesh.userData.disposeGeo = true
      mesh.castShadow = true
      return mesh
    }
    if (actor.kind === 'pedestal') return this.bollard(actor)
    const geo = new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2)
    const material =
      actor.kind === 'ground'
        ? this.deck()
        : actor.kind === 'wall'
          ? this.hull()
          : this.standard('ship-timber', '#6b4630', 0.86, 0.05)
    const mesh = new THREE.Mesh(geo, material)
    mesh.userData.disposeGeo = true
    mesh.castShadow = actor.kind !== 'ground'
    mesh.receiveShadow = true
    if (actor.kind === 'ground') mesh.scale.set(5, 1, 1.6)
    return mesh
  }

  private bollard(actor: Actor): THREE.Object3D {
    const { hx, hy } = actor.span
    const group = new THREE.Group()
    const stand = new THREE.Mesh(
      new THREE.CylinderGeometry(hx * 0.72, hx, hy * 2, 10),
      this.standard('bollard', '#5a3a24', 0.88, 0.04),
    )
    stand.userData.disposeGeo = true
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(hx * 0.8, 0.018, 6, 14),
      this.standard('bollard-ring', '#e0b15a', 0.32, 0.8),
    )
    ring.rotation.x = Math.PI / 2
    ring.position.y = hy * 0.78
    ring.userData.disposeGeo = true
    group.add(stand, ring)
    this.cast(group)
    return group
  }

  private deck(): THREE.MeshStandardMaterial {
    const map = this.deckMap ?? undefined
    return this.pool.mat('deck', () => new THREE.MeshStandardMaterial({ map, roughness: 0.9, metalness: 0.03 }))
  }

  private hull(): THREE.MeshStandardMaterial {
    const map = this.fortMap ?? undefined
    return this.pool.mat('hull', () => new THREE.MeshStandardMaterial({ map, roughness: 0.9, metalness: 0.04 }))
  }

  private createOriginalMesh(actor: Actor): THREE.Object3D {
    const { hx, hy, hz } = actor.span
    if (actor.kind === 'jar' || actor.kind === 'pot' || actor.kind === 'vase' || actor.kind === 'bottle') {
      const group = new THREE.Group()
      const geo = this.sharedGeo(actor.kind, () => new THREE.LatheGeometry(profile(actor.kind, hx, hy), 18))
      const body = new THREE.Mesh(geo, this.standard(`glaze-${actor.color}`, actor.color, 0.58, 0.03))
      const lipR = hx * (actor.kind === 'bottle' ? 0.5 : actor.kind === 'vase' ? 0.52 : 0.62)
      const lip = new THREE.Mesh(
        this.sharedGeo(`lip-${actor.kind}`, () => new THREE.TorusGeometry(lipR, 0.018, 6, 16)),
        this.standard(`lip-${actor.color}`, darken(actor.color), 0.4, 0.08),
      )
      lip.rotation.x = Math.PI / 2
      lip.position.y = hy * 0.92
      group.add(body, lip)
      this.cast(group)
      return group
    }
    if (actor.kind === 'stone') {
      const mesh = new THREE.Mesh(
        this.sharedGeo('stone', () => new THREE.IcosahedronGeometry(1, 0)),
        this.standard('stone', actor.color, 0.96, 0.02),
      )
      mesh.scale.set(hx, hy, hz)
      mesh.castShadow = true
      mesh.receiveShadow = true
      return mesh
    }
    if (actor.kind === 'ball') {
      const r = actor.span.hx
      const group = new THREE.Group()
      const ball = new THREE.Mesh(
        this.sharedGeo(`ball-${r.toFixed(3)}`, () => new THREE.SphereGeometry(r, 16, 12)),
        this.standard(`ball-${actor.color}`, actor.color, 0.4, 0.05),
      )
      const stripe = new THREE.Mesh(
        this.sharedGeo(`stripe-${r.toFixed(3)}`, () => new THREE.TorusGeometry(r * 0.78, Math.min(0.028, r * 0.14), 6, 16)),
        this.standard('stripe', '#e07a45', 0.48, 0.05),
      )
      stripe.rotation.y = Math.PI / 2
      group.add(ball, stripe)
      this.cast(group)
      return group
    }
    if (actor.kind === 'shard') {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2),
        this.standard(`glaze-${actor.color}`, actor.color, 0.7, 0.02),
      )
      mesh.userData.disposeGeo = true
      mesh.castShadow = true
      return mesh
    }
    if (actor.kind === 'pedestal') {
      const stand = new THREE.Mesh(
        new THREE.CylinderGeometry(hx, hx * 1.08, hy * 2, 10),
        this.standard('stand', actor.color, 0.84, 0.03),
      )
      stand.userData.disposeGeo = true
      stand.castShadow = true
      stand.receiveShadow = true
      return stand
    }
    const geo = new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2)
    const material =
      actor.kind === 'ground'
        ? this.planks()
        : actor.kind === 'wall'
          ? this.standard('wall', '#2a241e', 0.92, 0.02)
          : this.standard(actor.kind === 'crate' ? 'crate' : 'stand', actor.color, 0.84, 0.03)
    const mesh = new THREE.Mesh(geo, material)
    mesh.userData.disposeGeo = true
    mesh.castShadow = actor.kind !== 'ground'
    mesh.receiveShadow = true
    if (actor.kind === 'ground') mesh.scale.set(5, 1, 1.6)
    return mesh
  }

  private kit(): MeshKit {
    return {
      geo: (key, build) => this.sharedGeo(key, build),
      std: (key, color, roughness, metalness, opts) => this.standard(key, color, roughness, metalness, opts),
    }
  }

  private sharedGeo(key: string, build: () => THREE.BufferGeometry): THREE.BufferGeometry {
    return this.pool.geo(key, build)
  }

  private standard(
    key: string,
    color: string,
    roughness: number,
    metalness: number,
    opts?: { emissive?: string; emissiveIntensity?: number; map?: THREE.Texture },
  ): THREE.MeshStandardMaterial {
    const id = `${key}:${color}:${roughness}:${metalness}:${opts?.emissive ?? ''}:${opts?.emissiveIntensity ?? 0}:${opts?.map?.uuid ?? ''}`
    return this.pool.mat(id, () => {
      const material = new THREE.MeshStandardMaterial({ color, roughness, metalness })
      if (opts?.map) material.map = opts.map
      if (opts?.emissive) {
        material.emissive.set(opts.emissive)
        material.emissiveIntensity = opts.emissiveIntensity ?? 1
      }
      return material
    })
  }

  private planks(): THREE.MeshStandardMaterial {
    return this.pool.mat('planks', () => {
      const map = this.pool.texture(plankTexture())
      return new THREE.MeshStandardMaterial({ map, roughness: 0.9, metalness: 0.02 })
    })
  }

  private cast(object: THREE.Object3D): void {
    object.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true
        child.receiveShadow = true
      }
    })
  }

  private disposeObject(object: THREE.Object3D): void {
    this.scene.remove(object)
    object.traverse((child) => {
      if (child instanceof THREE.Mesh && child.userData.disposeGeo) child.geometry.dispose()
    })
  }
}

function darken(hex: string): string {
  const color = new THREE.Color(hex)
  color.multiplyScalar(0.72)
  return `#${color.getHexString()}`
}

function brickTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const g = canvas.getContext('2d')
  if (!g) throw new Error('Could not draw the kiln wall.')
  g.fillStyle = '#1c2740'
  g.fillRect(0, 0, 256, 256)
  for (let row = 0; row < 8; row++) {
    const offset = row % 2 === 0 ? 0 : 32
    for (let col = -1; col < 5; col++) {
      g.fillStyle = (col + row) % 2 === 0 ? '#2a3854' : '#33456a'
      g.fillRect(col * 64 + offset + 2, row * 32 + 2, 60, 28)
    }
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  return texture
}

function plankTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 64
  const g = canvas.getContext('2d')
  if (!g) throw new Error('Could not draw the stage floor.')
  g.fillStyle = '#5c3b28'
  g.fillRect(0, 0, 128, 64)
  for (let i = 0; i < 4; i++) {
    g.fillStyle = i % 2 === 0 ? '#7a5238' : '#68462f'
    g.fillRect(0, i * 16, 128, 15)
    g.fillStyle = 'rgba(0,0,0,0.18)'
    g.fillRect(0, i * 16 + 14, 128, 2)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(3, 2)
  return texture
}
