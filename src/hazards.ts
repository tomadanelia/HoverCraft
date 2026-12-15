import * as T from 'three'
import { Batch, vec, rotation, type Palette, random } from './geometry'
import { mountAngle, type Item } from './engine'
// Local -Z is the nose. The pods have a recessed magnetic ring and a separate rim.
export function vessel(m: Palette, dead = false) {
  const b = new Batch()
  const panel = dead ? m.rust : m.sheet
  const skin = new T.LatheGeometry(
    [
      [0.04, -4.8],
      [0.67, -4.23],
      [1.28, -3],
      [1.55, -1.2],
      [1.51, 0.4],
      [1.13, 2.4],
      [0.7, 3.8],
      [0.51, 4.35],
      [0.04, 4.6],
    ].map(([x, y]) => new T.Vector2(x, y)),
    18,
  )
  skin.rotateX(Math.PI / 2)
  skin.scale(1, 0.66, 1)
  b.add(panel, skin)
  b.box(m.plating, vec(0, 0.75, -0.95), 1.48, 0.48, 3.7)
  b.box(m.charcoal, vec(0, 0.99, -1.14), 1.23, 0.17, 2.74)
  b.box(m.iron, vec(0, -0.3, 0.52), 1.52, 0.82, 6.9)
  for (let i = 0; i < 12; i++) b.box(m.trim, vec(0, 1.1, -2.41 + 0.17 * i), 1.08, 0.065, 0.064)
  for (const side of [-1, 1]) {
    const x = (n: number) => side * n
    for (let i = 0; i < 7; i++) {
      const z = i * 0.83 - 3.2
      const w = 1.55 - 0.045 * z * z
      b.box(
        panel,
        vec(x(w - 0.16), 0.24, z),
        0.33,
        0.64,
        0.74,
        rotation(0, 0.07 * z * side, side * 0.24),
      )
      b.box(m.black, vec(x(w), 0.28, z), 0.05, 0.19, 0.45)
      if (!dead && i % 3 === 0) b.box(m.orange, vec(x(w + 0.03), 0.32, z), 0.05, 0.048, 0.28)
    }
    for (let j = 0; j < 4; j++)
      b.cable(
        j === 1 ? m.trim : m.charcoal,
        [
          vec(x(0.44), 0.05, -4.5),
          vec(x(1.48), 0.08, -2),
          vec(x(1.56), 0.09, 0),
          vec(x(0.93), 0.06, 3),
          vec(x(0.55), 0.04, 4.32),
        ].map((v) => v.setY(v.y - j * 0.126)),
        0.057,
      )
    b.rod(m.trim, vec(x(0.55), 0.82, -0.16), vec(x(0.61), 1.56, 1.98), 0.028)
    b.rod(m.black, vec(x(0.88), 0.46, 1), vec(x(0.92), 1.28, 3.36), 0.045)
    for (const [i, [dx, dy, z, r]] of [
      [2.38, 0.65, -2.62, 0.51],
      [2.95, -0.14, 0.18, 0.66],
      [2.18, 1.02, 1.4, 0.55],
      [1.48, -0.6, 2.92, 0.47],
      [0.77, 0.13, 4.07, 0.37],
    ].entries()) {
      if (dead && side === -1 && (i === 2 || i === 1)) continue
      const pt = vec(x(dx), dy, z)
      for (const dz of [-0.4, 0.26]) {
        b.rod(m.trim, vec(x(0.72), dy * 0.45, z + dz), pt, 0.11)
        b.rod(m.black, vec(x(0.85), dy * 0.5 - 0.19, z + dz), pt, 0.085)
      }
      const rot = rotation(0.34, side * 0.39, 0)
      const forward = vec(0, 0, 1).applyQuaternion(rot)
      const pos = (d: number) => pt.clone().addScaledVector(forward, d)
      b.rod(m.charcoal, pos(-0.32), pos(0.22), r, 20)
      for (const dz of [-0.24, 0.14, 0.23])
        b.add(m.trim, new T.TorusGeometry(r * 0.94, r * 0.067, 6, 26), pos(dz), rot)
      b.add(dead ? m.black : m.white, new T.TorusGeometry(0.76 * r, 0.09 * r, 8, 32), pos(0.252), rot)
      b.add(dead ? m.rust : m.blue, new T.TorusGeometry(0.57 * r, 0.027 * r, 6, 32), pos(0.26), rot)
      b.rod(m.iron, pos(0.245), pos(0.278), 0.29 * r, 12)
      if (!dead) b.glow(m.glow, pos(0.38), 4 * r)
    }
    for (const z of [2.66, 3.34, 4.1]) {
      b.box(dead ? m.black : m.orange, vec(side * (1.34 - 0.19 * z), 0.48, z), 0.14, 0.09, 0.18)
    }
  }
  b.box(dead ? m.black : m.red, vec(0, 0.32, 4.51), 0.56, 0.062, 0.04)
  if (!dead) b.glow(m.fire, vec(0, 0.35, 4.67), 1.15)
  return b.finish()
}
export function obstruction(m: Palette, p: Item) {
  const b = new Batch()
  if (p.kind === 'crawler') {
    for (const d of [-1, 1]) {
      b.rod(m.iron, vec(3 * d, -14, 0), vec(3 * d, 14, 0), 0.16)
      b.rod(m.rust, vec(3.22 * d, -14, 0.1), vec(3.22 * d, 14, 0.1), 0.067)
      for (let i = -4; i <= 4; i++) {
        b.box(m.black, vec(3 * d, 2.5 * i, 0), 0.6, 0.44, 0.6)
        b.box(m.orange, vec(3 * d, 2.5 * i, 0.315), 0.25, 0.12, 0.1)
      }
    }
    const group = b.finish(),
      bot = new Batch()
    bot.add(m.plating, new T.SphereGeometry(1.62, 12, 9).scale(1, 1.27, 0.77))
    bot.rod(m.black, vec(0, 0, 1), vec(0, 0, 1.4), 1.12, 16)
    bot.add(m.red, new T.TorusGeometry(0.58, 0.087, 7, 20), vec(0, 0, 1.45))
    bot.glow(m.fire, vec(0, 0, 1.56), 6)
    for (let i = -2; i <= 2; i++) bot.box(m.red, vec(i * 0.14, 0, 1.42), 0.08, 0.18, 0.05)
    group.add(bot.finish())
    bot.group.name = 'crawler'
    for (let i = 0; i < 8; i++) {
      const side = i % 2 ? -1 : 1,
        h = Math.floor(i / 2) - 1.5
      const leg = new Batch()
      const knee = vec(side * 2.32, h, 1.28)
      leg.rod(m.iron, vec(0, 0, 0), knee, 0.26)
      leg.add(m.trim, new T.SphereGeometry(0.35, 8, 6), knee)
      leg.rod(m.rust, knee, vec(side * 3, h * 1.3, 0), 0.17)
      leg.rod(m.black, knee, vec(side * 3.24, h * 1.3, 0.13), 0.09)
      leg.box(m.orange, knee.add(vec(0, 0, 0.33)), 0.21, 0.12, 0.08)
      leg.group.position.y = h * 0.95
      leg.group.name = 'arm' + i
      bot.group.add(leg.finish())
    }
    return group
  }
  const ship = vessel(m, true)
  ship.scale.setScalar(1.57)
  ship.rotation.set(1.1, 0.23, -0.25)
  ship.position.y = -6.55
  b.group.add(ship)
  for (let n = 0; n < 28; n++) {
    const d = random(n + 4)
    const y = -4 - d * 12,
      x = (random(n * 3) - 0.5) * Math.min(17, -y * 1.4)
    b.box(
      n % 3 ? m.plating : m.rust,
      vec(x, y, -0.8 + random(n * 2)),
      1 + random(n) * 3,
      d * 5,
      2 + 2 * d,
      rotation(n, n * 8, n * 3),
    )
  }
  for (const side of [-1, 1]) {
    b.cable(m.black, [vec(side * 12, -13, -2), vec(side * 6, -11, 2), vec(side * 2, -5, 1)], 0.145)
    b.rod(m.rust, vec(side * 6, -12, 0), vec(side * 1.4, -2.9, 1.3), 0.28)
    b.box(m.orange, vec(side * 1.4, -2.9, 1.42), 0.24, 0.17, 0.2)
    b.glow(m.fire, vec(side * 1.4, -2.9, 1.65), 4)
  }
  b.glow(m.fire, vec(0, -4.4, 3), 8)
  b.group.rotation.z = -mountAngle[p.kind]
  return b.finish()
}
