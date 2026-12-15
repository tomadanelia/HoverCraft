import * as T from 'three'
import { Batch, axis, vec, rotation, type Palette } from './geometry'
import type { Item } from './engine'

// Eight independently driven limbs fold back as the head pitches forward.
export function predator(m: Palette) {
  const body = new Batch()
  function thorn(b: Batch, a: T.Vector3, end: T.Vector3, r: number) {
    const d = end.clone().sub(a)
    b.add(
      m.trim,
      new T.ConeGeometry(r, d.length(), 6),
      a.clone().lerp(end, 0.5),
      new T.Quaternion().setFromUnitVectors(axis, d.normalize()),
    )
  }
  for (let j = 0; j < 6; j++) {
    const r = 1.54 - 0.12 * j
    body.add(
      j % 2 ? m.iron : m.charcoal,
      new T.SphereGeometry(r, 12, 9).scale(1.14, 1, 0.64),
      vec(0, 0.3 + j * 0.18, -0.45 - j * 0.56),
    )
  }
  body.add(m.charcoal, new T.SphereGeometry(1.6, 10, 8).scale(1, 0.91, 1), vec(0, 0.15, 0.76))
  for (const side of [-1, 1]) {
    for (let j = 0; j < 4; j++) {
      const x = side * (1.21 - j * 0.045)
      body.box(
        m.plating,
        vec(x, 0.85 + j * 0.18, 0.88 - j * 0.54),
        0.89,
        0.58,
        1.5,
        rotation(-0.37, side * 0.26, -side * 0.65),
      )
      thorn(
        body,
        vec(x, 0.91, -j * 0.5),
        vec(side * (1.87 + j * 0.26), 2.02 + j * 0.24, -j * 0.86),
        0.22,
      )
    }
    body.box(
      m.iron,
      vec(side * 0.57, 0.81, 2.24),
      1.22,
      0.44,
      0.52,
      rotation(-0.25, side * 0.37, side * 0.41),
    )
    body.box(
      m.charcoal,
      vec(side * 0.59, 0.76, 2.3),
      1.28,
      0.39,
      0.54,
      rotation(-0.25, side * 0.38, side * 0.41),
    )
    for (let k = 0; k < 4; k++) {
      body.box(
        m.iron,
        vec(side * (0.11 + k * 0.17), -0.46, 2.19 - k * 0.057),
        0.09,
        0.5 - k * 0.06,
        0.16,
        rotation(0.24, side * 0.16, side * 0.24),
      )
      thorn(
        body,
        vec(side * (0.11 + k * 0.17), -0.59, 2.21 - k * 0.057),
        vec(side * (0.04 + k * 0.15), -1.33 + k * 0.095, 2.35),
        0.097,
      )
    }
    for (const [x, y, z, r] of [
      [0.42, 0.36, 2.25, 0.32],
      [1, 0.66, 1.87, 0.18],
      [0.84, 1.08, 1.67, 0.13],
      [1.23, 0.16, 1.69, 0.14],
      [0.91, -0.14, 2, 0.11],
    ]) {
      const pt = vec(side * x, y, z)
      body.add(m.trim, new T.TorusGeometry(r * 1.24, r * 0.28, 6, 18), pt)
      body.add(m.red, new T.SphereGeometry(r, 12, 9), pt)
      body.add(m.orange, new T.SphereGeometry(r * 0.5, 8, 6), vec(side * x, y, z + r * 0.75))
      if (r > 0.2)
        body.add(
          m.black,
          new T.SphereGeometry(r, 8, 6).scale(0.15, 0.39, 0.21),
          vec(side * x, y, z + r * 1.18),
        )
      body.glow(m.fire, vec(side * x, y, z + r * 1.41), r * 5)
    }
    for (let j = 0; j < 3; j++) {
      const jaw = new Batch()
      const root = vec(side * (1.15 - 0.31 * j), -0.52, 1.6)
      const bend = vec(side * (1.59 - 0.45 * j), -1.52 + j * 0.16, 2.55 - j * 0.14)
      jaw.rod(m.iron, root, bend, 0.21 - j * 0.03)
      jaw.add(m.charcoal, new T.SphereGeometry(0.28 - j * 0.04, 9, 7), bend)
      thorn(jaw, bend, vec(side * (0.44 - 0.19 * j), -1.56 + j * 0.34, 3.34 - j * 0.19), 0.21 - j * 0.04)
      jaw.group.name = 'jaw' + side + '_' + j
      body.group.add(jaw.finish())
    }
    for (let j = 0; j < 6; j++) {
      const x = side * (0.5 + j * 0.16)
      body.cable(
        j % 2 ? m.black : m.iron,
        [
          vec(x, 0, -1),
          vec(x * 1.4, -1.65, -0.8),
          vec(x * 0.77, -2.5 - j * 0.22, -1.15),
          vec(x * 1.7, -3 - j * 0.32, -1.9 - j * 0.4),
        ],
        0.047 + j * 0.009,
      )
    }
  }
  for (let i = 0; i < 8; i++) {
    const side = i % 2 ? 1 : -1,
      j = Math.floor(i / 2)
    const leg = new Batch()
    const a = vec(side * 0.93, 0.38, -0.64)
    const knee = vec(side * [2.6, 3.31, 3.2, 2.43][j], [3.43, 1.91, -0.35, -1.53][j], 0.45 - j * 0.45)
    const elbow = vec(side * [4.36, 5.58, 5.42, 3.8][j], [4.28, 2.74, -1.73, -3.92][j], 1.6 - j * 0.41)
    const foot = vec(side * [5.42, 6.39, 5, 3.14][j], [2.2, 0.21, -3.14, -4.37][j], 3.48 - j * 0.39)
    leg.rod(m.iron, a, knee, 0.26)
    leg.rod(m.charcoal, knee, elbow, 0.234)
    leg.rod(m.trim, knee.clone().lerp(elbow, 0.3), elbow, 0.119)
    leg.cable(m.black, [a, knee.clone().add(vec(0, 0.42, -0.26)), elbow, foot], 0.09)
    leg.rod(m.iron, elbow, foot, 0.143)
    for (const p of [knee, elbow, foot])
      leg.add(m.charcoal, new T.SphereGeometry(p === foot ? 0.207 : 0.34, 8, 6), p)
    leg.box(m.red, vec(knee.x, knee.y, knee.z + 0.34), 0.2, 0.07, 0.1)
    thorn(leg, foot, vec(foot.x - side * 1.16, foot.y + (j < 2 ? -0.98 : 0.89), foot.z + 1.47), 0.19)
    thorn(leg, elbow, elbow.clone().add(vec(side * 0.61, j < 2 ? 0.84 : -0.84, -0.65)), 0.18)
    leg.group.name = 'limb' + i
    body.group.add(leg.finish())
  }
  const eyes = new T.Sprite(m.crimson)
  eyes.position.set(0, 0.39, 2.85)
  eyes.name = 'flare'
  body.group.add(eyes)
  return body.finish()
}
export function animatePredator(
  bot: T.Object3D,
  t: number,
  phase: NonNullable<Item['hunter']>['phase'],
  hitAt?: number,
) {
  const spring = phase === 'coiling',
    attack = phase === 'lunging'
  const recoil = Math.max(0, 1 - (t - (hitAt ?? -10)) * 5)
  bot.position.z = -recoil * 0.7
  bot.rotation.z = 0.12 * Math.sin(t * 4) + 0.05 * Math.sin(17 * t) + recoil * 0.3
  bot.rotation.x = spring ? 0.31 : attack ? -0.11 : 0.06 * Math.cos(t * 8)
  for (let i = 0; i < 8; i++) {
    const limb = bot.getObjectByName('limb' + i)!
    const side = i % 2 ? 1 : -1
    const cycle = t * (spring ? 19 : 9) + i * 2.35
    limb.rotation.y = side * ((spring ? 0.74 : attack ? -0.31 : 0) + 0.18 * Math.sin(cycle))
    limb.rotation.z = side * 0.137 * Math.sin(cycle + 1.6)
  }
  for (const side of [-1, 1])
    for (let j = 0; j < 3; j++) {
      bot.getObjectByName('jaw' + side + '_' + j)!.rotation.y =
        side * ((attack ? 0.07 : 0.044) + 0.095 * Math.cos(t * 17 + j))
    }
  const flare = bot.getObjectByName('flare')!
  const size = (spring ? 15 : attack ? 6 : phase === 'dormant' ? 1 : 5) + Math.sin(t * 8)
  flare.scale.set(size, size * 0.59, 1)
}
