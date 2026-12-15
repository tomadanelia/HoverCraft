import { threat, type Pilot, type Run, type State } from './engine'
export function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem('fly.' + key) ?? 'null') ?? fallback
  } catch {
    return fallback
  }
}
export function save(key: string, v: unknown) {
  try {
    localStorage.setItem('fly.' + key, JSON.stringify(v))
    return true
  } catch {
    return false
  }
}
export const runs = () => read<Run[]>('recorder', [])
export const bestScore = () => read('recordPoints', 0)
export function finish(r: Run) {
  if (r.score && r.score > bestScore()) save('recordPoints', r.score)
  const list = [r, ...runs()].slice(0, 12)
  while (list.length && !save('recorder', list)) list.pop()
  return list.length > 0
}
export type Feed = { id: string; pilot: Pilot; state: State; paused: boolean; seen: number }
export const broadcast =
  typeof BroadcastChannel === 'function' ? new BroadcastChannel('flymobile.transit.v4') : null
export const tab = Math.random().toString(36).slice(2)

let ac: AudioContext | undefined
let enabled = read('sound', true)
let effects: GainNode, engine: GainNode, rotor: OscillatorNode, drone: OscillatorNode
export function unlock() {
  if (!window.AudioContext || !enabled) return
  if (!ac) {
    ac = new AudioContext()
    effects = ac.createGain()
    effects.connect(ac.destination)
    engine = ac.createGain()
    engine.gain.value = 0
    engine.connect(ac.destination)
    rotor = ac.createOscillator()
    rotor.type = 'triangle'
    drone = ac.createOscillator()
    for (const osc of [rotor, drone]) {
      osc.connect(engine)
      osc.start()
    }
  }
  if (ac.state === 'suspended') void ac.resume()
}
export function motor(speed: number | null) {
  if (!ac) return
  const now = ac.currentTime
  effects.gain.setTargetAtTime(speed !== null && enabled ? 1 : 0, now, 0.014)
  engine.gain.setTargetAtTime(speed !== null && enabled ? 0.034 + speed * 0.001 : 0, now, 0.09)
  if (speed !== null) {
    rotor.frequency.setTargetAtTime(41 + speed * 1.4, now, 0.16)
    drone.frequency.setTargetAtTime(84 + speed * 2.9, now, 0.18)
  }
}
export function sound(hit = false) {
  if (!ac || !enabled) return
  const t = ac.currentTime,
    d = hit ? 0.55 : 0.11
  const osc = ac.createOscillator(),
    gain = ac.createGain()
  osc.type = hit ? 'sawtooth' : 'sine'
  osc.frequency.setValueAtTime(hit ? 95 : 390, t)
  osc.frequency.exponentialRampToValueAtTime(hit ? 20 : 170, t + d)
  gain.gain.value = hit ? 0.105 : 0.058
  gain.gain.exponentialRampToValueAtTime(0.0001, t + d)
  osc.connect(gain).connect(hit ? effects : ac.destination)
  osc.start(t)
  osc.stop(t + d)
}
export function setSound(on: boolean) {
  enabled = on
  save('sound', on)
  if (on) {
    unlock()
    sound()
  } else motor(null)
}
export function encounterAudio() {
  let time = 0,
    phase = '',
    shot = -1,
    hull = 100
  return (s: State) => {
    if (s.t <= time) return
    const prev = time
    time = s.t
    const bot = threat(s)
    const next = bot?.hunter?.phase ?? ''
    const changed = phase !== next
    phase = next
    const fired = s.shot && shot !== s.shot.time
    shot = s.shot?.time ?? -1
    const impact = hull > s.integrity
    hull = s.integrity
    if (!ac || !enabled) return
    const ctx = ac
    function sweep(
      type: OscillatorType,
      a: number,
      b: number,
      d: number,
      volume: number,
      delay = 0,
      pan = 0,
    ) {
      const osc = ctx.createOscillator(),
        gain = ctx.createGain(),
        stereo = ctx.createStereoPanner()
      const t = ctx.currentTime + delay
      stereo.pan.value = pan
      osc.type = type
      osc.frequency.setValueAtTime(a, t)
      osc.frequency.exponentialRampToValueAtTime(b, t + d)
      gain.gain.setValueAtTime(0, t)
      gain.gain.linearRampToValueAtTime(volume, t + Math.min(0.02, d * 0.1))
      gain.gain.exponentialRampToValueAtTime(0.0001, t + d)
      osc.connect(gain).connect(stereo).connect(effects)
      osc.start(t)
      osc.stop(t + d)
    }
    if (s.gateTime > prev) {
      sweep('sine', 330, 675, 0.18, 0.108)
      sweep('triangle', 675, 1012, 0.32, 0.085, 0.072)
    }
    if (s.rewards.some((r) => r.time > prev && r.label === 'Near miss'))
      sweep('triangle', 510, 88, 0.32, 0.12)
    if (s.rewards.some((r) => r.time > prev && r.label === 'Checkpoint')) {
      for (let i = 0; i < 3; i++) sweep('sine', 330 + 110 * i, 440 + 110 * i, 0.36, 0.1, i * 0.09)
    }
    for (const b of s.blasts) {
      if (b.time <= prev || s.t - b.time > 0.45) continue
      const pan = Math.tanh((b.x - s.x) / 11)
      const roof = b.kind === 'roof'
      if (roof || b.kind === 'wall') {
        sweep('sine', roof ? 112 : 160, 26, 0.83, 0.21, 0, pan)
        for (let i = 0; i < 6; i++)
          sweep('triangle', 690 - i * 53, 65, 0.29, 0.059, i * (roof ? 0.079 : 0.042), pan)
      }
      const source = ctx.createBufferSource(),
        filter = ctx.createBiquadFilter(),
        gain = ctx.createGain(),
        stereo = ctx.createStereoPanner()
      const duration = roof ? 1.3 : 0.8
      const buffer = ctx.createBuffer(1, Math.round(ctx.sampleRate * duration), ctx.sampleRate)
      const data = buffer.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
      source.buffer = buffer
      const t = ctx.currentTime
      stereo.pan.value = pan
      filter.type = 'lowpass'
      filter.frequency.setValueAtTime(roof ? 1680 : 3200, t)
      filter.frequency.exponentialRampToValueAtTime(90, t + duration)
      gain.gain.setValueAtTime(0.29, t)
      gain.gain.exponentialRampToValueAtTime(0.002, t + duration)
      source.connect(filter).connect(gain).connect(stereo).connect(effects)
      source.start()
    }
    if (impact) sound(true)
    if (fired && s.shot) {
      sweep('triangle', 1270, 63, 0.28, 0.13)
      sweep('sine', 230, 45, 0.28, 0.14)
      if (s.shot.hit) sweep('sawtooth', 354, 51, 0.18, 0.04, 0.06)
      if (s.shot.destroyed) {
        sweep('sine', 140, 27, 0.85, 0.22, 0.05)
        for (let i = 0; i < 5; i++)
          sweep('square', 89 + i * 54, 23, 0.38, 0.024, i * 0.037, i * 0.4 - 0.8)
      }
    }
    if (!bot) return
    const pan = Math.tanh((bot.x - s.x) / 9)
    if (changed && phase === 'coiling') {
      for (const pitch of [353, 367, 709]) sweep('sawtooth', pitch, pitch * 2.7, 0.83, 0.026, 0, pan)
      sweep('sine', 52, 95, 0.85, 0.17)
    } else if (changed && phase === 'lunging') {
      sweep('sawtooth', 335, 28, 0.6, 0.095, 0, pan)
      sweep('sine', 110, 30, 0.7, 0.19)
    } else if (phase === 'stalking' && (changed || Math.floor(time * 2.6) !== Math.floor(prev * 2.6))) {
      for (let i = 0; i < 3; i++) sweep('triangle', 850 + i * 105, 140, 0.086, 0.062, i * 0.06, pan)
      sweep('sine', 74, 39, 0.42, 0.12)
      sweep('sine', 69, 32, 0.28, 0.075, 0.145)
    }
  }
}
