import { Application, Graphics } from 'pixi.js'
import { shakeAmount, altitude, limitX, type State } from './engine'
import { bank, pose } from './route'
export async function instruments(node: HTMLDivElement) {
  const app = new Application()
  await app.init({
    width: innerWidth,
    height: innerHeight,
    preference: 'canvas',
    autoStart: false,
    backgroundAlpha: 0,
  })
  const g = new Graphics()
  app.stage.addChild(g)
  node.appendChild(app.canvas)
  const line = (
    x: number,
    y: number,
    X: number,
    Y: number,
    opacity = 0.52,
    color = 0xcaecff,
    width = 1,
  ) => {
    g.moveTo(x, y).lineTo(X, Y).stroke({ color, alpha: opacity, width })
  }
  return {
    destroy() {
      app.destroy(true, { children: true })
    },
    draw(
      s: State,
      w: number,
      h: number,
      mark: { x: number; y: number; distance: number; hit: boolean; bot: boolean } | null,
    ) {
      if (app.screen.width !== w || app.screen.height !== h) app.renderer.resize(w, h)
      g.clear()
      const x = w / 2,
        y = h * 0.5,
        unit = Math.min(h / 800, w / 850)
      const heading = (pose(s.route, s.z).heading * 180) / Math.PI
      const margin = Math.min(147, w * 0.2)
      for (let i = -9; i <= 9; i++) {
        const mark = Math.floor(heading / 5) + i
        const dx = ((mark * 5 - heading) / 45) * margin
        line(
          x + dx,
          h * 0.076,
          x + dx,
          h * 0.076 + (mark % 3 === 0 ? 10 : 4),
          0.58 * (1 - Math.abs(dx) / margin),
        )
      }
      line(x, h * 0.076 - 7, x, h * 0.076 + 11, 0.93, 0xb3eaff, 1.6)
      for (const sign of [-1, 1]) {
        const edge = x + sign * w * 0.443
        const level = sign < 0 ? s.speed * 3.6 : altitude(s)
        const warning = sign * s.x > limitX(s) * 0.78
        for (let i = -6; i <= 6; i++) {
          const n = Math.floor(level / 2) + i
          const v = y + (level - n * 2) * Math.min(10, h * 0.011)
          line(
            edge,
            v,
            edge - sign * (n % 5 === 0 ? 16 : 7),
            v,
            0.5 * (1 - Math.abs(i) / 8),
            warning ? 0xffab76 : 0xcaecff,
          )
        }
        line(edge + sign * 4, y, edge - sign * 23, y, 0.85, warning ? 0xffad75 : 0xcbf3ff, 1.6)
        const dy = bank(s.route, s.z) * sign * 9
        line(x + sign * 22 * unit, y + dy, x + sign * 59 * unit, y + dy, 0.48)
        line(x + sign * 22 * unit, y + dy, x + sign * 22 * unit, y + dy + 6, 0.65)
      }
      if (mark) {
        const size = Math.max(16, Math.min(w * 0.14, h * 0.14, (h * 3.7) / (14 + mark.distance)))
        const tint = mark.bot ? 0xff795c : 0xa5e5ff
        for (const a of [-1, 1])
          for (const b of [-1, 1]) {
            const dx = mark.x + a * size,
              dy = mark.y + b * size * 0.84
            line(dx, dy, dx - a * 9, dy, 0.82, tint, 1.5)
            line(dx, dy, dx, dy - b * 9, 0.82, tint, 1.5)
          }
        if (mark.hit)
          line(mark.x - 5, mark.y - size * 0.84, mark.x + 5, mark.y - size * 0.84, 0.96, tint, 2)
      }
      if (s.t - s.breach < 0.8) {
        const fade = 1 - (s.t - s.breach) / 0.8
        for (let i = 0; i < 13; i++) {
          const v = (i * 113 + s.t * 51) % h
          line(0, v, w, v, 0.17 * fade, 0xffaa88, i % 5 === 0 ? 7 : 1)
        }
      }
      g.circle(x, y, 2).fill({ color: 0xdbf7ff, alpha: 0.7 })
      if (shakeAmount(s)) g.rect(0, 0, w, h).fill({ color: 0xf25922, alpha: shakeAmount(s) * 0.27 })
      app.render()
    },
  }
}
