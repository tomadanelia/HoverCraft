import {
  choose,
  DROP_EXTENSION,
  EXIT,
  levelAt,
  type Frame,
  enter,
  freshRoute,
  LANE,
  LOCK,
  pose,
  smooth,
  widthAt,
  type Bend,
  type Side,
} from './route'
export const STEP = 1 / 60
export const CRUISE = 40,
  THRUST = 62,
  PULSE_RANGE = 86,
  CELLS = 3
export type Pilot = { name: string }
export type Control = { x: number; y: number; thrust: number; fire?: boolean }
export const neutral = (): Control => ({ x: 0, y: 0, thrust: 0, fire: false })
export type Wreck = 'floor' | 'leftWall' | 'rightWall' | 'ceiling'
type Point = { x: number; y: number; z: number }
type Hunter = {
  phase: 'dormant' | 'stalking' | 'coiling' | 'lunging'
  since: number
  pattern: number
  side: number
  delay: number
  strikeRange: number
  patience: number
  aimX: number
  aimY: number
  perchX: number
  perchY: number
}
export type Item = Point & {
  kind: Wreck | 'crawler'
  spawn?: number
  hunter?: Hunter
  hitAt?: number
  collapse?: boolean
  wall?: boolean
  opened?: number
}
export type Blast = Point & { frame: Frame; time: number; kind: 'roof' | 'wall' | 'explosion' | 'crash' }
export type Discharge = Point & { time: number; hit: boolean; destroyed: boolean }
export const itemKey = (p: Item) => p.spawn ?? p.z
export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max))
export const mountAngle = { floor: 0, ceiling: Math.PI, leftWall: Math.PI / 2, rightWall: -Math.PI / 2 }
export function crawlerHeight(t: number, z: number) {
  return Math.sin(t * 1.15 + z * 0.36) * 6.4
}
export function blocked(p: Item, x: number, y: number, margin = 0) {
  const dx = x - p.x,
    dy = y - p.y
  if (p.kind === 'crawler')
    return p.hunter
      ? Math.hypot(dx / (4.7 + margin), dy / (3.75 + margin)) < 1
      : Math.abs(dx) < 4.6 + margin
  const a = mountAngle[p.kind]
  const across = dx * Math.cos(a) - dy * Math.sin(a)
  const behind = -dx * Math.sin(a) - dy * Math.cos(a)
  return (
    behind > -0.95 - margin && Math.abs(across) < Math.min(10, 3.5 + Math.max(0, behind) * 0.91) + margin
  )
}
export function leg(b: Bend, serial: number): Item[] {
  const options: Item['kind'][] = [
    'ceiling',
    'rightWall',
    'leftWall',
    'crawler',
    'floor',
    'ceiling',
    'crawler',
    'leftWall',
    'rightWall',
    'floor',
  ]
  const offset = serial * 3 + (b.side > 0 ? 5 : 0)
  return [97, 175].map((d, i) => {
    const kind = options[(offset + i * 3) % options.length]
    const extent = 1.7 + Math.sin(serial * 7 + i)
    const x =
      kind === 'crawler' ? b.side * 3 : kind === 'rightWall' ? -extent : kind === 'leftWall' ? extent : 0
    return { kind, z: b.start + d, x, y: kind === 'floor' ? extent : kind === 'ceiling' ? -extent : 0 }
  })
}
export type State = ReturnType<typeof initial>
// A per-flight seed varies the encounter without relying on frame rate or wall time.
function randomAt(seed: number, index: number) {
  let n = (seed + Math.imul(index, 0x9e3779b9)) | 0
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d)
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}
function hunter(seed: number, serial: number, z: number, fast = false): Item {
  const rand = (i: number) => randomAt(seed, serial * 10 + i)
  const side = rand(1) < 0.5 ? -1 : 1,
    pattern = Math.floor(rand(2) * 3)
  const strikeRange = fast ? 66 + rand(5) * 10 : 49 + rand(5) * 16
  return {
    kind: 'crawler',
    x: side * (pattern === 0 ? 2 : 9),
    y: pattern === 0 ? 8 : 3,
    z,
    spawn: z,
    hunter: {
      phase: 'dormant',
      since: 0,
      pattern,
      side,
      strikeRange,
      patience: 1.95 + rand(6) * 1.9,
      // Leave enough room for a full lunge even if the craft is boosting.
      delay: fast ? 0.415 + rand(3) * 0.095 : Math.min(0.51 + rand(3) * 0.42, (strikeRange - 24) / 42),
      aimX: 0,
      aimY: 0,
      perchX: 0,
      perchY: 0,
    },
  }
}
function encounter(seed: number, b: Bend, serial: number, fast = false, risk = false) {
  const objects = leg(b, serial)
  const slot = randomAt(seed, serial * 10 + 4) < 0.45 ? 0 : 1
  if (objects[1 - slot].kind === 'crawler')
    objects[1 - slot].kind = b.side === 1 ? 'rightWall' : 'leftWall'
  if (risk)
    return [hunter(seed, serial, b.start + 114, true), hunter(seed, -serial, b.start + 196, true)]
  objects[slot] = hunter(seed, serial, b.start + (slot === 0 ? (fast ? 114 : 103) : 180), fast)
  return objects
}
export const CHAIN_TIME = 4,
  GATE_RADIUS = 3.25,
  SELECT_AT = 80,
  COMMIT_AT = 24
