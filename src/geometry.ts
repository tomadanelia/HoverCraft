import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
export const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
export const axis = vec(0, 1, 0)
export async function surfaces() {
  const sheet = await new T.TextureLoader().loadAsync('/bulkhead.png')
  sheet.wrapS = sheet.wrapT = T.RepeatWrapping
  sheet.colorSpace = T.SRGBColorSpace
  sheet.anisotropy = 4
  const lit = (color: number, shininess = 30, map: T.Texture | null = null) =>
    new T.MeshPhongMaterial({ color, shininess, specular: 0x424952, map, side: T.DoubleSide })
  const emit = (color: number) => new T.MeshBasicMaterial({ color })
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [n, a] of [
    [0, 1],
    [0.06, 0.88],
    [0.17, 0.35],
    [0.38, 0.115],
    [0.68, 0.04],
    [1, 0],
  ])
    gradient.addColorStop(n, 'rgba(255,255,255,' + a + ')')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 128, 128)
  const glowMap = new T.CanvasTexture(canvas)
  const glow = (color: number, opacity: number) =>
    new T.SpriteMaterial({
      map: glowMap,
      color,
      opacity,
      blending: T.AdditiveBlending,
      depthWrite: false,
    })
  const materials = {
    sheet: lit(0xa3afba, 17, sheet),
    plating: lit(0x637786, 24, sheet),
    rust: lit(0xcd8f64, 16, sheet),
    iron: lit(0x6b818e, 26, sheet),
    black: lit(0x090e14, 13),
    trim: lit(0x647785, 65),
    charcoal: lit(0x121e27, 30),
    white: emit(0xe1f8ff),
    teal: Object.assign(emit(0x57ffdf), { fog: false }),
    energy: Object.assign(glow(0x17ffcb, 0.74), { fog: false }),
    blue: emit(0x60caff),
    orange: emit(0xff954c),
    red: emit(0xff3818),
    glow: glow(0x7fceff, 0.85),
    char: emit(0x030609),
    flame: Object.assign(glow(0xffd37a, 1), { fog: false }),
    smoke: new T.SpriteMaterial({
      map: glowMap,
      color: 0x171216,
      depthWrite: false,
      transparent: true,
      opacity: 0.38,
    }),
    crimson: Object.assign(glow(0xff1208, 1), { fog: false }),
    fire: glow(0xff5b24, 0.9),
    mist: glow(0x97d5ff, 0.26),
  }
  return {
    ...materials,
    dispose() {
      Object.values(materials).forEach((m) => m.dispose())
      sheet.dispose()
      glowMap.dispose()
    },
  }
}
export type Palette = Awaited<ReturnType<typeof surfaces>>
// A batch is a section of tunnel or a moving model. Bake fixed details together
// per material so individual bolts, pipes and struts do not cost a draw call.
export class Batch {
  group = new T.Group()
  byMaterial = new Map<T.Material, T.BufferGeometry[]>()
  add(mat: T.Material, geo: T.BufferGeometry, pos = vec(), q = new T.Quaternion()) {
    geo.applyQuaternion(q)
    geo.translate(pos.x, pos.y, pos.z)
    if (!this.byMaterial.has(mat)) this.byMaterial.set(mat, [])
    this.byMaterial.get(mat)!.push(geo)
  }
  box(mat: T.Material, pos: T.Vector3, w: number, h: number, d: number, q?: T.Quaternion) {
    this.add(mat, new T.BoxGeometry(w, h, d), pos, q)
  }
  rod(mat: T.Material, a: T.Vector3, b: T.Vector3, r: number, n = 8) {
    const delta = b.clone().sub(a)
    this.add(
      mat,
      new T.CylinderGeometry(r, r, delta.length(), n),
      a.clone().lerp(b, 0.5),
      new T.Quaternion().setFromUnitVectors(axis, delta.normalize()),
    )
  }
  cable(mat: T.Material, path: T.Vector3[], r: number, n = 16, sides = 6) {
    this.add(mat, new T.TubeGeometry(new T.CatmullRomCurve3(path), n, r, sides))
  }
  glow(mat: T.SpriteMaterial, pos: T.Vector3, w: number, h = w) {
    const spr = new T.Sprite(mat)
    spr.position.copy(pos)
    spr.scale.set(w, h, 1)
    this.group.add(spr)
  }
  finish() {
    for (const [mat, geos] of this.byMaterial) {
      const merged = mergeGeometries(geos)
      geos.forEach((g) => g.dispose())
      this.group.add(new T.Mesh(merged, mat))
    }
    this.byMaterial.clear()
    return this.group
  }
}
export function release(group: T.Object3D) {
  group.removeFromParent()
  group.traverse((o) => {
    if (o instanceof T.InstancedMesh) o.dispose()
    if (o instanceof T.Mesh || o instanceof T.Points) o.geometry.dispose()
  })
}
export const rotation = (x = 0, y = 0, z = 0) => new T.Quaternion().setFromEuler(new T.Euler(x, y, z))
export function random(seed: number) {
  const v = Math.sin(57.821 * seed) * 45758.23
  return v - Math.floor(v)
}
