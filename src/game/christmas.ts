import * as THREE from 'three'
import type { PowerId } from './powers'
import type { MeshKit, Span } from './pirate'
import type { AmmoStyle } from './theme'
import type { Kind } from './types'

/**
 * Christmas visuals only. Every mesh is fitted to the same span the physics
 * body already uses. Nothing in here changes mass, restitution, or collider size.
 * Breakables are presents, candy canes, ornaments, and stockings.
 * Stones and crates stay structural: frosted rock and a wrapped wooden crate.
 */

export interface ChristmasMaps {
  cane: THREE.Texture
  wrap: THREE.Texture
  knit: THREE.Texture
  wood: THREE.Texture
}

export interface SceneryMats {
  moon: THREE.Material
  moonGlow: THREE.Material
  wire: THREE.Material
  flakes: THREE.Material
}

const WRAPS: readonly { paper: string; band: string }[] = [
  { paper: '#c4232c', band: '#f0c14b' },
  { paper: '#1f6b3a', band: '#f0c14b' },
  { paper: '#f0c14b', band: '#c4232c' },
  { paper: '#f4efe4', band: '#c4232c' },
  { paper: '#8f1d2c', band: '#f7f3ea' },
]

const BAUBLES: readonly { glass: string; stripe: string }[] = [
  { glass: '#d0232c', stripe: '#f0c14b' },
  { glass: '#f0c14b', stripe: '#c4232c' },
  { glass: '#1f7a45', stripe: '#f7f3ea' },
  { glass: '#3a7bd5', stripe: '#f0c14b' },
  { glass: '#f4f7fb', stripe: '#c4232c' },
]

export function eveTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const g = canvas.getContext('2d')
  if (!g) throw new Error('Could not draw the evening.')
  const sky = g.createLinearGradient(0, 0, 0, 512)
  sky.addColorStop(0, '#070d1c')
  sky.addColorStop(0.32, '#152848')
  sky.addColorStop(0.58, '#3a5278')
  sky.addColorStop(0.74, '#c4846a')
  sky.addColorStop(0.86, '#ead8c4')
  sky.addColorStop(1, '#d5e2ee')
  g.fillStyle = sky
  g.fillRect(0, 0, 512, 512)
  const glow = g.createRadialGradient(256, 390, 16, 256, 390, 210)
  glow.addColorStop(0, 'rgba(255, 196, 130, 0.55)')
  glow.addColorStop(1, 'rgba(255, 196, 130, 0)')
  g.fillStyle = glow
  g.fillRect(0, 0, 512, 512)
  return canvasTexture(canvas)
}

export function snowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const g = canvas.getContext('2d')
  if (!g) throw new Error('Could not draw the snow.')
  g.fillStyle = '#f4f8fb'
  g.fillRect(0, 0, 128, 128)
  g.fillStyle = 'rgba(196, 214, 230, 0.45)'
  for (let i = 0; i < 18; i++) {
    const x = (i * 37) % 128
    const y = (i * 53) % 128
    g.beginPath()
    g.ellipse(x, y, 10 + (i % 4) * 3, 6, 0, 0, Math.PI * 2)
    g.fill()
  }
  g.fillStyle = 'rgba(255, 255, 255, 0.85)'
  for (let i = 0; i < 24; i++) {
    g.fillRect((i * 19) % 128, (i * 29) % 128, 2, 2)
  }
  const texture = canvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(6, 3)
  return texture
}

export function frostTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const g = canvas.getContext('2d')
  if (!g) throw new Error('Could not draw the frost.')
  g.fillStyle = '#c5d3e2'
  g.fillRect(0, 0, 128, 128)
  for (let row = 0; row < 4; row++) {
    const offset = row % 2 === 0 ? 0 : 16
    for (let col = -1; col < 5; col++) {
      g.fillStyle = (col + row) % 2 === 0 ? '#e7eef6' : '#d0dce8'
      g.fillRect(col * 32 + offset + 1, row * 32 + 1, 30, 26)
      g.fillStyle = 'rgba(255, 255, 255, 0.8)'
      g.fillRect(col * 32 + offset + 1, row * 32 + 1, 30, 5)
    }
  }
  const texture = canvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(2, 8)
  return texture
}

export function caneTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const g = canvas.getContext('2d')
  if (!g) throw new Error('Could not draw the cane.')
  g.fillStyle = '#fffdfb'
  g.fillRect(0, 0, 64, 64)
  g.fillStyle = '#d21f2a'
  g.fillRect(0, 0, 64, 16)
  g.fillRect(0, 32, 64, 16)
  const texture = canvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(1, 3)
  return texture
}

export function wrapTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const g = canvas.getContext('2d')
  if (!g) throw new Error('Could not draw the wrap.')
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, 128, 128)
  g.strokeStyle = 'rgba(80, 50, 20, 0.08)'
  g.lineWidth = 2
  for (let i = -4; i < 8; i++) {
    g.beginPath()
    g.moveTo(i * 24, 0)
    g.lineTo(i * 24 + 64, 128)
    g.stroke()
  }
  g.fillStyle = 'rgba(240, 193, 75, 0.35)'
  for (let i = 0; i < 8; i++) {
    g.beginPath()
    g.arc(16 + (i % 4) * 32, 16 + Math.floor(i / 4) * 64, 3, 0, Math.PI * 2)
    g.fill()
  }
  const texture = canvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  return texture
}

