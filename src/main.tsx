import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { gsap } from 'gsap'
import '@fontsource/rajdhani/latin-500.css'
import '@fontsource/rajdhani/latin-600.css'
import '@fontsource/ibm-plex-mono/latin-600.css'
import './style.css'
import { Icon, Logo, Insignia, type Glyph } from './art'
import { Tool, Dialog, Instructions } from './controls'
import { Flight, type Mission } from './Flight'
import { broadcast, bestScore, read, save, runs, setSound, sound, unlock, type Feed } from './services'
import type { Pilot } from './engine'
const menu = [
  ['start', 'Begin flight'],
  ['logs', 'Flight logs'],
  ['watch', 'Spectate'],
  ['controls', 'Controls'],
  ['settings', 'Settings'],
] as const
type Panel = (typeof menu)[number][1] | 'Pilot'
function Spectate({ watch }: { watch: (a: Feed) => void }) {
  const [feeds, update] = useState<Feed[]>([])
  useEffect(() => {
    const feed = new Map<string, Feed>()
    function handle({ data }: MessageEvent<Feed>) {
      if (data.state) feed.set(data.id, { ...data, seen: Date.now() })
      else feed.delete(data.id)
    }
    broadcast?.addEventListener('message', handle)
    const t = setInterval(
      () => update([...feed.values()].filter((a) => Date.now() - a.seen < 3500)),
      300,
    )
    return () => {
      clearInterval(t)
      broadcast?.removeEventListener('message', handle)
    }
  }, [])
  return (
    <>
      <p>Monitor another pilot flying in the same browser profile. Keep both windows visible.</p>
      {feeds.length ? (
        feeds.map((f) => (
          <button key={f.id} className="action" onClick={() => watch(f)}>
            <Icon name="watch" />
            {f.pilot.name} · {Math.floor(f.state.z)} m {f.paused ? '(paused)' : ''}
          </button>
        ))
      ) : (
        <div className="empty">
          <Icon name="watch" />
          <p>{broadcast ? 'No active transmissions' : 'Live viewing unavailable'}</p>
          {broadcast && (
            <button
              className="action"
              onClick={() => window.open(location.href, '_blank', 'popup,width=940,height=660,noopener')}
            >
              Open pilot window
            </button>
          )}
        </div>
      )}
    </>
  )
}
function Toggle({ label, on, change }: { label: string; on: boolean; change: () => void }) {
  return (
    <button className="toggle" role="switch" aria-checked={on} onClick={change}>
      {label}
      <span>{on ? 'On' : 'Off'}</span>
    </button>
  )
}
function App() {
  const [panel, show] = useState<Panel | null>(null),
    [index, pick] = useState(0)
  const [pilot, setPilot] = useState<Pilot>(() => read('operator', { name: 'Echo-01' }))
  const [audio, setAudio] = useState(() => read('sound', true))
  const [graph, setGraph] = useState(() => read('altimeter', false))
  const [motion, setMotion] = useState(() =>
    read('motion', !matchMedia('(prefers-reduced-motion: reduce)').matches),
  )
  const [full, setFull] = useState(false)
  const [mission, setMission] = useState<Mission | null>(null)
  const [notice, setNotice] = useState('')
  const holder = useRef<HTMLDivElement>(null)
  const close = () => show(null)
  function start(m: Mission) {
    close()
    setMission(m)
  }
  const toggleAudio = () => {
    setSound(!audio)
    setAudio(!audio)
  }
  useEffect(() => {
    const f = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', f)
    return () => document.removeEventListener('fullscreenchange', f)
  }, [])
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      setNotice('Fullscreen is unavailable in this browser view.')
      setTimeout(() => setNotice(''), 3000)
    }
  }
  useEffect(() => {
    if (mission || panel) return
    const keys = (e: KeyboardEvent) => {
      const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('.menu button'))
      if (['ArrowDown', 'ArrowUp'].includes(e.code)) {
        e.preventDefault()
        buttons[(index + (e.code === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length]?.focus()
      } else if (e.code === 'Enter' && document.activeElement === document.body) buttons[index]?.click()
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  }, [index, panel, mission])
  useLayoutEffect(() => {
    if (mission || !motion) return
    const ctx = gsap.context(() => {
      gsap.fromTo(
        '.motes i',
        { opacity: 0 },
        {
          x: () => Math.random() * 75 - 90,
          y: () => -Math.random() * 185 - 28,
          keyframes: { opacity: [0, 0.65, 0] },
          duration: () => 6 + Math.random() * 7,
          delay: () => -Math.random() * 12,
          repeat: -1,
          ease: 'none',
        },
      )
      gsap.fromTo('.hub', { opacity: 0, y: 9 }, { opacity: 1, y: 0, duration: 0.65, clearProps: 'all' })
    }, holder)
    return () => ctx.revert()
  }, [motion, mission])
  const list = panel === 'Flight logs' ? runs() : []
  return (
    <div
      ref={holder}
      onClickCapture={(e) => {
        if ((e.target as HTMLElement).closest('button')) {
          unlock()
          sound()
        }
      }}
    >
      {mission ? (
        <Flight
          mission={mission}
          pilot={pilot}
          graph={graph}
          audio={audio}
          toggleAudio={toggleAudio}
          home={() => {
            if (mission.mode === 'replay') show('Flight logs')
            if (mission.mode === 'watch') show('Spectate')
            setMission(null)
          }}
        />
      ) : (
        <main className="home">
          <div className="scene" />
          <div className="motes" aria-hidden>
            {Array.from({ length: 55 }, (_, i) => (
              <i
                key={i}
                style={{
                  left: ((i * 67.3) % 105) + '%',
                  top: ((i * 31.7) % 102) + 4 + '%',
                  width: 1 + (i % 3),
                }}
              />
            ))}
          </div>
          <div className="top">
            <button
              className="pilot"
              aria-label={'Edit pilot ' + pilot.name}
              onClick={() => show('Pilot')}
            >
              <Insignia />
              <span>{pilot.name}</span>
              <Icon name="pencil" />
            </button>
            <nav>
              <Tool
                icon={audio ? 'sound' : 'mute'}
                label={audio ? 'Mute sound' : 'Enable sound'}
                click={toggleAudio}
              />
              <Tool
                icon={full ? 'exit' : 'expand'}
                label={full ? 'Exit fullscreen' : 'Fullscreen'}
                click={fullscreen}
              />
            </nav>
          </div>
          <section className="hub">
            <Logo />
            <div className="subtitle">
              <i />
              Subterranean flight
            </div>
            <div className="menu">
              {menu.map(([icon, title], i) => (
                <button
                  key={title}
                  className={index === i ? 'current' : ''}
                  onPointerEnter={() => pick(i)}
                  onFocus={() => pick(i)}
                  onClick={() => (i === 0 ? start({ mode: 'live' }) : show(title))}
                >
                  <Icon name={icon as Glyph} />
                  {title}
                  {index === i && <Icon name="arrow" />}
                </button>
              ))}
            </div>
          </section>
          <footer>
            <div className="sector">
              <Icon name="pin" />
              <b>Sector 07</b>
              <i />
              The Underpass
            </div>
            <div className="guide">
              <kbd>↑</kbd>
              <kbd>↓</kbd> Navigate <kbd>↵</kbd> Select
            </div>
          </footer>
          {notice && <div className="notice">{notice}</div>}
          {panel && (
            <Dialog title={panel} close={close}>
              {panel === 'Pilot' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    const name = String(new FormData(e.currentTarget).get('name')).trim()
                    if (name) {
                      setPilot({ name })
                      save('operator', { name })
                      close()
                    }
                  }}
                >
                  <label>
                    Call sign
                    <input
                      autoFocus
                      name="name"
                      required
                      pattern=".*[^ ].*"
                      defaultValue={pilot.name}
                      maxLength={14}
                    />
                  </label>
                  <button className="action">Save call sign</button>
                </form>
              )}
              {panel === 'Flight logs' && (
                <>
                  <p>
                    Personal best <b>{bestScore().toLocaleString('en-US')} pts</b> · Last 12 flights on
                    this device
                  </p>
                  {list.length ? (
                    list.map((run) => (
                      <button
                        className="row"
                        key={run.id}
                        onClick={() => start({ mode: 'replay', run })}
                      >
                        <Icon name="play" />
                        <span>
                          {run.pilot.name}
                          <small>{new Date(run.id).toLocaleString()}</small>
                        </span>
                        <b>
                          {run.score !== undefined && (
                            <>
                              {run.score.toLocaleString('en-US')} pts
                              <br />
                            </>
                          )}
                          {run.meters.toLocaleString()} m
                        </b>
                      </button>
                    ))
                  ) : (
                    <div className="empty">
                      <Icon name="logs" />
                      <p>No flights recorded</p>
                      <button className="action" onClick={() => start({ mode: 'live' })}>
                        Begin flight
                      </button>
                    </div>
                  )}
                </>
              )}
              {panel === 'Spectate' && <Spectate watch={(feed) => start({ mode: 'watch', feed })} />}
              {panel === 'Controls' && <Instructions />}
              {panel === 'Settings' && (
                <>
                  <Toggle label="Sound" on={audio} change={toggleAudio} />
                  <Toggle
                    label="Altitude history"
                    on={graph}
                    change={() => {
                      save('altimeter', !graph)
                      setGraph(!graph)
                    }}
                  />
                  <Toggle
                    label="Menu motion"
                    on={motion}
                    change={() => {
                      save('motion', !motion)
                      setMotion(!motion)
                    }}
                  />
                  <button className="action" onClick={() => show('Pilot')}>
                    Edit call sign
                  </button>
                </>
              )}
            </Dialog>
          )}
        </main>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
