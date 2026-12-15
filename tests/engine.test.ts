import test from 'node:test'
import assert from 'node:assert/strict'
import { advance, initial, neutral, record, unpack, blocked, multiplier, type Item } from '../src/engine'
import {
  FIRST,
  ARC,
  SPACING,
  pose,
  DROP_EXTENSION,
  LEVEL_HEIGHT,
  DIVE,
  ELBOW,
  SHAFT,
  EXIT,
  levelAt,
  drops,
  type Side,
} from '../src/route'

test('velocity settles at cruise and brake brings the craft to a hover', () => {
  const s = initial()
  s.items = []
  for (let n = 0; n < 120; n++) advance(s, neutral())
  assert.ok(s.speed > 39 && s.speed < 40)
  s.items = []
  for (let n = 0; n < 55; n++) advance(s, { ...neutral(), thrust: 1 })
  assert.ok(s.speed > 61 && s.speed < 62)
  for (let n = 0; n < 150; n++) advance(s, { ...neutral(), thrust: -1 })
  assert.equal(s.speed, 0)
  const { x, y, z } = s
  for (let n = 0; n < 15; n++) advance(s, { x: 1, y: 1, thrust: -1 })
  assert.equal(s.z, z)
  assert.ok(s.x > x && s.y > y)
})
test('wreck collisions match the surface, cables require lateral clearance', () => {
  function check(kind: Item['kind'], x: number, y: number) {
    return blocked({ kind, x: 0, y: 0, z: 77 }, x, y)
  }
  assert.equal(check('crawler', 0, 7), true)
  assert.equal(check('crawler', 7, 1), false)
  assert.equal(check('floor', 0, 3), false)
  assert.equal(check('floor', 0, -2), true)
  assert.equal(check('ceiling', 0, -3), false)
  assert.equal(check('ceiling', 0, 2), true)
  assert.equal(check('rightWall', 5, 0), true)
  assert.equal(check('leftWall', 5, 0), false)
})
test('faster impacts cause more damage', () => {
  function hit(speed: number) {
    const s = initial()
    s.items = [{ kind: 'crawler', z: 0.01, x: 0, y: 0 }]
    s.speed = speed
    advance(s, neutral())
    return s.integrity
  }
  assert.ok(hit(7) > hit(26))
})
function flight(side: Side) {
  const s = initial()
  while (s.z < FIRST + ARC) {
    advance(s, { ...neutral(), x: s.z > 125 && s.z < 132 ? side : 0 })
    assert.ok(s.integrity > 0)
  }
  return s
}
test('left and right lead into different quarter turns', () => {
  const left = flight(-1),
    right = flight(1)
  const l = pose(left.route, left.z),
    r = pose(right.route, right.z)
  assert.equal(l.heading, -Math.PI / 2)
  assert.equal(r.heading, Math.PI / 2)
  assert.ok(r.east - l.east > 100)
  assert.ok(l.height > r.height)
  assert.notDeepEqual(left.items, right.items)
})
test('only hazards on the chosen leg remain active', () => {
  const s = initial()
  let dropped = 0
  while (s.route.serial < 100) {
    const previous = s.route.serial
    s.integrity = 100
    advance(s, { ...neutral(), thrust: 1 })
    if (s.route.serial !== previous && s.route.bend?.drop) dropped++
    assert.ok(s.items.length <= 3)
    assert.ok(s.scars.length <= 3 && s.blasts.length <= 8)
    assert.ok(s.rings.every((p) => p.z > s.z && p.z < s.route.next))
    assert.ok(s.items.every((i) => i.z > s.z && i.z < s.route.next))
  }
  assert.equal(s.route.serial, 100)
  assert.equal(s.route.next, FIRST + SPACING * 100 + DROP_EXTENSION * dropped)
  assert.ok(s.history.length <= 100)
})
test('recording control changes reproduces full flight and route', () => {
  const s = initial(5173),
    inputs: number[][] = []
  let ticks = 0
  while (s.integrity > 0 && ticks < 5000) {
    const c = {
      x: ticks > 400 && ticks < 440 ? -1 : 0,
      y: ticks > 77 && ticks < 110 ? 1 : 0,
      thrust: ticks > 100 ? 1 : 0,
      fire: ticks < 30,
    }
    record(inputs, ticks++, c)
    advance(s, c)
  }
  assert.ok(s.route.serial > 0)
  assert.equal(s.integrity, 0)
  const replay = initial(s.seed)
  let index = 0
  for (let n = 0; n < ticks; n++) {
    if (inputs[index + 1]?.[0] === n) index++
    advance(replay, unpack(inputs[index]))
  }
  assert.deepEqual(replay, s)
})