export function knitTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const g = canvas.getContext('2d')
  if (!g) throw new Error('Could not draw the knit.')
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, 64, 64)
  g.strokeStyle = 'rgba(70, 60, 54, 0.28)'
  g.lineWidth = 2
  for (let y = 4; y < 64; y += 8) {
    g.beginPath()
    g.moveTo(0, y)
    g.lineTo(64, y)
    g.stroke()
  }
  for (let x = 4; x < 64; x += 8) {
    g.beginPath()
    g.moveTo(x, 0)
    g.lineTo(x, 64)
    g.stroke()
  }
  const texture = canvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  return texture
}

export function festiveWoodTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 64
  const g = canvas.getContext('2d')
  if (!g) throw new Error('Could not draw the shelf.')
  g.fillStyle = '#8a5a32'
  g.fillRect(0, 0, 128, 64)
  g.fillStyle = '#6e4528'
  for (let y = 8; y < 64; y += 14) g.fillRect(0, y, 128, 2)
  g.strokeStyle = 'rgba(255, 220, 170, 0.16)'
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

export function christmasCannon(kit: MeshKit, flashMaterial: THREE.Material): CannonParts {
  const wood = kit.std('c-wood', '#7a4a2c', 0.8, 0.05)
  const frost = kit.std('c-frost-metal', '#d5dee8', 0.42, 0.22, { emissive: '#d0e0ee', emissiveIntensity: 0.08 })
  const brass = kit.std('c-brass', '#f0c14b', 0.3, 0.62, { emissive: '#8a5a12', emissiveIntensity: 0.05 })
  const barrelMat = kit.std('c-barrel', '#e6c56a', 0.32, 0.55, { emissive: '#8a5a12', emissiveIntensity: 0.05 })
  const snow = kit.std('c-snow-cap', '#f7fbff', 0.9, 0.02)
  const bore = kit.std('c-bore', '#1a2430', 0.8, 0.08)
  const leaf = kit.std('c-holly', '#1f7a3a', 0.7, 0.04)
  const berry = kit.std('c-holly-berry', '#d0232c', 0.4, 0.1, { emissive: '#ff3a3a', emissiveIntensity: 0.28 })
  const rig = new THREE.Group()

  const runnerGeo = kit.geo('c-runner', () => new THREE.BoxGeometry(0.98, 0.045, 0.055))
  const runnerL = new THREE.Mesh(runnerGeo, frost)
  runnerL.position.set(-0.02, -0.3, 0.2)
  const runnerR = runnerL.clone()
  runnerR.position.z = -0.2
  const driftGeo = kit.geo('c-runner-snow', () => new THREE.BoxGeometry(0.62, 0.018, 0.06))
  const driftL = new THREE.Mesh(driftGeo, snow)
  driftL.position.set(-0.06, -0.272, 0.2)
  const driftR = driftL.clone()
  driftR.position.z = -0.2
  const curlGeo = kit.geo('c-curl', () => new THREE.TorusGeometry(0.1, 0.024, 6, 10, Math.PI * 0.65))
  const curlL = new THREE.Mesh(curlGeo, frost)
  curlL.position.set(0.48, -0.22, 0.2)
  curlL.rotation.z = 0.15
  const curlR = curlL.clone()
  curlR.position.z = -0.2

  const bed = new THREE.Mesh(kit.geo('c-bed', () => new THREE.BoxGeometry(0.74, 0.08, 0.34)), wood)
  bed.position.set(-0.04, -0.2, 0)
  const trim = new THREE.Mesh(kit.geo('c-bed-trim', () => new THREE.BoxGeometry(0.76, 0.02, 0.36)), brass)
  trim.position.set(-0.04, -0.155, 0)
  const cheekGeo = kit.geo('c-cheek', () => new THREE.BoxGeometry(0.48, 0.1, 0.045))
  const cheekL = new THREE.Mesh(cheekGeo, wood)
  cheekL.position.set(0.04, -0.1, 0.12)
  const cheekR = cheekL.clone()
  cheekR.position.z = -0.12
  const garland = new THREE.Mesh(
    kit.geo('c-gun-garland', () => new THREE.CylinderGeometry(0.018, 0.018, 0.62, 6)),
    kit.std('c-gun-garland', '#1f6b3a', 0.75, 0.04),
  )
  garland.rotation.z = Math.PI / 2
  garland.position.set(-0.02, -0.08, 0.16)

  const pivot = new THREE.Group()
  const barrel = new THREE.Mesh(kit.geo('c-barrel-gun', () => new THREE.CylinderGeometry(0.115, 0.162, 0.92, 20)), barrelMat)
  barrel.rotation.z = -Math.PI / 2
  barrel.position.x = 0.36
  const ring = (name: string, radius: number, tube: number, x: number) => {
    const mesh = new THREE.Mesh(kit.geo(name, () => new THREE.TorusGeometry(radius, tube, 8, 18)), brass)
    mesh.rotation.y = Math.PI / 2
    mesh.position.x = x
    return mesh
  }
  const cap = new THREE.Mesh(kit.geo('c-cascabel', () => new THREE.SphereGeometry(0.08, 12, 10)), brass)
  cap.position.x = -0.06
  const hole = new THREE.Mesh(kit.geo('c-bore-hole', () => new THREE.CircleGeometry(0.072, 14)), bore)
  hole.rotation.y = Math.PI / 2
  hole.position.x = 0.825
  const dust = new THREE.Mesh(kit.geo('c-barrel-snow', () => new THREE.SphereGeometry(0.16, 10, 8)), snow)
  dust.scale.set(1.5, 0.38, 0.7)
  dust.position.set(0.34, 0.1, 0)
  const loaded = new THREE.Group()
  loaded.position.set(0.74, 0, 0)
  const flash = new THREE.Mesh(kit.geo('c-flash', () => new THREE.SphereGeometry(0.2, 10, 8)), flashMaterial)
  flash.position.set(0.86, 0, 0)
  flash.visible = false
  pivot.add(
    barrel,
    ring('c-ring-a', 0.158, 0.02, 0.08),
    ring('c-ring-b', 0.14, 0.018, 0.42),
    ring('c-ring-c', 0.128, 0.032, 0.78),
    cap,
    hole,
    dust,
    holly(kit, leaf, berry, -0.02, 0.1, 0.14),
    loaded,
    flash,
  )
  rig.add(runnerL, runnerR, driftL, driftR, curlL, curlR, bed, trim, cheekL, cheekR, garland, pivot)
  shade(rig)
  return { rig, pivot, loaded, flash }
}

