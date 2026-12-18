import * as THREE from 'three'
import type { PowerId } from './powers'
import type { AmmoStyle } from './theme'
import type { Kind } from './types'

/**
 * Pirate visuals only. Every mesh is fitted to the same span the physics body
 * already uses. Nothing in here changes mass, restitution, or collider size.
 */

export interface Span {
  hx: number
  hy: number
  hz: number
}

export interface MeshKit {
  geo(key: string, build: () => THREE.BufferGeometry): THREE.BufferGeometry
  std(
    key: string,
    color: string,
    roughness: number,
    metalness: number,
    opts?: { emissive?: string; emissiveIntensity?: number; map?: THREE.Texture },
  ): THREE.MeshStandardMaterial
}

interface Maps {
  wood: THREE.Texture
  barrel: THREE.Texture
}

export function coveTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const g = canvas.getContext('2d')
  if (!g) throw new Error('Could not draw the cove.')
  const sky = g.createLinearGradient(0, 0, 0, 512)
  sky.addColorStop(0, '#1a2748')
  sky.addColorStop(0.28, '#4a3a6e')
  sky.addColorStop(0.46, '#c45a3a')
  sky.addColorStop(0.58, '#f0b15a')
  sky.addColorStop(0.66, '#f6d59a')
  sky.addColorStop(0.74, '#2f6f8a')
  sky.addColorStop(1, '#102838')
  g.fillStyle = sky
  g.fillRect(0, 0, 512, 512)
  g.fillStyle = 'rgba(255, 214, 180, 0.22)'
  g.beginPath()
  g.ellipse(160, 150, 150, 16, 0, 0, Math.PI * 2)
  g.fill()
  g.beginPath()
  g.ellipse(380, 190, 120, 12, 0, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#2a211c'
  g.beginPath()
  g.moveTo(0, 400)
  g.lineTo(0, 352)
  g.lineTo(70, 344)
  g.lineTo(120, 312)
  g.lineTo(168, 334)
  g.lineTo(230, 358)
  g.lineTo(300, 328)
  g.lineTo(360, 348)
  g.lineTo(430, 336)
  g.lineTo(512, 350)
  g.lineTo(512, 400)
  g.fill()
  g.fillStyle = 'rgba(170, 220, 230, 0.28)'
  for (let i = 0; i < 7; i++) {
    g.fillRect(0, 408 + i * 14, 512, 3)
  }
  return canvasTexture(canvas)
}

export function deckTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 64
  const g = canvas.getContext('2d')
  if (!g) throw new Error('Could not draw the deck.')
  g.fillStyle = '#3a2416'
  g.fillRect(0, 0, 128, 64)
  for (let i = 0; i < 4; i++) {
    g.fillStyle = i % 2 === 0 ? '#6b4630' : '#543824'
    g.fillRect(0, i * 16, 128, 15)
    g.fillStyle = 'rgba(0,0,0,0.28)'
    g.fillRect(0, i * 16 + 14, 128, 2)
    g.strokeStyle = 'rgba(255, 220, 170, 0.08)'
    g.beginPath()
    g.moveTo(8, i * 16 + 6)
    g.lineTo(120, i * 16 + 8)
    g.stroke()
  }
  const texture = canvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(3, 2)
  return texture
}

export function timberTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 128
  const g = canvas.getContext('2d')
  if (!g) throw new Error('Could not draw the hull.')
  g.fillStyle = '#3a2416'
  g.fillRect(0, 0, 64, 128)
  for (let i = 0; i < 4; i++) {
    g.fillStyle = i % 2 === 0 ? '#5c3b24' : '#4a301c'
    g.fillRect(i * 16, 0, 15, 128)
    g.fillStyle = 'rgba(0,0,0,0.35)'
    g.fillRect(i * 16 + 14, 0, 2, 128)
  }
  const texture = canvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(1, 4)
  return texture
}

export function barrelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 64
  const g = canvas.getContext('2d')
  if (!g) throw new Error('Could not draw the barrel.')
  g.fillStyle = '#7a4e2e'
  g.fillRect(0, 0, 128, 64)
  for (let i = 0; i < 10; i++) {
    g.fillStyle = i % 2 === 0 ? '#8d5a32' : '#6b4424'
    g.fillRect(i * 13, 0, 12, 64)
    g.fillStyle = 'rgba(0,0,0,0.18)'
    g.fillRect(i * 13 + 11, 0, 2, 64)
  }
  const texture = canvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  return texture
}