type Reward = { label: string; points: number; time: number }
export function initial(seed: number | null = 1, scored = seed !== null, maze = scored) {
  return {
    seed,
    scored,
    score: 0,
    chain: 0,
    maxChain: 0,
    chainUntil: 0,
    rewards: [] as Reward[],
    kills: 0,
    gates: 0,
    nearMisses: 0,
    risk: false,
    gateTime: -10,
    rings: scored
      ? [
          { x: 0, y: 3.5, z: 57 },
          { x: 6, y: 1, z: 110 },
        ]
      : ([] as Point[]),
    charge: CELLS,
    cooldown: 0,
    shot: null as Discharge | null,
    breach: -10,
    t: 0,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    speed: scored ? 21 : 0,
    integrity: 100,
    impact: 0,
    route: freshRoute(maze ? seed : null),
    blasts: [] as Blast[],
    scars: [] as Blast[],
    items:
      seed !== null
        ? [
            { kind: 'floor', x: -3, y: 1, z: 61 } as Item,
            { ...hunter(seed, 0, 127, scored), wall: maze } as Item,
          ]
        : ([
            { kind: 'floor', x: -3, y: 1, z: 78 },
            { kind: 'crawler', x: 1.5, y: 0, z: 116 },
          ] as Item[]),
    history: [] as [number, number][],
  }
}
function blast(s: State, kind: Blast['kind'], p: Point) {
  const { x, y, z } = p
  const event = { x, y, z, kind, time: s.t, frame: pose(s.route, z) }
  s.blasts.push(event)
  if (kind === 'wall' || kind === 'roof') s.scars.push(event)
}
export const shakeAmount = (s: State) => Math.max(0, s.impact - (s.scored ? 0.37 : 1))
export const multiplier = (s: State) => Math.min(5, 1 + Math.floor(s.chain / 2)) * (s.risk ? 2 : 1)
export const riskSide = (s: State): Side => (s.route.serial % 2 === 0 ? 1 : -1)
function award(s: State, label: string, base: number, chain = true) {
  if (!s.scored) return
  if (chain) {
    s.chain++
    s.maxChain = Math.max(s.chain, s.maxChain)
    s.chainUntil = s.t + CHAIN_TIME
  }
  const points = base * multiplier(s)
  s.score += points
  s.rewards = [...s.rewards.slice(-2), { label, points, time: s.t }]
}
function nextPassage(s: State, side: Side, risk: boolean) {
  const b = s.route.bend!
  if (s.route.serial % 5 === 0) award(s, 'Checkpoint', 1000, false)
  s.risk = risk
  if (!risk) {
    s.integrity = Math.min(100, s.integrity + 20)
    s.charge = CELLS
  }
  award(s, risk ? 'Infested sector' : 'Resupplied', 100, false)
  if (b.maze) {
    for (const p of s.items) {
      if (b.drop) {
        p.z += DROP_EXTENSION
        if (p.spawn !== undefined) p.spawn += DROP_EXTENSION
      }
      if (p.hunter)
        p.wall = b.drop || randomAt(s.seed!, s.route.serial * 10 + (p === s.items[0] ? 7 : 8)) > 0.34
      else if (!b.drop && randomAt(s.seed!, s.route.serial * 10 + 9) < 0.67) {
        p.kind = 'ceiling'
        p.collapse = true
        p.x = 0
        p.y = 10
      }
    }
  }
  const offset = side * (s.route.serial % 2 === 0 ? -1 : 1)
  const wreck = s.items.find((p) => !p.hunter)
  const through = (p: Item): Point => {
    const a = mountAngle[p.kind as Wreck]
    if (p.collapse) return { z: p.z - 3, x: 0, y: -5 }
    return { z: p.z - 3, x: p.x + Math.sin(a) * 4.2, y: p.y + Math.cos(a) * 4.2 }
  }
  const start = b.start + (b.drop ? DROP_EXTENSION : 0)
  s.rings = [
    wreck === s.items[0] ? through(wreck) : { z: start + 98, x: -6 * offset, y: 1 },
    wreck === s.items[1] ? through(wreck) : { z: start + 168, x: 6 * offset, y: -2 },
  ]
  if (b.drop) {
    s.items.unshift({ kind: 'ceiling', x: 0, y: 10, z: b.start + 94, collapse: true })
    s.rings.unshift(
      { z: b.start + 91, x: 0, y: -5 },
      { z: b.start + 162, x: 5 * side, y: 0 },
      { z: b.start + 221, x: -4 * side, y: 1 },
      { z: b.start + EXIT + 8, x: 3 * side, y: 1 },
    )
  }
  s.rings.unshift({ z: b.start + 47, x: 0, y: b.drop ? -3 : side * 3.5 })
}
export const altitude = (s: State) => {
  const f = pose(s.route, s.z)
  return Math.round(120 + f.height + s.y * Math.cos(f.pitch))
}
export const limitX = (s: State) => (s.route.bend ? widthAt(s.z - s.route.bend.start) - 2.7 : 13.3)
export function targetInRange(s: State) {
  const obj = s.items[0]
  if (
    !obj ||
    ((obj.wall || obj.collapse) && obj.opened === undefined) ||
    obj.z < s.z ||
    obj.z - s.z > PULSE_RANGE
  )
    return
  // Don't fire through the inside wall of a bend.
  if (Math.abs(pose(s.route, obj.z).heading - pose(s.route, s.z).heading) > 0.89) return
  if (Math.abs(pose(s.route, obj.z).pitch - pose(s.route, s.z).pitch) > 0.81) return
  if (s.scored && !blocked(obj, s.x, s.y, obj.hunter ? 1.25 : 1.8)) return
  return obj
}
export function threat(s: State) {
  return s.items.find((p) => p.hunter && p.hunter.phase !== 'dormant')
}
function hunt(s: State, p: Item, h: Hunter) {
  const range = p.z - s.z
  if (range > (p.wall ? 70 : 96)) return
  if (p.wall && p.opened === undefined) {
    p.opened = s.t
    h.strikeRange -= 11
    blast(s, 'wall', { x: h.side * 13.6, y: 1, z: p.z })
  }
  if (h.phase === 'dormant') {
    h.phase = 'stalking'
    h.since = s.t
  }
  const elapsed = s.t - h.since
  if (h.phase === 'stalking') {
    const sway = Math.sin(elapsed * 2.8 + h.pattern)
    const approach = p.wall ? 70 : 96
    const close = smooth((approach - range) / (approach - h.strikeRange))
    // A ceiling drop, a crossing feint, or a low wall pursuit.
    if (h.pattern === 0) {
      p.x = h.side * 2 + sway * 3
      p.y = 8 - close ** 3 * 6
    } else if (h.pattern === 1) {
      p.x = h.side * (9 - 16 * smooth(close * 2) + 10 * smooth((close - 0.65) / 0.35))
      p.y = 3 + sway * 3
    } else {
      p.x = h.side * (9 - 4 * close)
      p.y = 3 - close * 9
    }
    if (range <= h.strikeRange || elapsed > h.patience) {
      h.phase = 'coiling'
      h.since = s.t
      h.aimX = clamp(s.x + s.vx * 0.17, -8.5, 8.5)
      h.aimY = clamp(s.y + s.vy * 0.17, -6.3, 6.3)
      h.perchX = p.x
      h.perchY = p.y
    }
  } else if (h.phase === 'coiling') {
    if (elapsed >= h.delay) {
      h.phase = 'lunging'
      h.since = s.t
    }
  } else {
    // The attack is committed. The pilot can now dodge its last known aim point.
    const f = smooth(elapsed / (s.scored ? 0.24 : 0.32))
    p.x = h.perchX + (h.aimX - h.perchX) * f
    p.y = h.perchY + (h.aimY - h.perchY) * f
    p.z -= STEP * (17 + Math.min(42, elapsed * 86))
  }
  if (p.wall && p.opened !== undefined && h.phase !== 'lunging') {
    const f = smooth((s.t - p.opened) / 0.37)
    if (h.phase === 'coiling') {
      p.x = h.perchX
      p.y = h.perchY
    }
    p.x = h.side * 15 * (1 - f) + p.x * f
    p.y = 1 + (p.y - 1) * f
  }
}
function collapse(s: State, p: Item) {
  if (p.z - s.z > 55) return
  if (p.opened === undefined) {
    p.opened = s.t
    blast(s, 'roof', { x: p.x, y: 11, z: p.z })
  }
  const t = Math.min(1, (s.t - p.opened) / 0.58)
  p.y = 10 - 11.5 * t * t
}
function pulse(s: State, fire: boolean) {
  s.cooldown = Math.max(0, s.cooldown - STEP)
  s.charge = Math.min(CELLS, s.charge + STEP * (s.scored ? 0.78 : 0.88))
  if (s.shot && s.t - s.shot.time > 0.76) s.shot = null
  if (!fire || s.cooldown > 0 || s.charge < 1) return
  const target = targetInRange(s)
  s.cooldown = s.scored ? 0.25 : 0.36
  s.charge--
  const counter = s.scored && target?.hunter?.phase === 'lunging'
  const destroyed = counter || target?.hitAt !== undefined
  const point = target ?? { x: s.x, y: s.y, z: Math.min(s.route.next, s.z + PULSE_RANGE) }
  s.shot = { time: s.t, x: point.x, y: point.y, z: point.z, hit: !!target, destroyed }
  if (!target) return
  if (destroyed) {
    s.items.shift()
    blast(s, 'explosion', target)
    if (target.hunter) s.kills++
    if (counter) award(s, 'Countershot', 500)
    else if (target.hunter) award(s, 'Crawler down', 300)
    else award(s, target.collapse ? 'Collapse cleared' : 'Wreck cleared', 100)
  } else target.hitAt = s.t
}
export function advance(s: State, c: Control) {
  if (s.integrity <= 0) return
  s.t += STEP
  s.scars = s.scars.filter((p) => p.z > s.z - 30)
  s.blasts = s.blasts.filter((p) => s.t - p.time < 2.25)
  s.impact = Math.max(0, s.impact - STEP)
  const prev = s.z,
    route = s.route
  const legacy = s.seed === null
  const ramp = Math.min(10, route.serial * 1.25)
  const cruise = s.scored ? CRUISE + ramp : legacy ? 15 : 24
  const thrust = s.scored ? THRUST + ramp : legacy ? 27 : 42
  const target = c.thrust > 0 ? thrust : c.thrust < 0 ? 0 : cruise
  s.speed +=
    (target - s.speed) *
    (s.scored
      ? c.thrust < 0
        ? 0.112
        : 0.06
      : legacy
        ? c.thrust < 0
          ? 0.058
          : 0.022
        : c.thrust < 0
          ? 0.079
          : 0.032)
  if (s.speed < 0.02) s.speed = 0
  s.z += s.speed * STEP
  const old = pose(route, prev)
  if (route.bend?.drop && prev < route.bend.start + EXIT && s.z >= route.bend.start + EXIT)
    award(s, 'Level ' + levelAt(route, s.z), 250, false)
  const remaining = route.next - s.z
  let chosen: Side | 0 = 0
  if (s.scored) {
    s.rewards = s.rewards.filter((r) => s.t - r.time < 1.14)
    if (s.t >= s.chainUntil) s.chain = 0
    const metres = Math.floor(s.z) - Math.floor(prev)
    s.score += metres * (s.speed >= cruise + 9 ? 2 : 1) * (s.risk ? 2 : 1)
    // Allow free steering through the last hazard, then align only on final approach.
    if (remaining <= SELECT_AT && remaining > COMMIT_AT && Math.abs(c.x) > 0.15)
      route.choice = c.x < 0 ? -1 : 1
    if (remaining <= COMMIT_AT) chosen = route.choice ||= s.x < 0 ? -1 : 1
  } else chosen = choose(route, s.z, s.x, c.x)
  const dist = route.bend ? s.z - route.bend.start : Infinity
  const guideSpeed = s.scored ? 74 : legacy ? 29 : 50
  const guide = chosen
    ? clamp((chosen * LANE - s.x) * (s.scored ? 13 : remaining < LOCK ? 9 : 4), -guideSpeed, guideSpeed)
    : 0
  s.vx +=
    ((chosen ? guide : dist < 12 ? 0 : c.x * (s.scored ? 23 : legacy ? 12 : 16)) - s.vx) *
    (s.scored ? (chosen ? 0.34 : 0.18) : chosen ? 0.21 : legacy ? 0.088 : 0.12)
  s.x += s.vx * STEP
  if (!route.bend) s.x += (old.east - pose(route, s.z).east) * 0.22
  if (remaining <= 0) {
    const highRisk = riskSide(s)
    const side = enter(route, s.x)
    s.x -= side * LANE
    s.vx = 0
    const risk = s.scored && side === highRisk
    s.items =
      s.seed === null
        ? leg(route.bend!, route.serial)
        : encounter(s.seed, route.bend!, route.serial, s.scored, risk)
    if (s.scored) nextPassage(s, side, risk)
  }
  s.vy += (c.y * (s.scored ? 17 : legacy ? 10 : 13) - s.vy) * (s.scored ? 0.155 : legacy ? 0.085 : 0.11)
  // Steering stays in the tunnel cross section, even while world altitude drops.
  s.y += s.vy * STEP + (route.bend?.maze ? 0 : (old.height - pose(route, s.z).height) * 0.28)
  const impact = (damage: number) => {
    if (s.impact > 0) return
    s.integrity = Math.max(0, s.integrity - Math.round(damage))
    s.impact = s.scored ? 0.82 : 1.45
    if (s.scored) {
      s.chain = s.chainUntil = 0
      s.rewards = [{ label: 'Hull damage', time: s.t, points: 0 }]
    }
    s.speed *= s.scored ? 0.68 : 0.43
  }
  // Keep the ship inside the rounded shoulders of the conduit.
  const maxY = 8.7 - Math.max(0, Math.abs(s.x) / limitX(s) - 0.56) * 7
  if (Math.abs(s.x) > limitX(s)) {
    impact(7 + Math.abs(s.vx) * 0.9)
    s.x = Math.sign(s.x) * (limitX(s) - 0.52)
    s.vx *= -0.55
  }
  if (Math.abs(s.y) > maxY) {
    impact(8 + Math.abs(s.vy) * 0.9)
    s.y = Math.sign(s.y) * (maxY - 0.56)
    s.vy *= -0.55
  }
  if (!legacy) {
    for (const p of s.items) {
      if (p.hunter) hunt(s, p, p.hunter)
      if (p.collapse) collapse(s, p)
    }
    s.items.sort((a, b) => a.z - b.z)
    if (s.scored) {
      while (s.rings.length && s.rings[0].z <= s.z) {
        const ring = s.rings.shift()!
        if (Math.hypot(s.x - ring.x, s.y - ring.y) <= GATE_RADIUS) {
          s.gates++
          s.gateTime = s.t
          s.charge = Math.min(CELLS, s.charge + 1)
          award(s, 'Energy gate', 150)
        }
      }
    }
    pulse(s, !!c.fire)
  }
  s.items = s.items.filter((p) => {
    if (p.z > s.z) return true
    if (blocked(p, s.x, s.y)) {
      if (p.hunter) s.breach = s.t
      if (s.scored) blast(s, 'crash', s)
      impact(
        s.scored
          ? (p.hunter ? 22 : 12) + s.speed * 0.34
          : legacy
            ? 16 + s.speed * 1.2
            : (p.hunter ? 27 : 15) + s.speed * 0.67,
      )
    } else if (s.scored) {
      if (blocked(p, s.x, s.y, 2.35)) {
        s.nearMisses++
        award(s, 'Near miss', 225)
      } else if (p.hunter) award(s, 'Evaded', 125)
    }
    return false
  })
  if (!s.history.length || s.z - s.history.at(-1)![0] > 2) {
    s.history.push([s.z, altitude(s)])
    if (s.history.length > 100) s.history.shift()
  }
}
export type Run = {
  maze?: boolean
  score?: number
  gates?: number
  kills?: number
  nearMisses?: number
  maxChain?: number
  seed?: number
  id: number
  pilot: Pilot
  meters: number
  turns: number
  ticks: number
  inputs: number[][]
  integrity: number
}
export function record(inputs: number[][], tick: number, c: Control) {
  const prev = inputs.at(-1)
  if (
    !prev ||
    c.x !== prev[1] ||
    c.y !== prev[2] ||
    c.thrust !== prev[3] ||
    Number(!!c.fire) !== prev[4]
  )
    inputs.push([tick, c.x, c.y, c.thrust, Number(!!c.fire)])
}
export const unpack = (v: number[]): Control => ({ x: v[1], y: v[2], thrust: v[3], fire: !!v[4] })