export function christmasAmmo(style: AmmoStyle, kit: MeshKit): THREE.Object3D {
  return christmasRound(style, 0.17, kit)
}

export function christmasFlightBall(shot: PowerId | null, radius: number, kit: MeshKit): THREE.Object3D {
  const style: AmmoStyle = shot === 'bouncy' || shot === 'multi' || shot === 'blast' || shot === 'heavy' ? shot : 'plain'
  return christmasRound(style === 'multi' ? 'plain' : style, radius, kit)
}

export function christmasTarget(
  kind: Kind,
  span: Span,
  kit: MeshKit,
  maps: ChristmasMaps,
  salt: string,
): THREE.Object3D | null {
  if (kind === 'jar') return present(span, kit, maps.wrap, salt)
  if (kind === 'pot') return candyCane(span, kit, maps.cane)
  if (kind === 'vase') return ornament(span, kit, salt)
  if (kind === 'bottle') return stocking(span, kit, maps.knit, salt)
  if (kind === 'stone') return frostStone(span, kit)
  if (kind === 'crate') return holidayCrate(span, kit, maps.wood, salt)
  return null
}

export function christmasPedestal(span: Span, kit: MeshKit): THREE.Object3D {
  const { hx, hy } = span
  const group = new THREE.Group()
  const stone = kit.std('c-ped-stone', '#e3edf6', 0.9, 0.04)
  const snow = kit.std('c-ped-snow', '#f7fbff', 0.94, 0.02)
  const gold = kit.std('c-ped-gold', '#f0c14b', 0.34, 0.62)
  const stand = new THREE.Mesh(kit.geo(dim('ped', span), () => new THREE.CylinderGeometry(hx * 0.82, hx, 1, 10)), stone)
  stand.scale.y = hy * 2
  const cap = new THREE.Mesh(
    kit.geo(dim('ped-snow', span), () => new THREE.CylinderGeometry(hx * 0.92, hx * 0.92, 1, 10)),
    snow,
  )
  cap.scale.y = Math.max(0.04, hy * 0.14)
  cap.position.y = hy * 0.88
  const ring = new THREE.Mesh(
    kit.geo(dim('ped-ring', span), () => new THREE.TorusGeometry(hx * 0.86, Math.max(0.012, hx * 0.05), 6, 14)),
    gold,
  )
  ring.rotation.x = Math.PI / 2
  ring.position.y = hy * 0.7
  group.add(stand, cap, ring)
  shade(group)
  return group
}