export function woodTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 64
  const g = canvas.getContext('2d')
  if (!g) throw new Error('Could not draw the chest wood.')
  g.fillStyle = '#8a5a32'
  g.fillRect(0, 0, 128, 64)
  g.fillStyle = '#6e4528'
  for (let y = 8; y < 64; y += 14) g.fillRect(0, y, 128, 2)
  g.strokeStyle = 'rgba(255, 220, 170, 0.12)'
  g.beginPath()
  for (let x = 10; x < 128; x += 28) {
    g.moveTo(x, 0)
    g.lineTo(x + 6, 64)
  }
  g.stroke()
  const texture = canvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  return texture
}

export interface CannonParts {
  rig: THREE.Group
  pivot: THREE.Group
  loaded: THREE.Group
  flash: THREE.Mesh
}

export function pirateCannon(kit: MeshKit, flashMaterial: THREE.Material): CannonParts {
  const wood = kit.std('p-wood', '#8a5a32', 0.84, 0.05)
  const woodDark = kit.std('p-wood-dark', '#4a2e1c', 0.88, 0.06)
  const iron = kit.std('p-iron', '#8e98a6', 0.32, 0.86)
  const brass = kit.std('p-brass', '#f0c14b', 0.28, 0.88)
  const bore = kit.std('p-bore', '#100e0c', 0.78, 0.12)
  const rig = new THREE.Group()

  const cheekGeo = kit.geo('p-cheek', () => new THREE.BoxGeometry(0.86, 0.18, 0.07))
  const cheekL = new THREE.Mesh(cheekGeo, wood)
  cheekL.position.set(-0.04, -0.16, 0.18)
  const cheekR = cheekL.clone()
  cheekR.position.z = -0.18
  const bed = new THREE.Mesh(kit.geo('p-bed', () => new THREE.BoxGeometry(0.72, 0.08, 0.3)), woodDark)
  bed.position.set(-0.04, -0.24, 0)
  const trail = new THREE.Mesh(kit.geo('p-trail', () => new THREE.BoxGeometry(0.36, 0.07, 0.14)), wood)
  trail.position.set(-0.48, -0.22, 0)
  const wheelGeo = kit.geo('p-wheel', () => new THREE.CylinderGeometry(0.24, 0.24, 0.07, 18))
  const wheelL = new THREE.Mesh(wheelGeo, woodDark)
  wheelL.rotation.x = Math.PI / 2
  wheelL.position.set(-0.12, -0.2, 0.2)
  const wheelR = wheelL.clone()
  wheelR.position.z = -0.2
  const hubGeo = kit.geo('p-hub', () => new THREE.CylinderGeometry(0.06, 0.06, 0.09, 10))
  const hubL = new THREE.Mesh(hubGeo, brass)
  hubL.rotation.x = Math.PI / 2
  hubL.position.copy(wheelL.position)
  const hubR = hubL.clone()
  hubR.position.copy(wheelR.position)

  const pivot = new THREE.Group()
  const barrel = new THREE.Mesh(kit.geo('p-barrel-gun', () => new THREE.CylinderGeometry(0.115, 0.168, 0.92, 20)), iron)
  barrel.rotation.z = -Math.PI / 2
  barrel.position.x = 0.36
  const ring = (name: string, radius: number, tube: number, x: number) => {
    const mesh = new THREE.Mesh(kit.geo(name, () => new THREE.TorusGeometry(radius, tube, 8, 18)), brass)
    mesh.rotation.y = Math.PI / 2
    mesh.position.x = x
    return mesh
  }
  const cascabel = new THREE.Mesh(kit.geo('p-cascabel', () => new THREE.SphereGeometry(0.09, 14, 12)), brass)
  cascabel.position.x = -0.08
  const hole = new THREE.Mesh(kit.geo('p-bore', () => new THREE.CircleGeometry(0.072, 14)), bore)
  hole.rotation.y = Math.PI / 2
  hole.position.x = 0.825
  const loaded = new THREE.Group()
  loaded.position.set(0.74, 0, 0)
  const flash = new THREE.Mesh(kit.geo('p-flash', () => new THREE.SphereGeometry(0.2, 10, 8)), flashMaterial)
  flash.position.set(0.86, 0, 0)
  flash.visible = false
  pivot.add(
    barrel,
    ring('p-ring-a', 0.162, 0.022, 0.05),
    ring('p-ring-b', 0.145, 0.02, 0.4),
    ring('p-ring-c', 0.132, 0.034, 0.78),
    cascabel,
    hole,
    loaded,
    flash,
  )
  rig.add(cheekL, cheekR, bed, trail, wheelL, wheelR, hubL, hubR, pivot)
  shade(rig)
  return { rig, pivot, loaded, flash }
}

