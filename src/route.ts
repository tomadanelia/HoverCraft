// z is distance flown along the route. The horizontal world plane is (east, north).
// Only the last bend and the next opening need to exist at the same time.
export type Side = -1 | 1
export type Frame = { east: number; north: number; heading: number; height: number; pitch: number }
export type Bend = { start: number; side: Side; origin: Frame; drop: boolean; maze: boolean }
export type Route = {
  next: number
  choice: Side | 0
  bend: Bend | null
  serial: number
  mazeSeed: number | null
  levels: number
}
export const FIRST = 175,
  SPACING = 250,
  ARC = 75,
  LANE = 8.5,
  LOCK = 18
export const SLICE = SPACING / 30
export const freshRoute = (mazeSeed: number | null = null): Route => ({
  next: FIRST,
  choice: 0,
  bend: null,
  serial: 0,
  mazeSeed,
  levels: 0,
})
export const DIVE = 100,
  ELBOW = 50,
  SHAFT = 75,
  EXTRA = 2 * ELBOW + SHAFT,
  EXIT = DIVE + EXTRA,
  DROP_EXTENSION = EXTRA + 75
const QUARTER = Math.PI / 2,
  RADIUS = ELBOW / QUARTER
export const LEVEL_HEIGHT = 2 * RADIUS + SHAFT
export function drops(r: Route, side: Side) {
  if (r.mazeSeed === null) return false
  if (r.serial === 0) return true
  const n = Math.imul(r.mazeSeed + r.serial, 0x45d9f3b)
  return side === ((n ^ (n >>> 11)) & 1 ? 1 : -1)
}
export function levelAt(r: Route, z: number) {
  return 1 + r.levels + (r.bend?.drop && z >= r.bend.start + EXIT ? 1 : 0)
}
// Arc length maps to a quarter circle, a straight vertical shaft and an exit elbow.
export function descent(distance: number) {
  const u = Math.max(0, distance)
  if (u < ELBOW) {
    const a = u / RADIUS
    return { run: RADIUS * Math.sin(a), fall: RADIUS * (1 - Math.cos(a)), pitch: -a }
  }
  if (u < ELBOW + SHAFT) return { run: RADIUS, fall: RADIUS + u - ELBOW, pitch: -QUARTER }
  if (u < EXTRA) {
    const a = (u - ELBOW - SHAFT) / RADIUS
    return {
      run: RADIUS * (2 - Math.cos(a)),
      fall: RADIUS + SHAFT + RADIUS * Math.sin(a),
      pitch: a - QUARTER,
    }
  }
  return { run: 2 * RADIUS + u - EXTRA, fall: LEVEL_HEIGHT, pitch: 0 }
}
export const smooth = (x: number) => {
  const t = Math.max(0, Math.min(1, x))
  return t * t * (3 - 2 * t)
}
export const widthAt = (distance: number) => 7.5 + 8.5 * smooth(distance / 58)
export const lead = (z: number) => Math.min(69, 57 + z * 0.01)
export function baseHeight(z: number) {
  return (
    11 * Math.sin(z / 85) -
    8 * Math.sin(z / 150) +
    7 * Math.sin(z / 190) +
    Math.max(0, Math.min(1, (z - 500) / 200)) * 8 * Math.sin((z - 500) / 43)
  )
}
export function straight(z: number): Frame {
  return {
    east: 11 * Math.sin(z / 117) - 5 * Math.sin(z / 62),
    north: z,
    heading: 0,
    pitch: 0,
    height: baseHeight(z),
  }
}
export function branch(start: number, side: Side, origin: Frame, r: Route): Bend {
  return { start, side, origin, drop: drops(r, side), maze: r.mazeSeed !== null }
}
// The inner wall runs on a smaller radius than the outer wall. Both branches
// share the same fork plane, then turn through a quarter circle in opposite directions.
export function follow(b: Bend, z: number): Frame {
  const d = Math.max(0, z - b.start)
  const radius = ARC / (Math.PI / 2)
  const angle = Math.min(d, ARC) / radius
  const { origin: o, side } = b
  const shaft = b.drop && d >= DIVE ? descent(d - DIVE) : null
  const length = shaft ? DIVE + shaft.run : d
  const lateral = side * (LANE + radius * (1 - Math.cos(angle)) + Math.max(0, length - ARC))
  const forward = radius * Math.sin(angle)
  const sn = Math.sin(o.heading),
    cs = Math.cos(o.heading)
  return {
    east: o.east + cs * lateral + sn * forward,
    north: o.north - sn * lateral + cs * forward,
    heading: o.heading + side * angle,
    pitch: shaft?.pitch ?? 0,
    height: b.maze
      ? o.height -
        (shaft ? shaft.fall : side * 6 * Math.sin((Math.PI * d) / (b.drop ? DIVE : SPACING)) ** 2)
      : baseHeight(z) - side * 10 * Math.sin(Math.PI * Math.min(1, d / SPACING)) ** 2,
  }
}
export function pose(route: Route, z: number): Frame {
  if (!route.bend) return straight(z)
  if (z >= route.bend.start) return follow(route.bend, z)
  // Only the short straight immediately behind the junction is still visible.
  if (route.serial === 1) return straight(z)
  const { origin: o, start } = route.bend
  return {
    ...o,
    east: o.east + (z - start) * Math.sin(o.heading),
    north: o.north + (z - start) * Math.cos(o.heading),
    height: route.bend.maze ? o.height : baseHeight(z),
  }
}
export function entrance(route: Route): Frame {
  return pose(route, route.next)
}
export function bank(route: Route, z: number) {
  if (!route.bend) return 0
  const d = z - route.bend.start
  return route.bend.side * smooth(d / 17) * smooth((ARC - d) / 18)
}
export function lane(route: Route, x: number): Side {
  return route.choice || (x < 0 ? -1 : 1)
}
export function choose(route: Route, z: number, x: number, input: number): Side | 0 {
  const remain = route.next - z
  if (remain > lead(z)) return 0
  if (remain > LOCK && Math.abs(input) > 0.15) route.choice = input > 0 ? 1 : -1
  if (remain <= LOCK && !route.choice) route.choice = lane(route, x)
  return route.choice
}
export function enter(route: Route, x: number): Side {
  const side = lane(route, x)
  if (route.bend?.drop) route.levels++
  route.bend = branch(route.next, side, entrance(route), route)
  route.next += SPACING + (route.bend.drop ? DROP_EXTENSION : 0)
  route.serial++
  route.choice = 0
  return side
}