export function christmasShelf(span: Span, kit: MeshKit, wood: THREE.Texture): THREE.Object3D {
  const { hx, hy, hz } = span
  const group = new THREE.Group()
  const timber = kit.std('c-shelf-wood', '#ffffff', 0.84, 0.04, { map: wood })
  const gold = kit.std('c-shelf-gold', '#f0c14b', 0.34, 0.6)
  const leaf = kit.std('c-garland', '#1f6b3a', 0.8, 0.03)
  const berry = kit.std('c-shelf-berry', '#d0232c', 0.45, 0.08, { emissive: '#ff4a4a', emissiveIntensity: 0.2 })
  const snow = kit.std('c-shelf-snow', '#f7fbff', 0.94, 0.02)
  const plank = new THREE.Mesh(kit.geo(dim('shelf', span), () => new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2)), timber)
  const lip = new THREE.Mesh(kit.geo(dim('shelf-lip', span), () => new THREE.BoxGeometry(hx * 2.04, hy * 0.22, hz * 0.08)), gold)
  lip.position.set(0, hy * 0.55, hz * 0.98)
  const garland = new THREE.Mesh(
    kit.geo(dim('shelf-garland', span), () => new THREE.BoxGeometry(hx * 1.7, hy * 0.32, hz * 0.1)),
    leaf,
  )
  garland.position.set(0, -hy * 0.05, hz * 0.96)
  const berryGeo = kit.geo('c-shelf-berry', () => new THREE.SphereGeometry(1, 8, 6))
  const berryScale = Math.max(0.018, hy * 0.28)
  for (const x of [-hx * 0.55, 0, hx * 0.55]) {
    const dot = new THREE.Mesh(berryGeo, berry)
    dot.scale.setScalar(berryScale)
    dot.position.set(x, -hy * 0.05, hz)
    group.add(dot)
  }
  const drift = new THREE.Mesh(
    kit.geo(dim('shelf-drift', span), () => new THREE.BoxGeometry(hx * 1.55, hy * 0.18, hz * 0.4)),
    snow,
  )
  drift.position.set(0, hy * 0.72, hz * 0.15)
  group.add(plank, lip, garland, drift)
  shade(group)
  return group
}

export function christmasScenery(
  kit: MeshKit,
  height: number,
  mats: SceneryMats,
): { group: THREE.Group; moon: THREE.Object3D } {
  const group = new THREE.Group()
  const moon = new THREE.Group()
  const disc = new THREE.Mesh(kit.geo('c-moon', () => new THREE.CircleGeometry(0.62, 28)), mats.moon)
  const glow = new THREE.Mesh(kit.geo('c-moon-glow', () => new THREE.CircleGeometry(0.82, 28)), mats.moonGlow)
  glow.position.z = -0.03
  moon.add(disc, glow)
  group.add(moon)

  addPine(group, kit, -2.88, -0.9, 1.22)
  addPine(group, kit, 2.88, -0.9, 1.22)

  const wirePts = catenary(height, 20)
  const wire = new THREE.Line(kit.geo('c-wire', () => new THREE.BufferGeometry().setFromPoints(wirePts)), mats.wire)
  group.add(wire)
  const bulbGeo = kit.geo('c-bulb', () => new THREE.SphereGeometry(0.07, 8, 6))
  const bulbs = [
    kit.std('c-bulb-red', '#ff6a6a', 0.35, 0.08, { emissive: '#ff3030', emissiveIntensity: 0.85 }),
    kit.std('c-bulb-gold', '#ffe08a', 0.35, 0.08, { emissive: '#ffb000', emissiveIntensity: 0.8 }),
    kit.std('c-bulb-green', '#7ddea0', 0.35, 0.08, { emissive: '#1f9a4a', emissiveIntensity: 0.7 }),
  ]
  const lights = catenary(height, 12)
  for (let i = 0; i < lights.length; i++) {
    const bulb = new THREE.Mesh(bulbGeo, bulbs[i % bulbs.length])
    bulb.position.copy(lights[i])
    bulb.castShadow = false
    group.add(bulb)
  }

  addLantern(group, kit, -2.95, 3.5, -0.72)
  addLantern(group, kit, 2.95, 4.15, -0.72)

  const flakes = new THREE.Points(kit.geo('c-flakes', christmasSnowGeometry), mats.flakes)
  flakes.frustumCulled = false
  group.add(flakes)
  return { group, moon }
}

