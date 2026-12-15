// z is distance flown along the route. The horizontal world plane is (east, north).
// Only the last bend and the next opening need to exist at the same time.
export type Side = -1 | 1
export type Frame = { east: number; north: number; heading: number; height: number }
export type Bend = { start: number; side: Side; origin: Frame }
export type Route = {
  next: number
  choice: Side | 0
  bend: Bend | null
  serial: number
}
export const FIRST = 175,
  SPACING = 250,
  ARC = 75,
  LANE = 8.5,
  LOCK = 18
export const SLICE = SPACING / 30
export const freshRoute = (): Route => ({ next: FIRST, choice: 0, bend: null, serial: 0 })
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
    height: baseHeight(z),
  }
}
export function branch(start: number, side: Side, origin: Frame): Bend {
  return { start, side, origin }
}
// The inner wall runs on a smaller radius than the outer wall. Both branches
// share the same fork plane, then turn through a quarter circle in opposite directions.
export function follow(b: Bend, z: number): Frame {
  const d = Math.max(0, z - b.start)
  const radius = ARC / (Math.PI / 2)
  const angle = Math.min(d, ARC) / radius
  const { origin: o, side } = b
  const lateral = side * (LANE + radius * (1 - Math.cos(angle)) + Math.max(0, d - ARC))
  const forward = radius * Math.sin(angle)
  const sn = Math.sin(o.heading),
    cs = Math.cos(o.heading)
  return {
    east: o.east + cs * lateral + sn * forward,
    north: o.north - sn * lateral + cs * forward,
    heading: o.heading + side * angle,
    height: baseHeight(z) - side * 10 * Math.sin(Math.PI * Math.min(1, d / SPACING)) ** 2,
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
    height: baseHeight(z),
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
  route.bend = branch(route.next, side, entrance(route))
  route.next += SPACING
  route.serial++
  route.choice = 0
  return side
}
