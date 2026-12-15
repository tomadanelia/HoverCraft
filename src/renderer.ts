import * as T from 'three'
import { Batch, random, release, surfaces, vec, rotation, type Palette } from './geometry'
import { vessel, obstruction } from './hazards'
import {
  bank,
  branch,
  entrance,
  follow,
  pose,
  straight,
  widthAt,
  LANE,
  type Frame,
  type Bend,
} from './route'
import { effects } from './effects'
import { predator, animatePredator } from './predator'
import {
  GATE_RADIUS,
  shakeAmount,
  clamp,
  crawlerHeight,
  itemKey,
  targetInRange,
  type State,
} from './engine'
import { instruments } from './instruments'

const length = 25
const tau = Math.PI * 2
function position(f: Frame, x = 0, y = 0, forward = 0) {
  const sn = Math.sin(f.heading),
    cs = Math.cos(f.heading)
  return vec(f.east + x * cs + forward * sn, f.height + y, -f.north + x * sn - forward * cs)
}
function tunnel(m: Palette, start: number, bend: Bend | null) {
  const batch = new Batch()
  const frame = (t: number) => (bend ? follow(bend, t) : straight(t))
  const width = (t: number) => (bend ? widthAt(t - bend.start) : 16)
  const point = (t: number, a: number, inset = 0) =>
    position(frame(t), (width(t) + 1.65 - inset) * Math.cos(a), (13.9 - inset) * Math.sin(a))
  const vertices: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  const slices = 6,
    steps = 40
  for (let i = 0; i <= slices; i++) {
    const t = start + (length * i) / slices
    for (let j = 0; j <= steps; j++) {
      const p = point(t, (tau * j) / steps)
      vertices.push(...p.toArray())
      uv.push((j * 10) / steps, (i * 2) / slices)
      if (i < slices && j < steps) {
        const k = i * (steps + 1) + j
        indices.push(k, k + 1, k + steps + 1, k + 1, k + steps + 2, k + steps + 1)
      }
    }
  }
  const hull = new T.BufferGeometry()
  hull.setIndex(indices)
  hull.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  hull.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  hull.computeVertexNormals()
  batch.add(m.sheet, hull)
  const seed = start / length
  const samples = Array.from({ length: 7 }, (_, i) => start + (length * i) / 6)
  for (let j = 0; j < 3; j++) {
    const t = start + (length * j) / 3 + 0.3
    const f = frame(t)
    const ring = (depth: number, thickness: number, mat: T.Material, sides = 36) => {
      const geo = new T.TorusGeometry(1, thickness / 13, 7, sides)
      geo.scale(width(t) + 1.65 - depth, 13.9 - depth, 13)
      batch.add(mat, geo, position(f), rotation(0, -f.heading))
    }
    ring(0.77, j === 0 ? 0.74 : 0.47, j === 0 ? m.rust : m.plating)
    ring(1.21, 0.16, m.iron)
    if (j === 0) {
      for (let k = 0; k < 28; k++) {
        const a = (tau * k) / 28
        const pos = point(t, a, 0.89)
        const q = rotation(0, -f.heading, a)
        batch.box(m.iron, pos, 1.45, 1.13, 1.98, q)
        batch.box(m.rust, point(t, a, 1.61), 0.14, 0.85, 0.97, q)
        batch.box(m.charcoal, point(t, a, 1.68), 0.09, 0.7, 0.86, q)
        for (const v of [-0.25, 0.25]) batch.box(m.trim, point(t, a + v / 13, 1.76), 0.07, 0.1, 0.13, q)
      }
    }
  }
  for (const side of [-1, 1]) {
    for (const [a, r] of [
      [0.18, 0.86],
      [0.31, 0.33],
      [0.38, 0.24],
      [-0.25, 0.62],
      [-0.36, 0.32],
      [-0.45, 0.22],
      [0.86, 0.59],
      [0.99, 0.21],
      [1.06, 0.17],
      [-0.94, 0.55],
      [-1.06, 0.42],
    ]) {
      const angle = side === 1 ? a : Math.PI - a
      const path = samples.map((t) => point(t, angle, 1.14))
      batch.cable(r > 0.5 ? m.iron : m.charcoal, path, r, 7, 8)
      for (const k of [1, 4])
        batch.rod(
          k === 4 ? m.plating : m.rust,
          path[k].clone().lerp(path[k + 1], -0.05),
          path[k].clone().lerp(path[k + 1], 0.05),
          r + 0.085,
          10,
        )
    }
    for (let k = 0; k < 8; k++) {
      const a = side === 1 ? 0.54 + k * 0.053 : Math.PI - 0.54 - k * 0.053
      const cable = samples.map((t, i) =>
        point(t, a, 1.53).add(
          vec(0, -Math.sin((Math.PI * i) / 6) * (random(seed * 7 + k) * 3 + 0.35), 0),
        ),
      )
      batch.cable(k % 3 ? m.black : m.iron, cable, 0.074 + k * 0.019, 12)
    }
    // Slumped conduits and broken access covers vary between consecutive bays.
    for (let k = 0; k < 9; k++) {
      const n = seed * 28 + k * 4 + side
      const a = 0.9 * random(n + 1) - 0.81
      const angle = side === 1 ? a : Math.PI - a
      const t = start + 2 + random(n) * 21
      const q = rotation(0, -frame(t).heading, angle)
      const cap = point(t, angle, 1.18)
      batch.box(k % 3 ? m.plating : m.rust, cap, 1.26, random(n + 2) * 2.6 + 1, 2.4, q)
      for (let j = 0; j < 6; j++) {
        const vent = vec(-0.69, 0, j * 0.31 - 0.75)
          .applyQuaternion(q)
          .add(cap)
        batch.box(m.black, vent, 0.14, 0.88, 0.17, q)
      }
    }
    for (let k = 0; k < 6; k++) {
      const angle = side === 1 ? -1.12 - k * 0.066 : Math.PI + 1.12 + k * 0.066
      batch.cable(
        k % 3 === 0 ? m.rust : m.iron,
        samples.map((t) => point(t, angle, 1.4)),
        0.27,
        7,
      )
    }
    for (const i of [0, 1, 2]) {
      const t = start + 4 + i * 8.33,
        f = frame(t)
      const upper = i === 1
      const a = upper ? 1.24 : -0.17
      const angle = side === 1 ? a : Math.PI - a
      const base = point(t, angle, 1.84)
      batch.box(m.black, base, 0.65, 0.95, 2.7, rotation(0, -f.heading, angle))
      const lamp = point(t, angle, 2.22)
      if (random(seed * 5 + i * 3 + side) < 0.17) continue
      batch.box(
        upper ? m.white : m.orange,
        lamp,
        0.18,
        upper ? 0.45 : 0.15,
        upper ? 2 : 0.97,
        rotation(0, -f.heading, angle),
      )
      batch.glow(upper ? m.glow : m.fire, point(t, angle, 2.53), upper ? 6 : 2.7)
      if (upper) batch.glow(m.mist, point(t, angle, 4), 18, 22)
    }
  }
  // A recessed cable trench follows the floor.
  for (const side of [-1, 1]) {
    const track = samples.map((t) => position(frame(t), side * 2.26, -11.78))
    batch.cable(m.rust, track, 0.18, 7)
  }
  for (let k = 0; k < 16; k++) {
    const f = frame(start + (length * k) / 16)
    batch.box(m.plating, position(f, 0, -12.35), 5.8, 0.42, 1.64, rotation(0, -f.heading))
    for (const side of [-1, 1])
      batch.box(m.iron, position(f, side * 2.12, -12.03), 1.6, 0.33, 1.23, rotation(0, -f.heading))
  }
  if (seed % 3 !== 0) {
    for (let k = 0; k < 3; k++) {
      const t = start + 6 + k * 1.1
      const f = frame(t)
      batch.cable(
        m.black,
        [
          position(f, -width(t) * 0.64, 10),
          position(f, -4, 8.4),
          position(frame(t + 4), 4, 7.2 + random(k + seed) * 2),
          position(frame(t + 5), width(t + 5) * 0.66, 10),
        ],
        0.065 + k * 0.024,
        16,
      )
    }
  }
  return batch.finish()
}
function junction(m: Palette, f: Frame) {
  const batch = new Batch()
  const bulkhead = new T.Shape()
  bulkhead.absellipse(0, 0, 20, 17, 0, tau, false, 0)
  for (const side of [-1, 1]) {
    const x = side * LANE
    const opening = new T.Path()
    opening.absellipse(x, 0, 7.65, 11.9, 0, tau, true, 0)
    bulkhead.holes.push(opening)
    for (const [r, t] of [
      [8, 0.35],
      [8.43, 0.13],
    ]) {
      const collar = new T.TorusGeometry(1, t / 10, 8, 44)
      collar.scale(r, 12 + r - 8, 10)
      batch.add(m.rust, collar, vec(x, 0, 0.33))
    }
    for (let i = 0; i < 20; i++) {
      const a = (tau * i) / 20
      const p = vec(x + Math.cos(a) * 7.82, Math.sin(a) * 11.92, 0.68)
      batch.box(m.white, p, 0.13, 0.39, 0.12, rotation(0, 0, a))
      if (i % 2 === 0) batch.glow(m.glow, p, 1.63)
    }
  }
  const face = new T.ShapeGeometry(bulkhead, 30)
  const uv = face.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 9, uv.getY(i) / 9)
  batch.add(m.plating, face)
  batch.box(m.iron, vec(0, 0, 1), 1.35, 27, 1.1)
  for (let i = -4; i <= 4; i++) {
    batch.box(m.orange, vec(0, i * 2.2, 1.6), 0.54, 0.16, 0.18)
    batch.glow(m.fire, vec(0, i * 2.2, 1.83), 2)
  }
  const g = batch.finish()
  g.position.copy(position(f))
  g.rotation.y = -f.heading
  return g
}
function gate(m: Palette) {
  const b = new Batch()
  const r = GATE_RADIUS
  for (let i = 0; i < 8; i++) {
    const a = (tau * i) / 8
    const q = rotation(0, 0, a)
    const pt = (n: number, z = 0) => vec(n * Math.cos(a), n * Math.sin(a), z)
    b.add(m.iron, new T.TorusGeometry(r + 0.11, 0.15, 6, 10, 0.68), vec(), rotation(0, 0, a + 0.05))
    b.add(m.teal, new T.TorusGeometry(r, 0.083, 6, 10, 0.64), vec(0, 0, 0.16), rotation(0, 0, a + 0.07))
    b.box(m.charcoal, pt(r + 0.16), 0.7, 0.4, 0.84, q)
    b.box(m.teal, pt(r + 0.14, 0.45), 0.49, 0.18, 0.06, q)
    b.glow(m.energy, pt(r, 0.54), 3.1)
    if (i % 2 === 0) {
      for (const d of [-1, 1])
        b.rod(m.teal, pt(r - 0.75), pt(r - 0.36).add(vec(0, d * 0.38, 0).applyQuaternion(q)), 0.062, 5)
    }
  }
  return b.finish()
}
function stream(scene: T.Scene, m: Palette) {
  const tiles = new Map<string, T.Group>()
  return (s: State) => {
    const r = s.route
    const keep = new Set<string>()
    function ensure(key: string, build: () => T.Group) {
      keep.add(key)
      if (!tiles.has(key)) {
        const group = build()
        tiles.set(key, group)
        scene.add(group)
      }
      return tiles.get(key)!
    }
    const section = (start: number, b: Bend | null) =>
      ensure('tile' + start + '_' + (b?.side ?? 0), () => tunnel(m, start, b))
    const first = Math.floor((s.z - 25) / length) * length
    const end = Math.ceil((s.z + 120) / length) * length
    for (let z = first; z < Math.min(end, r.next); z += length) {
      if (r.bend && z < r.bend.start) continue
      section(z, r.bend)
    }
    if (end >= r.next) {
      const origin = entrance(r)
      ensure('split' + r.next, () => junction(m, origin))
      for (const side of [-1, 1] as const) {
        const preview = branch(r.next, side, origin)
        // Stage the previews as the junction approaches instead of creating eight sections at once.
        for (let z = r.next; z <= Math.min(s.z + 118, r.next + 75); z += length) section(z, preview)
      }
    }
    if (r.bend && s.z - r.bend.start < 23) {
      for (const key of tiles.keys()) {
        if (key === 'split' + r.bend.start || key.startsWith('tile' + (r.bend.start - length) + '_'))
          keep.add(key)
        for (let offset = 0; offset <= 75; offset += length) {
          if (key.startsWith('tile' + (r.bend.start + offset) + '_')) keep.add(key)
        }
      }
    }
    for (const ring of s.rings) {
      if (ring.z - s.z > 91) continue
      const group = ensure('gate' + ring.z, () => gate(m))
      const f = pose(r, ring.z)
      group.position.copy(position(f, ring.x, ring.y))
      group.rotation.set(0, -f.heading, s.t * 0.42, 'YXZ')
    }
    for (const item of s.items) {
      if (item.z - s.z > 118) continue
      const group = ensure('debris' + itemKey(item), () => {
        const pivot = new T.Group()
        pivot.add(item.hunter ? predator(m) : obstruction(m, item))
        return pivot
      })
      const f = pose(r, item.z)
      group.position.copy(position(f, item.x, item.y))
      group.rotation.y = -f.heading
      if (item.hunter) {
        group.userData.lastSeen = s.t
        group.userData.distance = item.z
        group.userData.x = item.x
        group.userData.y = item.y
        animatePredator(group.children[0], s.t, item.hunter.phase, item.hitAt)
        continue
      }
      const bot = group.getObjectByName('crawler')
      if (bot) {
        bot.position.y = crawlerHeight(s.t, item.z)
        for (let i = 0; i < 8; i++)
          bot.getObjectByName('arm' + i)!.rotation.x = 0.26 * Math.sin(s.t * 6 + i * 3)
      }
    }
    for (const [key, group] of tiles) {
      if (key.startsWith('gate') && !keep.has(key)) {
        const passed = s.z - Number(key.slice(4))
        if (passed >= 0 && passed < 21) {
          if (s.t - s.gateTime < 0.4) group.scale.setScalar(1 + passed * 0.055)
          keep.add(key)
        }
      }
      // Carry a missed attacker past the chase camera, including when the pilot is hovering.
      if (group.userData.lastSeen !== undefined && !keep.has(key)) {
        const elapsed = s.t - group.userData.lastSeen
        if (
          elapsed < 0.42 &&
          s.breach < group.userData.lastSeen &&
          !(s.shot?.destroyed && s.shot.time >= group.userData.lastSeen)
        ) {
          const z = group.userData.distance - 59 * elapsed
          const f = pose(r, z)
          group.position.copy(position(f, group.userData.x, group.userData.y))
          animatePredator(group.children[0], s.t, 'lunging')
          keep.add(key)
        }
      } else if (
        key.startsWith('debris') &&
        Number(key.slice(6)) <= s.z &&
        Number(key.slice(6)) > s.z - 19 &&
        !s.shot?.destroyed &&
        s.impact < 1.2
      )
        keep.add(key)
      if (!keep.has(key)) {
        release(group)
        tiles.delete(key)
      }
    }
  }
}
export async function makeScene(node: HTMLDivElement) {
  const m = await surfaces()
  const scene = new T.Scene()
  const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(
    Math.min(devicePixelRatio, 1.5, Math.sqrt(2050000 / (innerWidth * innerHeight))),
  )
  node.appendChild(renderer.domElement)
  const hud = await instruments(node)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const camera = new T.PerspectiveCamera(66, 1, 0.2, 155)
  scene.background = new T.Color(0x365164)
  scene.fog = new T.FogExp2(0x365164, 0.016)
  const ship = vessel(m)
  const sun = new T.DirectionalLight(0xb7e1ff, 0.67)
  sun.position.set(4, 10, -3)
  const field = new T.HemisphereLight(0xb3d4ef, 0x29384c, 0.61)
  const head = new T.PointLight(0xa5d6ff, 117, 29, 1.65)
  const tail = new T.PointLight(0x66c4ff, 32, 9)
  const glow = new T.PointLight(0xc0e7ff, 570, 43, 1.64)
  const warm = new T.PointLight(0xff8037, 145, 23, 1.62)
  scene.add(ship, sun, field, head, glow, tail, warm)
  const update = stream(scene, m)
  const fx = effects(scene, camera, m)
  const dust = new Float32Array(1800)
  for (let i = 0; i < dust.length; i++) dust[i] = (random(i + 59) - 0.5) * 60
  const particles = new T.BufferGeometry()
  const coords = new T.BufferAttribute(dust, 3)
  particles.setAttribute('position', coords)
  const mote = new T.PointsMaterial({
    color: 0xe2faff,
    size: 0.036,
    transparent: true,
    opacity: 0.43,
    depthWrite: false,
  })
  const specks = new T.Points(particles, mote)
  scene.add(specks)
  const flow = new Float32Array(6 * 144)
  const lines = new T.BufferGeometry()
  const trailPoints = new T.BufferAttribute(flow, 3)
  lines.setAttribute('position', trailPoints)
  const ion = new T.LineBasicMaterial({
    color: 0xa5daff,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  })
  const streaks = new T.LineSegments(lines, ion)
  streaks.frustumCulled = false
  camera.add(streaks)
  const wakes = [-1, 1].map((side) => {
    const wake = new T.Sprite(m.glow)
    wake.position.set(side * 2.99, -0.21, 1)
    ship.add(wake)
    return wake
  })
  let w = 0,
    h = 0,
    last = -1
  return {
    destroy() {
      hud.destroy()
      fx.dispose()
      release(scene)
      mote.dispose()
      lines.dispose()
      ion.dispose()
      m.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    },
    draw(s: State) {
      if (w !== innerWidth || h !== innerHeight) {
        w = innerWidth
        h = innerHeight
        renderer.setSize(w, h)
        camera.aspect = w / h
        camera.fov = w < h ? 78 : 65
        camera.updateProjectionMatrix()
      }
      update(s)
      const f = pose(s.route, s.z)
      const dt = last < 0 ? 1 : clamp(s.t - last, 0, 0.2)
      const roll = bank(s.route, s.z),
        dir = f.heading
      const bob = 0.075 * Math.sin(s.t * 1.7)
      ship.position.copy(position(f, s.x, s.y + bob))
      ship.rotation.order = 'YXZ'
      ship.rotation.set(
        s.vy * 0.012 + Math.sin(s.t * 1.57) * 0.01,
        -dir - s.vx * 0.006,
        -clamp(s.vx * 0.02, -0.27, 0.27) - roll * 0.29,
      )
      const follow = dt >= 0.2 ? 1 : 1 - Math.exp(-dt * (s.scored ? 15 : 10))
      const cameraDist = w < h ? 18 : s.scored ? 12.8 : 14
      const current = s.route.bend ? s.z - s.route.bend.start : Infinity
      const center = LANE * (s.route.bend?.side ?? 0) * clamp(1 - current / 34, 0, 1)
      const cx = (s.x + center) * 0.69 - center
      const shake = reduced ? 0 : shakeAmount(s) * 0.52
      if (!reduced) {
        const fov =
          (w < h ? 78 : 65) +
          (s.scored ? clamp((s.speed - 20) / 43, 0, 1) * 14 : clamp((s.speed - 24) / 18, 0, 1) * 6)
        if (Math.abs(camera.fov - fov) > 0.03) {
          camera.fov = fov
          camera.updateProjectionMatrix()
        }
      }
      const view = position(f, cx, clamp(s.y * 0.72 + 3.6, -6, 8.1), -cameraDist)
      camera.position.lerp(view, follow)
      camera.position.y += Math.sin(s.t * 81) * shake
      camera.rotation.order = 'YXZ'
      camera.rotation.set(
        -0.065 + s.vy * 0.004,
        -dir - roll * 0.11,
        roll * 0.077 + shake * 0.12 * Math.sin(s.t * 57),
      )
      head.position.copy(position(f, s.x, s.y + 2, 5))
      tail.position.copy(position(f, s.x, s.y + 1, -5.7))
      glow.position.copy(position(pose(s.route, s.z + 31), 1, 8))
      glow.intensity = 550 + 280 * Math.cos(s.z * 0.086)
      warm.intensity = 105 + 95 * Math.sin(s.z * 0.133)
      warm.position.copy(position(pose(s.route, s.z + 17), -11, -3))
      for (let i = 0; i < dust.length; i++) {
        const ctr = i % 3 === 0 ? ship.position.x : i % 3 === 1 ? ship.position.y : ship.position.z
        if (Math.abs(dust[i] - ctr) > 30) dust[i] = ctr + ((dust[i] - ctr + 30030) % 60) - 30
      }
      coords.needsUpdate = true
      specks.frustumCulled = false
      const at = (p: { x: number; y: number; z: number }) => position(pose(s.route, p.z), p.x, p.y)
      const speed = clamp(s.speed / 64, 0, 1)
      const boosting = clamp((s.speed - 44) / 17, 0, 1)
      const surge = Math.max(0, 1 - (s.t - s.gateTime) / 0.39)
      tail.intensity = 32 + boosting * 45 + surge * 96
      tail.color.setHex(surge > 0 ? 0x32ffcd : 0x66c4ff)
      for (const wake of wakes) wake.scale.set(3 + boosting * 4, 2 + boosting * 1.9, 1)
      streaks.visible = !reduced && s.scored && speed > 0.18
      if (streaks.visible) {
        ion.opacity = 0.18 * speed + 0.21 * boosting + surge * 0.22
        for (let i = 0; i < flow.length; i += 6) {
          const theta = i * 2.4
          const radius = 4.5 + random(i + 60) * 9
          const depth = ((random(i + 52) * 35 + s.z) % 35) - 35
          const x = Math.cos(theta) * radius,
            y = Math.sin(theta) * radius
          trailPoints.setXYZ(i / 3, x, y, depth)
          trailPoints.setXYZ(i / 3 + 1, x, y, depth - 3.5 * speed * speed - boosting * 1.8)
        }
        trailPoints.needsUpdate = true
      }
      const dread = fx.draw(s, ship, dt, at)
      glow.intensity *= 1 - 0.88 * dread
      field.intensity = 0.61 - 0.31 * dread
      head.intensity = 117 - 44 * dread
      renderer.render(scene, camera)
      const target = s.seed !== null ? targetInRange(s) : null
      const mark = target ? at(target).project(camera) : null
      hud.draw(
        s,
        w,
        h,
        mark && mark.z < 1 && target
          ? {
              x: (mark.x + 1) * w * 0.5,
              y: (1 - mark.y) * h * 0.5,
              distance: target.z - s.z,
              hit: target.hitAt !== undefined,
              bot: !!target.hunter,
            }
          : null,
      )
      last = s.t
    },
  }
}