function christmasRound(style: AmmoStyle, radius: number, kit: MeshKit): THREE.Object3D {
  const group = new THREE.Group()
  const r = radius
  if (style === 'blast') {
    const glass = kit.std('c-bomb', '#ff4d3a', 0.2, 0.35, { emissive: '#ff5a1a', emissiveIntensity: 0.7 })
    const gold = kit.std('c-bomb-gold', '#f0c14b', 0.3, 0.6, { emissive: '#ffb000', emissiveIntensity: 0.2 })
    const body = new THREE.Mesh(kit.geo(`c-bomb-${r.toFixed(3)}`, () => new THREE.SphereGeometry(r, 18, 14)), glass)
    const cap = new THREE.Mesh(
      kit.geo(`c-bomb-cap-${r.toFixed(3)}`, () => new THREE.CylinderGeometry(r * 0.22, r * 0.32, r * 0.28, 10)),
      gold,
    )
    cap.position.y = r * 0.82
    const belt = new THREE.Mesh(
      kit.geo(`c-bomb-belt-${r.toFixed(3)}`, () => new THREE.TorusGeometry(r * 0.78, r * 0.06, 6, 16)),
      gold,
    )
    belt.rotation.x = Math.PI / 2
    const spark = new THREE.Mesh(
      kit.geo(`c-bomb-spark-${r.toFixed(3)}`, () => new THREE.SphereGeometry(r * 0.12, 8, 6)),
      kit.std('c-bomb-spark', '#ffe7a8', 0.3, 0.1, { emissive: '#ffd27a', emissiveIntensity: 1.5 }),
    )
    spark.position.y = r * 1.05
    group.add(body, cap, belt, spark)
    shade(group)
    return group
  }
  if (style === 'bouncy') {
    const ice = kit.std('c-ice', '#e7f7ff', 0.16, 0.22, { emissive: '#9fd4ff', emissiveIntensity: 0.55 })
    const body = new THREE.Mesh(kit.geo(`c-bouncy-${r.toFixed(3)}`, () => new THREE.SphereGeometry(r, 18, 14)), ice)
    const ring = new THREE.Mesh(
      kit.geo(`c-bouncy-ring-${r.toFixed(3)}`, () => new THREE.TorusGeometry(r * 0.86, r * 0.045, 6, 16)),
      kit.std('c-ice-ring', '#f4fbff', 0.2, 0.3, { emissive: '#d7f3ff', emissiveIntensity: 0.45 }),
    )
    group.add(body, ring)
    shade(group)
    return group
  }
  if (style === 'multi') {
    const snow = kit.std('c-cluster', '#f7fbff', 0.8, 0.02, { emissive: '#d5e6f5', emissiveIntensity: 0.12 })
    const geo = kit.geo(`c-cluster-${r.toFixed(3)}`, () => new THREE.SphereGeometry(r * 0.58, 14, 12))
    const offsets: [number, number, number][] = [
      [r * 0.42, r * 0.46, 0],
      [r * 0.16, -r * 0.1, r * 0.42],
      [r * 0.16, -r * 0.1, -r * 0.42],
    ]
    for (const [x, y, z] of offsets) {
      const ball = new THREE.Mesh(geo, snow)
      ball.position.set(x, y, z)
      group.add(ball)
    }
    shade(group)
    return group
  }
  if (style === 'heavy') {
    const glacier = kit.std('c-glacier', '#d5e6f4', 0.22, 0.42, { emissive: '#8fb8d8', emissiveIntensity: 0.22 })
    const body = new THREE.Mesh(kit.geo(`c-heavy-${r.toFixed(3)}`, () => new THREE.IcosahedronGeometry(r, 0)), glacier)
    const chip = new THREE.Mesh(kit.geo(`c-heavy-chip-${r.toFixed(3)}`, () => new THREE.IcosahedronGeometry(r * 0.45, 0)), glacier)
    chip.position.set(r * 0.35, r * 0.15, r * 0.1)
    group.add(body, chip)
    shade(group)
    return group
  }
  const snow = kit.std('c-snowball', '#f7fbff', 0.78, 0.02, { emissive: '#d7e6f4', emissiveIntensity: 0.1 })
  const body = new THREE.Mesh(kit.geo(`c-snowball-${r.toFixed(3)}`, () => new THREE.SphereGeometry(r, 18, 14)), snow)
  body.scale.y = 0.94
  group.add(body)
  shade(group)
  return group
}

function present(span: Span, kit: MeshKit, wrap: THREE.Texture, salt: string): THREE.Object3D {
  const { hx, hy, hz } = span
  const group = new THREE.Group()
  const look = WRAPS[hash(salt) % WRAPS.length]
  const paper = kit.std(`c-paper-${look.paper}`, look.paper, 0.72, 0.04, { map: wrap })
  const band = kit.std(`c-band-${look.band}`, look.band, 0.38, 0.42)
  const body = new THREE.Mesh(kit.geo(dim('gift', span), () => new THREE.BoxGeometry(hx * 1.72, hy * 1.28, hz * 1.72)), paper)
  body.position.y = -hy * 0.16
  const ribX = new THREE.Mesh(kit.geo(dim('rib-x', span), () => new THREE.BoxGeometry(hx * 0.16, hy * 1.34, hz * 1.8)), band)
  ribX.position.y = -hy * 0.14
  const ribZ = new THREE.Mesh(kit.geo(dim('rib-z', span), () => new THREE.BoxGeometry(hx * 1.8, hy * 1.34, hz * 0.16)), band)
  ribZ.position.y = -hy * 0.14
  const bowY = hy * 0.52
  const loopGeo = kit.geo(dim('bow', span), () => new THREE.TorusGeometry(hx * 0.2, hx * 0.05, 6, 12, Math.PI))
  const loopL = new THREE.Mesh(loopGeo, band)
  loopL.rotation.z = Math.PI / 2 + 0.4
  loopL.rotation.y = 0.45
  loopL.position.set(-hx * 0.16, bowY, hz * 0.22)
  const loopR = loopL.clone()
  loopR.rotation.z = -(Math.PI / 2 + 0.4)
  loopR.rotation.y = -0.45
  loopR.position.x = hx * 0.16
  const knot = new THREE.Mesh(kit.geo(dim('knot', span), () => new THREE.SphereGeometry(hx * 0.085, 10, 8)), band)
  knot.position.set(0, bowY, hz * 0.32)
  const tailGeo = kit.geo(dim('tail', span), () => new THREE.BoxGeometry(hx * 0.1, hy * 0.24, hz * 0.035))
  const tailL = new THREE.Mesh(tailGeo, band)
  tailL.position.set(-hx * 0.14, bowY - hy * 0.18, hz * 0.4)
  tailL.rotation.z = 0.4
  const tailR = tailL.clone()
  tailR.position.x = hx * 0.14
  tailR.rotation.z = -0.4
  group.add(body, ribX, ribZ, loopL, loopR, knot, tailL, tailR)
  shade(group)
  return group
}

