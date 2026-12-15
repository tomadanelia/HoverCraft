import * as T from 'three'
import { Batch, vec, rotation, random, type Palette } from './geometry'
import { clamp, type Blast } from './engine'

// The lower edge of the falling structure is the collision plane.
export function slab(m: Palette) {
  const b = new Batch()
  for (let i = -3; i <= 3; i++) {
    const x = i * 1.55,
      foot = Math.abs(i) * 0.54
    b.box(m.plating, vec(x, foot + 6.3, 0), 1.52, 12.5, 1.65, rotation(0, 0, -i * 0.038))
    b.box(m.rust, vec(x, foot + 0.35, 0.92), 1.64, 0.65, 0.52)
    for (let j = 0; j < 3; j++) {
      b.box(m.charcoal, vec(x, foot + 1.6 + j * 0.56, 0.91), 1.22, 0.29, 0.24)
    }
    b.box(m.orange, vec(x, foot + 0.35, 1.23), 1.1, 0.12, 0.2)
    b.glow(m.fire, vec(x, foot + 0.32, 1.45), 2.65)
    if (i % 2)
      b.cable(
        m.black,
        [vec(x, 8, 1.1), vec(x - 0.7, 5, 1.64), vec(x + 0.5, 2, 2), vec(x, foot - 0.62, 1.7)],
        0.095,
      )
  }
  for (const y of [4, 8]) {
    b.box(m.iron, vec(0, y, 1), 13, 0.78, 0.85)
    b.box(m.rust, vec(0, y, 1.47), 12, 0.23, 0.13)
  }
  for (const side of [-1, 1]) {
    b.rod(m.trim, vec(0, 4, 1.65), vec(6 * side, 8, 1.65), 0.18)
    b.rod(m.iron, vec(side * 5, 3, 1), vec(side * 9, 13, -1), 0.46)
  }
  return b.finish()
}

// Torn sheet metal, exposed edges and conduit ends around a dark cavity.
export function fracture(m: Palette) {
  const b = new Batch()
  b.add(m.char, new T.SphereGeometry(1, 15, 9).scale(5.8, 1.38, 5.1), vec())
  for (let i = 0; i < 22; i++) {
    const a = (i * Math.PI) / 11
    const pt = (r: number, y: number) => vec(Math.cos(a) * r, y, Math.sin(a) * r)
    const q = rotation(random(i) * 0.5, -a, 0.27 + random(i + 5) * 0.94)
    b.box(i % 3 ? m.iron : m.rust, pt(5, -0.38), 2 + random(i + 8) * 1.25, 0.26, 1.58, q)
    if (i % 3 === 0) {
      const end = pt(4, -1.75)
      b.rod(m.black, pt(6, 0.25), end, 0.24)
      b.box(m.orange, end, 0.27, 0.21, 0.24, q)
      b.glow(m.fire, end, 2.35)
    }
  }
  return b.finish()
}

// One group per detonation. Local +Y is the ceiling, +Z points back at the pilot.
export function burst(m: Palette, event: Blast) {
  const g = new T.Group()
  const wall = event.kind === 'wall',
    roof = event.kind === 'roof'
  const inward = wall ? -Math.sign(event.x) : 0
  const scale = event.kind === 'crash' ? 0.53 : wall ? 1.17 : 1
  const rand = (n: number) => random(n + Math.floor(event.z) * 43)
  const chips = new T.InstancedMesh(new T.BoxGeometry(), m.plating, 32)
  const sparks = new T.InstancedMesh(new T.BoxGeometry(0.08, 0.08, 1), m.orange, 68)
  chips.frustumCulled = sparks.frustumCulled = false
  g.add(chips, sparks)
  const dummy = new T.Object3D()
  const parts = Array.from({ length: 100 }, (_, i) => {
    const a = rand(5 * i) * Math.PI * 2
    const speed = scale * (8 + rand(5 * i + 1) * 17) * (i < 32 ? 0.72 : 1.48)
    const velocity = vec(
      Math.cos(a) + inward * 1.45,
      Math.sin(a) - (roof ? 1 : 0.03),
      rand(5 * i + 2) * 1.85 - 0.65,
    ).multiplyScalar(speed)
    const size = wall && i < 9 ? 2.95 : 0.36 + rand(5 * i + 3) * 1.43
    return { velocity, size, spin: (rand(5 * i + 4) - 0.5) * 14 }
  })
  const smoke = Array.from({ length: 13 }, (_, i) => {
    const puff = new T.Sprite(m.smoke)
    const fire = new T.Sprite(i % 4 === 0 ? m.flame : m.fire)
    const velocity = parts[i * 2].velocity.clone().multiplyScalar(0.57)
    g.add(fire, puff)
    return { fire, puff, velocity }
  })
  const flash = new T.Sprite(m.flame)
  g.add(flash)
  g.userData.update = (t: number) => {
    flash.scale.setScalar(scale * 26 * Math.max(0, 1 - t / 0.29) ** 2)
    for (let i = 0; i < parts.length; i++) {
      const { velocity, size, spin } = parts[i]
      const ember = i >= 32
      dummy.position.copy(velocity).multiplyScalar(t)
      dummy.position.y -= t * t * (ember ? 8 : 14)
      const life = clamp(1 - t / (ember ? 0.53 + size * 0.18 : 1.35), 0, 1)
      if (ember) {
        dummy.lookAt(dummy.position.clone().add(velocity))
        dummy.scale.set(life, life, size * life * 1.7)
      } else {
        dummy.rotation.set(i + spin * t, i * 3 - spin * t * 0.64, t * spin * 1.8)
        dummy.scale.set(size, size * 0.34, size * 1.25).multiplyScalar(life * scale)
      }
      dummy.updateMatrix()
      if (ember) sparks.setMatrixAt(i - 32, dummy.matrix)
      else chips.setMatrixAt(i, dummy.matrix)
    }
    chips.instanceMatrix.needsUpdate = sparks.instanceMatrix.needsUpdate = true
    smoke.forEach(({ fire, puff, velocity }, i) => {
      const age = Math.max(0, t - (i % 4) * 0.037)
      const f = clamp(age / (0.55 + 0.035 * i), 0, 1)
      fire.position.copy(velocity).multiplyScalar(age)
      fire.position.y += age * age * 3
      fire.scale.setScalar((i % 4 === 0 ? 8 : 18) * scale * Math.sin(Math.PI * Math.sqrt(f)))
      puff.position.copy(fire.position).multiplyScalar(0.72)
      puff.position.z -= 1
      puff.scale.setScalar(scale * (7 + i * 0.55) * Math.sin(Math.PI * Math.min(1, age / 1.61)))
    })
  }
  return g
}