test('new flights vary tactics, but one seed repeats the same hunt', () => {
  const variants = new Set()
  for (let i = 0; i < 32; i++) {
    const h = initial(i).items[1].hunter!
    variants.add(h.pattern)
    assert.deepEqual(initial(i).items[1].hunter, h)
  }
  assert.equal(variants.size, 3)
})
test('a lunge is committed to the previous position and can be dodged at full thrust', () => {
  for (let seed = 0; seed < 32; seed++) {
    const s = initial(seed)
    s.items.shift()
    const c = { ...neutral(), thrust: 1 }
    for (let n = 0; n < 250 && s.items[0]?.hunter?.phase !== 'coiling'; n++) advance(s, c)
    assert.equal(s.items[0].hunter?.phase, 'coiling')
    const dodge = structuredClone(s)
    for (let n = 0; n < 140 && s.items.length; n++) {
      advance(s, c)
      advance(dodge, { ...c, x: n < 29 ? 1 : 0 })
    }
    assert.ok(s.breach > 0)
    assert.equal(dodge.breach, -10)
    assert.equal(dodge.integrity, 100)
  }
})
test('pre-score replay twin pulse consumes cells, respects cooldown, clears both hazards and recharges', () => {
  const s = initial(12, false)
  const fire = { ...neutral(), fire: true }
  advance(s, fire)
  assert.equal(s.charge, 2)
  assert.equal(s.shot?.hit, true)
  const first = s.shot?.time
  for (let i = 0; i < 20; i++) advance(s, fire)
  assert.equal(s.shot?.time, first)
  for (let i = 0; i < 3; i++) advance(s, fire)
  assert.ok(s.shot?.destroyed)
  assert.equal(s.items.length, 1)
  while (s.z < 55) advance(s, neutral())
  for (let i = 0; i < 25; i++) advance(s, fire)
  assert.ok(s.shot?.destroyed)
  assert.equal(s.items.length, 0)
  for (let i = 0; i < 185; i++) advance(s, { ...neutral(), thrust: -1 })
  assert.equal(s.charge, 3)
  assert.equal(s.integrity, 100)
})
test('unseeded logs use the original cruise speed, cables and recording format', () => {
  const s = initial(null)
  for (let i = 0; i < 150; i++) advance(s, unpack([0, 0, 0, 0]))
  assert.ok(s.speed > 14 && s.speed < 15)
  assert.equal(s.items[0].z, 78)
  assert.equal(s.items[1].hunter, undefined)
})
test('gates restore cells and stack a timed multiplier that damage cancels', () => {
  const s = initial(1)
  s.charge = 0
  s.items = []
  s.rings = [
    { x: 0, y: 0, z: 1 },
    { x: 0, y: 0, z: 5 },
  ]
  for (let i = 0; i < 15; i++) advance(s, neutral())
  assert.equal(s.gates, 2)
  assert.ok(s.charge >= 2)
  assert.equal(s.score, Math.floor(s.z) + 450)
  assert.equal(multiplier(s), 2)
  const idle = structuredClone(s)
  for (let i = 0; i < 260; i++) advance(idle, { ...neutral(), thrust: -1 })
  assert.equal(multiplier(idle), 1)
  const score = idle.score
  for (let i = 0; i < 100; i++) advance(idle, { ...neutral(), thrust: -1 })
  assert.equal(idle.score, score)
  s.items = [{ kind: 'floor', x: s.x, y: s.y, z: s.z + 0.1 }]
  advance(s, neutral())
  assert.equal(s.chain, 0)
  assert.equal(s.integrity < 100, true)
})
test('resupply repairs and restores cells, infested adds a second crawler and doubles points', () => {
  for (const side of [-1, 1]) {
    const s = initial(9)
    s.items = []
    s.rings = []
    s.charge = 0
    s.integrity = 62
    s.z = FIRST - 48
    s.speed = 62
    for (let i = 0; i < 50 && s.route.serial === 0; i++) advance(s, { x: side, y: 0, thrust: 1 })
    assert.equal(s.route.bend?.side, side)
    assert.equal(s.risk, side === 1)
    assert.equal(s.items.filter((p) => p.hunter).length, side === 1 ? 2 : 1)
    assert.equal(s.integrity, side === 1 ? 62 : 82)
    assert.equal(multiplier(s), side === 1 ? 2 : 1)
    if (side === -1) assert.equal(s.charge, 3)
    assert.ok(Math.abs(s.x) < 1)
  }
})
test('a shot outside the lock misses and a timed counter destroys a fresh crawler', () => {
  const s = initial(82)
  s.items.shift()
  const fire = { ...neutral(), fire: true }
  advance(s, fire)
  assert.equal(s.shot?.hit, false)
  for (let i = 0; i < 320 && s.items[0]?.hunter?.phase !== 'lunging'; i++) advance(s, neutral())
  for (let i = 0; i < 12; i++) advance(s, neutral())
  advance(s, fire)
  assert.equal(s.kills, 1)
  assert.equal(s.shot?.destroyed, true)
  assert.equal(s.rewards.at(-1)?.label, 'Countershot')
})
test('two pulses clear a wreck and a near miss pays more', () => {
  const s = initial(1)
  const evade = structuredClone(s)
  evade.y = 4.7
  for (let i = 0; i < 120; i++) {
    advance(s, { ...neutral(), fire: i < 23 })
    advance(evade, neutral())
  }
  assert.equal(s.items.length, 1)
  assert.ok(s.rewards.find((e) => e.label === 'Wreck cleared') || s.score >= s.z + 99)
  assert.equal(evade.nearMisses, 1)
  assert.ok(evade.score > s.score)
})
test('shaft goes straight down for its full vertical span and levels out at the next floor', () => {
  for (const side of [-1, 1] as const) {
    const s = flight(side)
    const a = pose(s.route, FIRST + DIVE + ELBOW)
    const b = pose(s.route, FIRST + DIVE + ELBOW + SHAFT)
    assert.equal(a.pitch, -Math.PI / 2)
    assert.equal(a.north, b.north)
    assert.equal(a.east, b.east)
    assert.ok(Math.abs(a.height - b.height - SHAFT) < 1e-8)
    const out = pose(s.route, FIRST + EXIT)
    assert.equal(out.pitch, 0)
    assert.ok(Math.abs(s.route.bend!.origin.height - out.height - LEVEL_HEIGHT) < 1e-8)
    assert.equal(levelAt(s.route, FIRST + EXIT), 2)
    assert.notEqual(drops(s.route, -1), drops(s.route, 1))
    for (let z = FIRST + DIVE; z < FIRST + EXIT; z++) {
      const f = pose(s.route, z),
        g = pose(s.route, z + 1)
      assert.ok(
        Math.abs(Math.hypot(g.east - f.east, g.north - f.north, g.height - f.height) - 1) < 0.001,
      )
    }
  }
})
test('falling roof can be ducked under, hit or destroyed and the dive preserves steering', () => {
  const s = flight(-1)
  s.impact = 0
  assert.ok(s.scars.some((e) => e.kind === 'roof'))
  assert.equal(s.items[0].collapse, true)
  const low = structuredClone(s),
    clear = structuredClone(s)
  low.y = -5
  clear.charge = 3
  for (const a of [s, low, clear]) a.integrity = 100
  for (let i = 0; i < 45; i++) {
    advance(s, neutral())
    advance(low, neutral())
    advance(clear, { ...neutral(), fire: true })
  }
  assert.equal(low.integrity, 100)
  assert.equal(clear.integrity, 100)
  assert.ok(s.integrity < 100)
  assert.ok(clear.blasts.some((e) => e.kind === 'explosion'))
  while (low.z < FIRST + EXIT && low.integrity > 0) advance(low, { ...neutral(), thrust: 1 })
  assert.equal(low.integrity, 100)
  assert.ok(Math.abs(low.y + 5) < 0.01)
})
test('wall rupture occurs once before the attack and expires when left behind', () => {
  const s = initial(29)
  s.items.shift()
  while (s.z < 58) advance(s, neutral())
  assert.equal(s.scars.length, 1)
  assert.equal(s.blasts[0].kind, 'wall')
  assert.ok(Math.abs(s.items[0].x) > 11)
  while (s.z < 170) advance(s, neutral())
  assert.equal(s.scars.length, 0)
})
test('older scored recordings keep their original spacing and encounters', () => {
  const s = initial(91, true, false)
  while (s.z < FIRST + 20) advance(s, neutral())
  assert.equal(s.route.next, FIRST + SPACING)
  assert.equal(s.route.bend?.drop, false)
  assert.equal(s.items.length, 2)
})