function candyCane(span: Span, kit: MeshKit, stripe: THREE.Texture): THREE.Object3D {
  const { hx, hy } = span
  const group = new THREE.Group()
  const mat = kit.std('c-cane', '#ffffff', 0.38, 0.05, { map: stripe })
  const tube = Math.min(hx, hy) * 0.34
  const radius = Math.min(hx * 0.46, hy * 0.7)
  const hookY = -hy * 0.02
  const hookX = hx * 0.02
  const shaftTop = hookY
  const shaftBottom = -hy * 0.92
  const shaftLen = Math.max(tube * 2, shaftTop - shaftBottom)
  const shaft = new THREE.Mesh(kit.geo(dim('cane-shaft', span), () => new THREE.CylinderGeometry(tube, tube, 1, 12)), mat)
  shaft.scale.y = shaftLen
  shaft.position.set(hookX - radius, (shaftTop + shaftBottom) / 2, 0)
  group.add(shaft)
  const segGeo = kit.geo(dim('cane-seg', span), () => new THREE.CylinderGeometry(tube, tube, 1, 10))
  const steps = 5
  for (let i = 0; i < steps; i++) {
    const t0 = i / steps
    const t1 = (i + 1) / steps
    const a0 = Math.PI * (1 - t0)
    const a1 = Math.PI * (1 - t1)
    const x0 = hookX + Math.cos(a0) * radius
    const y0 = hookY + Math.sin(a0) * radius
    const x1 = hookX + Math.cos(a1) * radius
    const y1 = hookY + Math.sin(a1) * radius
    const seg = new THREE.Mesh(segGeo, mat)
    seg.scale.y = Math.hypot(x1 - x0, y1 - y0)
    seg.position.set((x0 + x1) / 2, (y0 + y1) / 2, 0)
    seg.rotation.z = Math.atan2(-(x1 - x0), y1 - y0)
    group.add(seg)
  }
  const endGeo = kit.geo(dim('cane-end', span), () => new THREE.SphereGeometry(tube, 10, 8))
  const bottom = new THREE.Mesh(endGeo, mat)
  bottom.position.set(hookX - radius, shaftBottom, 0)
  const tip = new THREE.Mesh(endGeo, mat)
  tip.position.set(hookX + radius, hookY, 0)
  group.add(bottom, tip)
  shade(group)
  return group
}

function ornament(span: Span, kit: MeshKit, salt: string): THREE.Object3D {
  const { hx, hy, hz } = span
  const group = new THREE.Group()
  const look = BAUBLES[hash(salt) % BAUBLES.length]
  const glass = kit.std(`c-bauble-${look.glass}`, look.glass, 0.16, 0.48, { emissive: look.glass, emissiveIntensity: 0.16 })
  const gold = kit.std('c-bauble-gold', '#f3d27a', 0.28, 0.62, { emissive: '#a56b12', emissiveIntensity: 0.08 })
  const stripe = kit.std(`c-bauble-stripe-${look.stripe}`, look.stripe, 0.3, 0.4)
  const body = new THREE.Mesh(kit.geo(dim('orn', span), () => new THREE.SphereGeometry(hx * 0.92, 18, 14)), glass)
  body.position.y = -hy * 0.12
  body.scale.z = hz / Math.max(hx, 0.001)
  const cap = new THREE.Mesh(
    kit.geo(dim('orn-cap', span), () => new THREE.CylinderGeometry(hx * 0.18, hx * 0.28, hy * 0.16, 10)),
    gold,
  )
  cap.position.y = hy * 0.42
  const hook = new THREE.Mesh(kit.geo(dim('orn-hook', span), () => new THREE.TorusGeometry(hx * 0.16, hx * 0.035, 6, 12)), gold)
  hook.position.y = hy * 0.68
  const belt = new THREE.Mesh(
    kit.geo(dim('orn-belt', span), () => new THREE.TorusGeometry(hx * 0.78, hx * 0.04, 6, 16)),
    stripe,
  )
  belt.rotation.x = Math.PI / 2
  belt.position.y = body.position.y
  group.add(body, cap, hook, belt)
  if (hash(salt) % 2 === 0) {
    const beltB = belt.clone()
    beltB.rotation.x = Math.PI / 2.8
    beltB.position.y = body.position.y + hy * 0.08
    group.add(beltB)
  }
  shade(group)
  return group
}