export function pirateAmmo(style: AmmoStyle, kit: MeshKit): THREE.Object3D {
  return pirateRound(style, 0.17, kit)
}

export function pirateFlightBall(shot: PowerId | null, radius: number, kit: MeshKit): THREE.Object3D {
  const style: AmmoStyle = shot === 'bouncy' || shot === 'multi' || shot === 'blast' || shot === 'heavy' ? shot : 'plain'
  return pirateRound(style === 'multi' ? 'plain' : style, radius, kit)
}

export function pirateTarget(kind: Kind, span: Span, kit: MeshKit, maps: Maps): THREE.Object3D | null {
  if (kind === 'jar') return chest(span, kit, maps.wood)
  if (kind === 'pot') return barrel(span, kit, maps.barrel)
  if (kind === 'vase') return skull(span, kit)
  if (kind === 'bottle') return rumBottle(span, kit)
  if (kind === 'stone') return fortStone(span, kit)
  if (kind === 'crate') return rumCrate(span, kit, maps.wood)
  return null
}

function pirateRound(style: AmmoStyle, radius: number, kit: MeshKit): THREE.Object3D {
  const group = new THREE.Group()
  const r = radius
  if (style === 'blast') {
    const body = new THREE.Mesh(
      kit.geo(`bomb-${r.toFixed(3)}`, () => new THREE.SphereGeometry(r, 18, 14)),
      kit.std('bomb', '#221510', 0.48, 0.4, { emissive: '#ff5a1a', emissiveIntensity: 0.35 }),
    )
    const fuse = new THREE.Mesh(
      kit.geo(`fuse-${r.toFixed(3)}`, () => new THREE.CylinderGeometry(r * 0.07, r * 0.07, r * 0.55, 6)),
      kit.std('fuse', '#c4a574', 0.8, 0.02),
    )
    fuse.position.y = r * 0.7
    const spark = new THREE.Mesh(
      kit.geo(`spark-${r.toFixed(3)}`, () => new THREE.SphereGeometry(r * 0.14, 8, 6)),
      kit.std('spark', '#ffd09a', 0.35, 0.1, { emissive: '#ff8a2a', emissiveIntensity: 1.6 }),
    )
    spark.position.y = r * 0.98
    group.add(body, fuse, spark)
    shade(group)
    return group
  }
  if (style === 'bouncy') {
    const body = new THREE.Mesh(
      kit.geo(`bouncy-${r.toFixed(3)}`, () => new THREE.SphereGeometry(r, 18, 14)),
      kit.std('bouncy-ball', '#f0c14b', 0.28, 0.62),
    )
    const ringGeo = kit.geo(`bouncy-ring-${r.toFixed(3)}`, () => new THREE.TorusGeometry(r * 0.86, r * 0.07, 6, 16))
    const ringA = new THREE.Mesh(ringGeo, kit.std('bouncy-ring', '#fff1c2', 0.3, 0.7))
    const ringB = ringA.clone()
    ringB.rotation.x = Math.PI / 2
    group.add(body, ringA, ringB)
    shade(group)
    return group
  }
  if (style === 'multi') {
    const iron = kit.std('grape', '#d5dde6', 0.28, 0.84)
    const geo = kit.geo(`grape-${r.toFixed(3)}`, () => new THREE.SphereGeometry(r * 0.62, 14, 12))
    const offsets: [number, number, number][] = [
      [r * 0.45, r * 0.48, 0],
      [r * 0.2, -r * 0.12, r * 0.46],
      [r * 0.2, -r * 0.12, -r * 0.46],
    ]
    for (const [x, y, z] of offsets) {
      const ball = new THREE.Mesh(geo, iron)
      ball.position.set(x, y, z)
      group.add(ball)
    }
    shade(group)
    return group
  }
  const iron = kit.std(style === 'heavy' ? 'heavy-iron' : 'iron-ball', style === 'heavy' ? '#3a424c' : '#d5dde6', 0.28, 0.84)
  const body = new THREE.Mesh(kit.geo(`iron-${r.toFixed(3)}`, () => new THREE.SphereGeometry(r, 18, 14)), iron)
  group.add(body)
  if (style === 'heavy') {
    const belt = new THREE.Mesh(
      kit.geo(`heavy-belt-${r.toFixed(3)}`, () => new THREE.TorusGeometry(r * 0.84, r * 0.1, 6, 16)),
      kit.std('heavy-brass', '#e0b15a', 0.32, 0.84),
    )
    group.add(belt)
  }
  shade(group)
  return group
}

