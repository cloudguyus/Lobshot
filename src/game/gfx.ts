import * as THREE from 'three'

/**
 * Geometries, materials, and textures for the active theme.
 * Theme switches dispose the pool so the next theme cannot inherit WebGL resources.
 */
export class ResourcePool {
  private readonly geos = new Map<string, THREE.BufferGeometry>()
  private readonly mats = new Map<string, THREE.Material>()
  private readonly textures: THREE.Texture[] = []

  geo(key: string, build: () => THREE.BufferGeometry): THREE.BufferGeometry {
    const existing = this.geos.get(key)
    if (existing) return existing
    const created = build()
    this.geos.set(key, created)
    return created
  }

  mat<T extends THREE.Material>(key: string, build: () => T): T {
    const existing = this.mats.get(key)
    if (existing) return existing as T
    const created = build()
    this.mats.set(key, created)
    return created
  }

  texture(texture: THREE.Texture): THREE.Texture {
    this.textures.push(texture)
    return texture
  }

  counts(): { geos: number; mats: number; textures: number } {
    return { geos: this.geos.size, mats: this.mats.size, textures: this.textures.length }
  }

  disposeAll(): void {
    for (const material of this.mats.values()) material.dispose()
    this.mats.clear()
    for (const geometry of this.geos.values()) geometry.dispose()
    this.geos.clear()
    for (const texture of this.textures) texture.dispose()
    this.textures.length = 0
  }
}