function stocking(span: Span, kit: MeshKit, knit: THREE.Texture, salt: string): THREE.Object3D {
  const { hx, hy, hz } = span
  const group = new THREE.Group()
  const color = pick(salt, ['#c4232c', '#1c6b3a', '#a31830'])
  const wool = kit.std(`c-wool-${color}`, color, 0.9, 0.02, { map: knit })
  const cuffMat = kit.std('c-cuff', '#f6f3ee', 0.92, 0.02, { map: knit })
  const leg = new THREE.Mesh(kit.geo(dim('stock-leg', span), () => new THREE.BoxGeometry(hx * 1.15, hy * 1.25, hz * 1.2)), wool)
  leg.position.set(-hx * 0.18, hy * 0.16, 0)
  const foot = new THREE.Mesh(kit.geo(dim('stock-foot', span), () => new THREE.BoxGeometry(hx * 1.05, hy * 0.46, hz * 1.15)), wool)
  foot.position.set(hx * 0.28, -hy * 0.58, 0)
  const toe = new THREE.Mesh(kit.geo(dim('stock-toe', span), () => new THREE.SphereGeometry(hx * 0.38, 10, 8)), wool)
  toe.scale.set(1.1, 0.82, 1)
  toe.position.set(hx * 0.62, -hy * 0.55, 0)
  const heel = new THREE.Mesh(kit.geo(dim('stock-heel', span), () => new THREE.SphereGeometry(hx * 0.32, 10, 8)), wool)
  heel.position.set(-hx * 0.55, -hy * 0.38, 0)
  const cuff = new THREE.Mesh(kit.geo(dim('stock-cuff', span), () => new THREE.BoxGeometry(hx * 1.4, hy * 0.34, hz * 1.45)), cuffMat)
  cuff.position.set(-hx * 0.18, hy * 0.68, 0)
  const trim = new THREE.Mesh(
    kit.geo(dim('stock-trim', span), () => new THREE.BoxGeometry(hx * 1.48, hy * 0.06, hz * 1.52)),
    kit.std('c-stock-gold', '#f0c14b', 0.35, 0.55),
  )
  trim.position.set(-hx * 0.18, hy * 0.5, 0)
  group.add(leg, foot, toe, heel, cuff, trim)
  shade(group)
  return group
}

function frostStone(span: Span, kit: MeshKit): THREE.Object3D {
  const { hx, hy, hz } = span
  const group = new THREE.Group()
  const rock = kit.std('c-frost-rock', '#d5e2ee', 0.76, 0.1, { emissive: '#c5d8ea', emissiveIntensity: 0.08 })
  const snow = kit.std('c-frost-cap', '#f7fbff', 0.92, 0.02)
  const body = new THREE.Mesh(kit.geo('c-frost-ico', () => new THREE.IcosahedronGeometry(1, 0)), rock)
  body.scale.set(hx, hy, hz)
  const cap = new THREE.Mesh(kit.geo('c-frost-cap', () => new THREE.SphereGeometry(1, 12, 8)), snow)
  cap.scale.set(hx * 0.72, hy * 0.28, hz * 0.72)
  cap.position.y = hy * 0.62
  group.add(body, cap)
  shade(group)
  return group
}

function holidayCrate(span: Span, kit: MeshKit, wood: THREE.Texture, salt: string): THREE.Object3D {
  const { hx, hy, hz } = span
  const group = new THREE.Group()
  const timber = kit.std('c-crate-wood', '#ffffff', 0.86, 0.04, { map: wood })
  const dark = kit.std('c-crate-dark', '#4a301c', 0.88, 0.04)
  const look = pick(salt, ['#c4232c', '#1f6b3a'])
  const bandMat = kit.std(`c-crate-band-${look}`, look, 0.48, 0.16)
  const body = new THREE.Mesh(kit.geo(dim('crate-body', span), () => new THREE.BoxGeometry(hx * 1.84, hy * 1.84, hz * 1.84)), timber)
  const band = new THREE.Mesh(kit.geo(dim('crate-band', span), () => new THREE.BoxGeometry(hx * 1.94, hy * 0.42, hz * 1.94)), bandMat)
  const slatGeo = kit.geo(dim('crate-slat', span), () => new THREE.BoxGeometry(hx * 0.12, hy * 1.92, hz * 0.06))
  const slatL = new THREE.Mesh(slatGeo, dark)
  slatL.position.set(-hx * 0.62, 0, hz * 0.96)
  const slatR = slatL.clone()
  slatR.position.x = hx * 0.62
  const knot = new THREE.Mesh(
    kit.geo(dim('crate-knot', span), () => new THREE.SphereGeometry(hx * 0.1, 8, 6)),
    kit.std('c-crate-gold', '#f0c14b', 0.35, 0.55),
  )
  knot.position.set(0, 0, hz * 0.98)
  group.add(body, band, slatL, slatR, knot)
  shade(group)
  return group
}