function chest(span: Span, kit: MeshKit, wood: THREE.Texture): THREE.Object3D {
  const { hx, hy, hz } = span
  const group = new THREE.Group()
  const gold = kit.std('chest-gold', '#e8c15a', 0.34, 0.74)
  const timber = kit.std('chest-lid', '#6a3e24', 0.8, 0.05, { map: wood })
  const brass = kit.std('chest-brass', '#fff1c2', 0.26, 0.86)
  const dark = kit.std('chest-dark', '#2a160e', 0.7, 0.4)
  const body = new THREE.Mesh(kit.geo(dim('chest-body', span), () => new THREE.BoxGeometry(hx * 1.92, hy * 1.45, hz * 1.88)), gold)
  body.position.y = -hy * 0.18
  const lidRadius = Math.min(hx, hz) * 0.96
  const lid = new THREE.Mesh(kit.geo(dim('chest-lid', span), () => new THREE.SphereGeometry(lidRadius, 16, 12)), timber)
  lid.scale.set(hx / lidRadius, (hy * 0.56) / lidRadius, hz / lidRadius)
  lid.position.y = hy * 0.42
  const bandGeo = kit.geo(dim('chest-band', span), () => new THREE.BoxGeometry(hx * 1.98, hy * 0.1, hz * 1.94))
  const bandA = new THREE.Mesh(bandGeo, brass)
  bandA.position.y = hy * 0.08
  const bandB = bandA.clone()
  bandB.position.y = -hy * 0.55
  const lock = new THREE.Mesh(kit.geo(dim('chest-lock', span), () => new THREE.BoxGeometry(hx * 0.28, hy * 0.28, hz * 0.12)), brass)
  lock.position.set(0, -hy * 0.2, hz * 0.95)
  const latch = new THREE.Mesh(kit.geo(dim('chest-latch', span), () => new THREE.BoxGeometry(hx * 0.1, hy * 0.42, hz * 0.08)), dark)
  latch.position.set(0, hy * 0.02, hz * 0.98)
  group.add(body, lid, bandA, bandB, lock, latch)
  shade(group)
  return group
}

function barrel(span: Span, kit: MeshKit, map: THREE.Texture): THREE.Object3D {
  const { hx, hy } = span
  const group = new THREE.Group()
  const wood = kit.std('barrel-wood', '#ffffff', 0.82, 0.03, { map })
  const iron = kit.std('barrel-iron', '#2a2e33', 0.42, 0.8)
  const body = new THREE.Mesh(
    kit.geo(dim('barrel', span), () => new THREE.CylinderGeometry(hx * 0.92, hx * 0.92, hy * 1.9, 18)),
    wood,
  )
  const hoopGeo = kit.geo(dim('hoop', span), () => new THREE.TorusGeometry(hx * 0.96, Math.max(0.028, hy * 0.07), 6, 18))
  const hoop = (y: number) => {
    const mesh = new THREE.Mesh(hoopGeo, iron)
    mesh.rotation.x = Math.PI / 2
    mesh.position.y = y
    return mesh
  }
  group.add(body, hoop(hy * 0.55), hoop(0), hoop(-hy * 0.55))
  shade(group)
  return group
}

function skull(span: Span, kit: MeshKit): THREE.Object3D {
  const { hx, hy, hz } = span
  const group = new THREE.Group()
  const bone = kit.std('bone', '#efe6d6', 0.72, 0.04)
  const socket = kit.std('socket', '#1a120e', 0.9, 0.05)
  const cranium = new THREE.Mesh(kit.geo(dim('cranium', span), () => new THREE.SphereGeometry(hx * 0.92, 18, 14)), bone)
  cranium.scale.set(1, 1.05, hz / hx)
  cranium.position.y = hy * 0.42
  const jaw = new THREE.Mesh(kit.geo(dim('jaw', span), () => new THREE.BoxGeometry(hx * 1.2, hy * 0.22, hz * 1.1)), bone)
  jaw.position.y = hy * 0.08
  const eyeGeo = kit.geo(dim('eye', span), () => new THREE.SphereGeometry(hx * 0.28, 10, 8))
  const eyeL = new THREE.Mesh(eyeGeo, socket)
  eyeL.position.set(-hx * 0.34, hy * 0.5, hz * 0.62)
  const eyeR = eyeL.clone()
  eyeR.position.x = hx * 0.34
  const nose = new THREE.Mesh(kit.geo(dim('nose', span), () => new THREE.BoxGeometry(hx * 0.18, hy * 0.18, hz * 0.16)), socket)
  nose.position.set(0, hy * 0.3, hz * 0.82)
  const mouth = new THREE.Mesh(kit.geo(dim('mouth', span), () => new THREE.BoxGeometry(hx * 0.7, hy * 0.08, hz * 0.16)), socket)
  mouth.position.set(0, hy * 0.05, hz * 0.62)
  const boneGeo = kit.geo(dim('femur', span), () => new THREE.BoxGeometry(hx * 1.7, hy * 0.1, hz * 0.22))
  const boneA = new THREE.Mesh(boneGeo, bone)
  boneA.position.y = -hy * 0.58
  boneA.rotation.z = 0.7
  const boneB = boneA.clone()
  boneB.rotation.z = -0.7
  group.add(cranium, jaw, eyeL, eyeR, nose, mouth, boneA, boneB)
  shade(group)
  return group
}

