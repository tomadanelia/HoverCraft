import { lead, LOCK, ARC, DIVE, EXIT, drops, levelAt, pose } from './route'
import { useEffect, useRef, useState } from 'react'
import {
  advance,
  targetInRange,
  multiplier,
  CHAIN_TIME,
  riskSide,
  SELECT_AT,
  COMMIT_AT,
  shakeAmount,
  threat,
  CELLS,
  blocked,
  altitude,
  clamp,
  initial,
  neutral,
  record,
  STEP,
  unpack,
  type State,
  type Pilot,
  type Run,
} from './engine'
import { bestScore, broadcast, finish, encounterAudio, motor, tab, type Feed } from './services'

import { Dialog, Instructions, Tool } from './controls'
export type Mission = { mode: 'live' } | { mode: 'replay'; run: Run } | { mode: 'watch'; feed: Feed }
type Props = {
  mission: Mission
  pilot: Pilot
  graph: boolean
  audio: boolean
  toggleAudio: () => void
  home: () => void
}
const load = () => import('./renderer')
function Graph({ s }: { s: State }) {
  const heights = s.history.map((p) => p[1])
  const lo = Math.min(altitude(s) - 10, ...heights),
    hi = Math.max(altitude(s) + 10, ...heights)
  return (
    <svg viewBox="0 0 200 60" aria-label="Altitude history">
      <path d="M0 2H200M0 30H200M0 58H200" stroke="#a9ced64d" />
      <polyline
        stroke="#b4eaff"
        strokeWidth="1.5"
        fill="none"
        points={s.history
          .map(([x, y]) => [200 - (s.z - x) * 0.93, 56 - ((y - lo) * 52) / (hi - lo)])
          .join(' ')}
      />
    </svg>
  )
}
export function Flight({ mission, pilot, graph, audio, toggleAudio, home }: Props) {
  const [mode, select] = useState(mission)
  const [version, reset] = useState(0)
  const [state, refresh] = useState(() => initial())
  const [status, setStatus] = useState('Loading flight')
  const [pause, showPause] = useState(false)
  const [help, setHelp] = useState(false)
  const [end, setEnd] = useState<Run | null>(null)
  const [saved, setSaved] = useState(true)
  const [rate, setRate] = useState(1)
  const playbackRate = useRef(1)
  const suspended = useRef(false)
  const view = useRef<HTMLDivElement>(null)
  const tapped = useRef(false)
  const [best, setBest] = useState(bestScore)
  const selection = useRef(0)
  const touch = useRef(neutral())
  const stop = useRef<() => void>(() => {})
  const drag = useRef<{ id: number; x: number; y: number } | null>(null)
  const active = mode.mode === 'live'
  const replay = mode.mode === 'replay'
  const pilotData = replay ? mode.run.pilot : mode.mode === 'watch' ? mode.feed.pilot : pilot
  function freeze(v: boolean) {
    selection.current = 0
    tapped.current = false
    touch.current = neutral()
    drag.current = null

    suspended.current = v
    showPause(v)
    setHelp(false)
  }
  function restart(m: Mission) {
    freeze(false)
    setEnd(null)
    select(m)
    reset((n) => n + 1)
    playbackRate.current = 1
    setRate(1)
    setBest(bestScore())
    setSaved(true)
  }
  useEffect(() => {
    const container = view.current!
    const keys = new Set<string>(),
      pressed = new Set<string>()
    let alive = true,
      frame = 0,
      dispose: (() => void) | undefined
    let ticks = 0,
      index = 0,
      lag = 0,
      prev = 0,
      lastHUD = 0,
      lastSend = 0,
      started = false
    const cues = encounterAudio()
    let s = initial(
      mode.mode === 'replay' ? (mode.run.seed ?? null) : crypto.getRandomValues(new Uint32Array(1))[0],
      mode.mode !== 'replay' || mode.run.score !== undefined,
      mode.mode !== 'replay' || !!mode.run.maze,
    )
    let feed = mode.mode === 'watch' ? mode.feed : null
    let done = false
    const inputs: number[][] = []
    setStatus('Connecting to vessel')
    stop.current = () => {
      if (done) return
      done = true
      motor(null)
      const r =
        mode.mode === 'replay'
          ? mode.run
          : {
              id: Date.now(),
              seed: s.seed ?? undefined,
              maze: true,
              score: s.score,
              gates: s.gates,
              kills: s.kills,
              nearMisses: s.nearMisses,
              maxChain: s.maxChain,
              pilot,
              meters: Math.floor(s.z),
              turns: s.route.serial,
              ticks,
              inputs,
              integrity: s.integrity,
            }
      if (active && ticks) {
        setSaved(finish(r))
        broadcast?.postMessage({ id: tab })
      }
      freeze(false)
      setEnd(r)
    }
    refresh(s)
    function received({ data }: MessageEvent<Feed>) {
      if (feed && data.id === feed.id) feed = { ...data, seen: data.state ? Date.now() : 0 }
    }
    function down(e: KeyboardEvent) {
      if (done && active && e.code === 'KeyR' && !e.repeat) {
        restart({ mode: 'live' })
        return
      }
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (done || feed || e.repeat || (suspended.current && e.code === 'Escape')) return
        e.preventDefault()
        freeze(!suspended.current)
        return
      }
      if (suspended.current || !active || done) return
      if (
        [
          'ArrowDown',
          'ArrowUp',
          'ArrowLeft',
          'ArrowRight',
          'Space',
          'ShiftLeft',
          'ShiftRight',
          'KeyF',
          'KeyW',
          'KeyA',
          'KeyS',
          'KeyD',
        ].includes(e.code)
      ) {
        e.preventDefault()
        keys.add(e.code)
        if (!e.repeat) pressed.add(e.code)
      }
    }
    const up = (e: KeyboardEvent) => keys.delete(e.code)
    const clear = () => {
      keys.clear()
      pressed.clear()
      tapped.current = false
      touch.current = neutral()
      drag.current = null
    }
    const hide = () => {
      clear()
      if (document.hidden && !done && !feed) freeze(true)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', clear)
    document.addEventListener('visibilitychange', hide)
    broadcast?.addEventListener('message', received)
    load()
      .then((m) => m.makeScene(container))
      .then((scene) => {
        if (!alive) {
          scene.destroy()
          return
        }
        dispose = scene.destroy
        const held = (...names: string[]) => names.some((n) => keys.has(n) || pressed.has(n))
        function animate(now: number) {
          if (!alive || done) return
          const dt = prev ? Math.min(0.12, (now - prev) / 1000) : 0
          prev = now
          if (feed) {
            if (!feed.seen || Date.now() - feed.seen > 4500) {
              motor(null)
              setStatus('Transmission ended')
              done = true
              return
            }
            s = feed.state
            setStatus(feed.paused ? 'Pilot paused' : '')
          } else if (!suspended.current) {
            setStatus('')
            lag += dt * playbackRate.current
            while (lag >= STEP && !done) {
              lag -= STEP
              let c = neutral()
              if (mode.mode === 'replay') {
                const list = mode.run.inputs
                while (index + 1 < list.length && list[index + 1][0] <= ticks) index++
                c = unpack(list[index])
              } else {
                const t = touch.current
                c.x =
                  selection.current || t.x || +held('KeyD', 'ArrowRight') - +held('KeyA', 'ArrowLeft')
                selection.current = 0
                c.y = t.y || +held('KeyW', 'ArrowUp') - +held('KeyS', 'ArrowDown')
                c.thrust = t.thrust || (held('Space') ? -1 : held('ShiftLeft', 'ShiftRight') ? 1 : 0)
                c.fire = !!t.fire || held('KeyF') || tapped.current
                tapped.current = false
                pressed.clear()

                record(inputs, ticks, c)
              }
              advance(s, c)
              ticks++
              if (!s.integrity || (mode.mode === 'replay' && ticks >= mode.run.ticks)) stop.current()
            }
          } else {
            clear()
            motor(null)
          }
          if (active && !done && now - lastSend > (suspended.current ? 550 : 50)) {
            lastSend = now
            broadcast?.postMessage({ id: tab, state: s, pilot, paused: suspended.current })
          }
          if (!started || !suspended.current) {
            scene.draw(s)
            if (!feed?.paused) cues(s)
            started = true
            if (now - lastHUD > 48 || done) {
              motor(done || feed?.paused ? null : s.speed)
              lastHUD = now
              refresh({ ...s })
            }
          }
          frame = requestAnimationFrame(animate)
        }
        frame = requestAnimationFrame(animate)
      })
      .catch((err) => {
        console.error(err)
        if (alive) setStatus('Unable to render flight')
      })
    return () => {
      alive = false
      motor(null)
      cancelAnimationFrame(frame)
      dispose?.()
      if (active) broadcast?.postMessage({ id: tab })
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', clear)
      document.removeEventListener('visibilitychange', hide)
      broadcast?.removeEventListener('message', received)
    }
  }, [mode, version])
  const s = state
  const next = s.items[0]
  const until = s.route.next - s.z
  const fork = until <= (s.scored ? SELECT_AT : lead(s.z))
  const lock = s.scored ? COMMIT_AT : LOCK
  const turn = s.route.bend && s.z - s.route.bend.start < ARC
  const advice = {
    floor: 'Climb',
    ceiling: 'Descend',
    crawler: 'Clear cables',
    leftWall: 'Steer right',
    rightWall: 'Steer left',
  }
  const hunter = threat(s)
  const attacking = hunter?.hunter?.phase === 'coiling' || hunter?.hunter?.phase === 'lunging'
  const danger =
    next && !next.hunter && next.z - s.z < Math.max(43, s.speed * 2.8) && blocked(next, s.x, s.y, 0.5)
  const direction = fork ? s.route.choice : s.route.bend?.side
  const ready = s.charge >= 1 && s.cooldown <= 0
  const locked = targetInRange(s)
  const d = s.route.bend?.drop ? s.z - s.route.bend.start : -1000
  const level = levelAt(s.route, s.z)
  const pitch = Math.round((-pose(s.route, s.z).pitch * 180) / Math.PI)
  const descending = d >= DIVE - 12 && d < EXIT
  const caveIn = next?.collapse && next.z - s.z < 68
  const breach = s.blasts.find((b) => b.kind === 'wall' && s.t - b.time < 0.43)
  const msg =
    status ||
    (caveIn
      ? 'Roof collapse   /   Dive or fire'
      : breach
        ? 'Wall breach   /   ' + (breach.x < 0 ? 'Left' : 'Right')
        : descending
          ? 'Shaft   /   ' + pitch + '° down   /   ' + Math.ceil(EXIT - d) + ' m'
          : '') ||
    (shakeAmount(s) > 0
      ? s.t - s.breach < 0.6
        ? 'Hull breach'
        : 'Hull contact'
      : attacking
        ? !s.scored || !ready
          ? 'Dodge now'
          : hunter?.hunter?.phase === 'lunging' && locked === hunter
            ? 'Fire now'
            : 'Dodge or counter'
        : danger
          ? (s.scored && locked && ready ? advice[next.kind] + ' or fire' : advice[next.kind]) +
            '   /   ' +
            Math.ceil(next.z - s.z) +
            ' m'
          : hunter
            ? 'Motion detected   /   ' + Math.ceil(hunter.z - s.z) + ' m'
            : fork && until > lock
              ? (direction
                  ? direction === -1
                    ? 'Left selected'
                    : 'Right selected'
                  : 'Select passage') +
                '   /   ' +
                Math.ceil(until - lock) +
                ' m'
              : fork || turn
                ? direction === -1
                  ? 'Banking left'
                  : 'Banking right'
                : s.scored && s.rings[0] && s.rings[0].z - s.z < 80
                  ? 'Fly through the gate'
                  : s.t < 3.5
                    ? 'Steer with WASD, arrows or drag'
                    : '')
  function thrust(value: number, label: string, key: string) {
    return (
      <button
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          touch.current.thrust = value
        }}
        onLostPointerCapture={() => (touch.current.thrust = 0)}
        onContextMenu={(e) => e.preventDefault()}
      >
        <kbd>{key}</kbd>
        {label}
      </button>
    )
  }
  return (
    <main className="flight">
      <div
        ref={view}
        className={'world' + (attacking || s.t - s.breach < 0.5 ? ' alarm' : hunter ? ' stalk' : '')}
        onPointerDown={(e) => {
          if (!active || e.button !== 0) return
          if (e.pointerType === 'mouse') tapped.current = touch.current.fire = true
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
        }}
        onPointerMove={(e) => {
          const d = drag.current
          if (!d || d.id !== e.pointerId) return
          const axis = (v: number) => (Math.abs(v) < 6 ? 0 : Math.round(clamp(v / 44, -1, 1) * 10) / 10)
          touch.current.x = axis(e.clientX - d.x)
          touch.current.y = axis(d.y - e.clientY)
        }}
        onLostPointerCapture={(e) => {
          if (e.pointerType === 'mouse') touch.current.fire = false
          if (drag.current?.id === e.pointerId) {
            drag.current = null
            touch.current.x = 0
            touch.current.y = 0
          }
        }}
      />

      <div className="hud">
        {s.scored && (
          <div className="points">
            <small>
              Score <b>×{multiplier(s)}</b>
            </small>
            <strong>{s.score.toLocaleString('en-US')}</strong>
            <div className="chain">
              <i
                style={{ transform: 'scaleX(' + clamp((s.chainUntil - s.t) / CHAIN_TIME, 0, 1) + ')' }}
              />
            </div>
            <span>
              {s.chain
                ? s.chain + ' chain'
                : s.risk
                  ? 'Infested'
                  : 'Best ' + best.toLocaleString('en-US')}
            </span>
          </div>
        )}
        <div className="integrity">
          <small>Hull integrity</small>
          <strong style={{ color: s.integrity < 36 ? '#ff977e' : undefined }}>{s.integrity}%</strong>
          <div className="chain">
            <i style={{ transform: 'scaleX(' + s.integrity / 100 + ')' }} />
          </div>
        </div>
        <nav>
          <Tool
            icon={audio ? 'sound' : 'mute'}
            label={audio ? 'Mute sound' : 'Enable sound'}
            click={toggleAudio}
          />
          {mode.mode === 'watch' || status.startsWith('Unable') ? (
            <Tool icon="close" label="Leave flight" click={home} />
          ) : (
            <Tool icon="pause" label="Pause" click={() => freeze(true)} />
          )}
        </nav>
      </div>
      {s.scored && !end && (
        <>
          <div className="checkpoint">
            Checkpoint {1 + Math.floor(s.route.serial / 5)}{' '}
            <span>
              {Array.from({ length: 5 }, (_, i) => (
                <i key={i} className={i < s.route.serial % 5 ? 'past' : ''} />
              ))}
            </span>
          </div>
          <div className="rewards">
            {s.rewards.map((r, i) => (
              <div
                key={r.label + r.time + i}
                style={{
                  opacity: clamp((1.14 - s.t + r.time) * 3, 0, 1),
                  transform: 'translateY(' + Math.round(-12 * (s.t - r.time)) + 'px)',
                }}
              >
                {r.label} {r.points > 0 && <b>+{r.points.toLocaleString('en-US')}</b>}
              </div>
            ))}
          </div>
          {fork && until > lock && (
            <div className="passages">
              {([-1, 1] as const).map((side) => {
                const risk = side === riskSide(s)
                return (
                  <button
                    key={side}
                    className={risk ? 'risk' : 'repair'}
                    disabled={!active}
                    aria-pressed={(s.route.choice || (s.x < 0 ? -1 : 1)) === side}
                    onPointerDown={(e) => {
                      e.preventDefault()
                      selection.current = side
                    }}
                    onClick={(e) => {
                      if (!e.detail) selection.current = side
                    }}
                  >
                    <kbd>{side === -1 ? 'A' : 'D'}</kbd>
                    <span>
                      {risk ? 'Infested' : 'Resupply'}
                      {s.route.mazeSeed !== null && (
                        <b>{drops(s.route, side) ? '↓ Level ' + (level + 1) : '→ Level ' + level}</b>
                      )}
                      <b>{risk ? '2× points' : '+20 hull'}</b>
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </>
      )}
      {!active && (
        <div className="feed">
          {replay ? 'Playback' : 'Live'} / {pilotData.name}{' '}
          {replay && (
            <button
              onClick={() => {
                playbackRate.current = rate === 2 ? 0.5 : rate * 2
                setRate(playbackRate.current)
              }}
            >
              {rate}×
            </button>
          )}
        </div>
      )}
      {msg && !end && (
        <div
          className={
            'advisory' + (caveIn || breach || danger || attacking || shakeAmount(s) > 0 ? ' warn' : '')
          }
        >
          {msg}
        </div>
      )}
      <div className="readouts">
        <div>
          <small>Velocity</small>
          <strong>{Math.round(s.speed * 3.6)} km/h</strong>
        </div>
        <div>
          <small>{s.route.mazeSeed !== null ? 'Level ' + level : 'Altitude'}</small>
          <strong>{altitude(s)} m</strong>
        </div>
        <div>
          <small>Distance</small>
          <strong>{Math.floor(s.z)} m</strong>
        </div>
        {graph && <Graph s={s} />}
        {active && (
          <aside>
            <button
              className={'pulse' + (ready ? ' ready' : ' charging')}
              aria-label="Fire pulse"
              title="Fire pulse (F or left click)"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                tapped.current = touch.current.fire = true
              }}
              onLostPointerCapture={() => (touch.current.fire = false)}
              onClick={(e) => {
                if (e.detail === 0) tapped.current = true
              }}
              onContextMenu={(e) => e.preventDefault()}
            >
              <kbd>F</kbd>Pulse
              <span className="cells" aria-hidden>
                {Array.from({ length: CELLS }, (_, i) => (
                  <i key={i} style={{ opacity: 0.2 + 0.8 * clamp(s.charge - i, 0, 1) }} />
                ))}
              </span>
            </button>
            {thrust(1, 'Thrust', 'Shift')}
            {thrust(-1, 'Brake', 'Space')}
          </aside>
        )}
      </div>
      {pause && (
        <Dialog
          title={help ? 'Controls' : 'Flight paused'}
          close={() => (help ? setHelp(false) : freeze(false))}
        >
          {help ? (
            <Instructions />
          ) : (
            <>
              <button className="action" onClick={() => freeze(false)}>
                Resume
              </button>
              <button className="action" onClick={() => setHelp(true)}>
                Controls
              </button>
              <button className="action" onClick={active && s.t ? () => stop.current() : home}>
                {replay ? (mission.mode === 'replay' ? 'Back to logs' : 'Main menu') : 'End flight'}
              </button>
            </>
          )}
        </Dialog>
      )}
      {end && (
        <Dialog title={replay ? 'End of recording' : end.integrity ? 'Flight complete' : 'Signal lost'}>
          {end.score !== undefined && (
            <div className="result">
              <small>{active && end.score > best ? 'New personal best' : 'Score'}</small>
              <strong>{end.score.toLocaleString('en-US')} pts</strong>
              <span>
                {end.gates} gates · {end.kills} kills · {end.nearMisses} near misses · {end.maxChain}{' '}
                best chain
              </span>
            </div>
          )}
          <div className="stats">
            <p>
              Distance<strong>{end.meters.toLocaleString()} m</strong>
            </p>
            <p>
              Junctions<strong>{end.turns}</strong>
            </p>
            <p>
              Hull integrity<strong>{end.integrity}%</strong>
            </p>
          </div>
          {!saved && <p>Storage unavailable. The flight recording could not be saved.</p>}
          <button className="action" onClick={() => restart({ mode: 'live' })}>
            {active ? (
              <>
                <kbd>R</kbd> Fly again
              </>
            ) : (
              'Begin flight'
            )}
          </button>
          <button className="action" onClick={() => restart({ mode: 'replay', run: end })}>
            Play recording
          </button>
          <button className="action" onClick={home}>
            {mission.mode === 'replay' ? 'Back to logs' : 'Main menu'}
          </button>
        </Dialog>
      )}
    </main>
  )
}