function holly(
  kit: MeshKit,
  leaf: THREE.Material,
  berry: THREE.Material,
  x: number,
  y: number,
  z: number,
): THREE.Group {
  const group = new THREE.Group()
  group.position.set(x, y, z)
  const leafGeo = kit.geo('c-leaf', () => new THREE.SphereGeometry(0.065, 8, 6))
  const berryGeo = kit.geo('c-cannon-berry', () => new THREE.SphereGeometry(0.026, 8, 6))
  const spots: [number, number, number][] = [
    [-0.7, 0.05, 0],
    [0.05, 0.02, 0.01],
    [0.75, -0.02, 0],
  ]
  for (const [angle, lift, depth] of spots) {
    const blade = new THREE.Mesh(leafGeo, leaf)
    blade.scale.set(1.35, 0.38, 0.75)
    blade.position.set(Math.cos(angle) * 0.06, lift, depth)
    blade.rotation.z = angle
    group.add(blade)
  }
  const berryA = new THREE.Mesh(berryGeo, berry)
  berryA.position.set(0.01, 0.01, 0.035)
  const berryB = berryA.clone()
  berryB.position.set(-0.028, -0.012, 0.03)
  group.add(berryA, berryB)
  return group
}

function addPine(group: THREE.Group, kit: MeshKit, x: number, z: number, scale: number): void {
  const dark = kit.std('c-pine', '#174832', 0.92, 0.02)
  const mid = kit.std('c-pine-mid', '#226246', 0.9, 0.02)
  const snow = kit.std('c-pine-snow', '#f5f8fb', 0.88, 0.02)
  const trunkMat = kit.std('c-trunk', '#5a3a28', 0.9, 0.03)
  const trunk = new THREE.Mesh(kit.geo('c-trunk', () => new THREE.CylinderGeometry(0.05, 0.07, 0.38, 6)), trunkMat)
  trunk.position.set(x, 0.18 * scale, z)
  trunk.scale.set(scale, scale, scale)
  const lower = new THREE.Mesh(kit.geo('c-pine-lo', () => new THREE.ConeGeometry(0.4, 1.2, 7)), dark)
  lower.position.set(x, 0.72 * scale, z)
  lower.scale.setScalar(scale)
  const upper = new THREE.Mesh(kit.geo('c-pine-hi', () => new THREE.ConeGeometry(0.28, 0.92, 7)), mid)
  upper.position.set(x, 1.38 * scale, z)
  upper.scale.setScalar(scale)
  const cap = new THREE.Mesh(kit.geo('c-pine-cap', () => new THREE.SphereGeometry(0.14, 8, 6)), snow)
  cap.position.set(x, 1.78 * scale, z)
  cap.scale.set(scale, scale * 0.65, scale)
  for (const mesh of [trunk, lower, upper, cap]) {
    mesh.castShadow = true
    mesh.receiveShadow = true
  }
  group.add(trunk, lower, upper, cap)
}

function addLantern(group: THREE.Group, kit: MeshKit, x: number, y: number, z: number): void {
  const glow = kit.std('c-lantern', '#ffd7a8', 0.32, 0.12, { emissive: '#ff9a3a', emissiveIntensity: 0.9 })
  const gold = kit.std('c-lantern-cap', '#f0c14b', 0.32, 0.65)
  const bulb = new THREE.Mesh(kit.geo('c-lantern-bulb', () => new THREE.SphereGeometry(0.16, 12, 10)), glow)
  bulb.position.set(x, y, z)
  const cap = new THREE.Mesh(kit.geo('c-lantern-cap', () => new THREE.CylinderGeometry(0.06, 0.09, 0.07, 8)), gold)
  cap.position.set(x, y + 0.16, z)
  bulb.castShadow = false
  cap.castShadow = false
  group.add(bulb, cap)
}

function catenary(height: number, steps: number): THREE.Vector3[] {
  const pts: THREE.Vector3[] = []
  const y0 = height * 0.78
  const droop = height * 0.045
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const x = -2.65 + t * 5.3
    const y = y0 - Math.sin(t * Math.PI) * droop
    pts.push(new THREE.Vector3(x, y, -0.9))
  }
  return pts
}

function christmasSnowGeometry(): THREE.BufferGeometry {
  const count = 32
  const positions = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (unit(i * 3 + 1) - 0.5) * 6.1
    positions[i * 3 + 1] = 0.4 + unit(i * 3 + 2) * 10.6
    positions[i * 3 + 2] = -0.25 - unit(i * 3 + 3) * 0.65
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geo.computeBoundingSphere()
  return geo
}

function dim(name: string, span: Span): string {
  return `${name}:${span.hx}:${span.hy}:${span.hz}`
}

function hash(salt: string): number {
  let value = 0
  for (let i = 0; i < salt.length; i++) value = (value * 33 + salt.charCodeAt(i)) >>> 0
  return value
}

function pick<T>(salt: string, values: readonly T[]): T {
  return values[hash(salt) % values.length]
}

function unit(n: number): number {
  const x = Math.sin(n * 127.1) * 43758.5453
  return x - Math.floor(x)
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