function rumBottle(span: Span, kit: MeshKit): THREE.Object3D {
  const { hx, hy } = span
  const group = new THREE.Group()
  const glass = kit.std('rum-glass', '#1f6a45', 0.22, 0.16)
  const corkMat = kit.std('cork', '#d7c09a', 0.84, 0.02)
  const labelMat = kit.std('label', '#f0e2c4', 0.7, 0.02)
  const body = new THREE.Mesh(kit.geo(dim('rum', span), () => new THREE.LatheGeometry(bottleProfile(hx, hy), 16)), glass)
  const cork = new THREE.Mesh(
    kit.geo(dim('cork', span), () => new THREE.CylinderGeometry(hx * 0.22, hx * 0.24, hy * 0.22, 8)),
    corkMat,
  )
  cork.position.y = hy * 0.92
  const label = new THREE.Mesh(kit.geo(dim('label', span), () => new THREE.BoxGeometry(hx * 0.7, hy * 0.28, hx * 0.08)), labelMat)
  label.position.set(0, -hy * 0.05, hx * 0.72)
  group.add(body, cork, label)
  shade(group)
  return group
}

function fortStone(span: Span, kit: MeshKit): THREE.Object3D {
  const { hx, hy, hz } = span
  const group = new THREE.Group()
  const rock = kit.std('fort-stone', '#d9cbb0', 0.96, 0.02)
  const chipMat = kit.std('fort-chip', '#8d7d68', 0.98, 0.02)
  const body = new THREE.Mesh(kit.geo('fort-ico', () => new THREE.IcosahedronGeometry(1, 0)), rock)
  body.scale.set(hx, hy, hz)
  const chip = new THREE.Mesh(kit.geo('fort-chip', () => new THREE.IcosahedronGeometry(1, 0)), chipMat)
  chip.scale.set(hx * 0.45, hy * 0.38, hz * 0.4)
  chip.position.set(hx * 0.35, -hy * 0.28, hz * 0.2)
  group.add(body, chip)
  shade(group)
  return group
}

function rumCrate(span: Span, kit: MeshKit, wood: THREE.Texture): THREE.Object3D {
  const { hx, hy, hz } = span
  const group = new THREE.Group()
  const timber = kit.std('crate-wood', '#ffffff', 0.84, 0.03, { map: wood })
  const slat = kit.std('crate-slat', '#4e3422', 0.88, 0.04)
  const body = new THREE.Mesh(kit.geo(dim('crate', span), () => new THREE.BoxGeometry(hx * 1.92, hy * 1.92, hz * 1.92)), timber)
  const braceGeo = kit.geo(dim('brace', span), () => new THREE.BoxGeometry(hx * 1.5, hy * 0.1, hz * 0.08))
  const braceA = new THREE.Mesh(braceGeo, slat)
  braceA.position.z = hz * 0.98
  braceA.rotation.z = 0.75
  const braceB = braceA.clone()
  braceB.rotation.z = -0.75
  group.add(body, braceA, braceB)
  shade(group)
  return group
}

function bottleProfile(radius: number, halfH: number): THREE.Vector2[] {
  const r = radius
  const y = halfH
  const pairs: [number, number][] = [
    [0.001, -y],
    [r * 0.78, -y],
    [r, -y * 0.42],
    [r * 0.92, -y * 0.02],
    [r * 0.38, y * 0.38],
    [r * 0.34, y * 0.72],
    [r * 0.48, y * 0.86],
    [0.001, y * 0.86],
  ]
  return pairs.map(([px, py]) => new THREE.Vector2(px, py))
}

function dim(name: string, span: Span): string {
  return `${name}:${span.hx}:${span.hy}:${span.hz}`
}

function shade(object: THREE.Object3D): void {
  object.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true
      child.receiveShadow = true
    }
  })
}

function canvasTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}
