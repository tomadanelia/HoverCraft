import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { gsap } from 'gsap'
import { Icon, type Glyph } from './art'
export function Tool({ icon, label, click }: { icon: Glyph; label: string; click: () => void }) {
  return (
    <button className="tool" title={label} aria-label={label} onClick={click}>
      <Icon name={icon} />
    </button>
  )
}
export function Dialog({
  title,
  close,
  children,
}: {
  title: string
  close?: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    el.showModal()
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      gsap.fromTo(el, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.24 })
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close?.()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close?.()
      }}
    >
      <article>
        <header>
          <h2>{title}</h2>
          {close && <Tool icon="close" label="Close" click={close} />}
        </header>
        {children}
      </article>
    </dialog>
  )
}
export function Instructions() {
  return (
    <section className="instructions">
      <p>
        Fly through turquoise gates to earn points and refill a pulse cell. Chain gates, close passes,
        dodges and kills within four seconds to build your multiplier. Damage breaks it.
      </p>
      <div>
        <kbd>W A S D</kbd>Steer with the keys, arrows or a drag. Release to level out.
      </div>
      <div>
        <kbd>F</kbd>Fire with F, left click or Pulse. Steer to bracket a target. Two hits clear it, or
        one as a crawler lunges.
      </div>
      <div>
        <kbd>Shift</kbd>Hold to boost. At boost speed each metre earns double points.
      </div>
      <div>
        <kbd>Space</kbd>Hold to brake and hover in place.
      </div>
      <div>
        <kbd>A / D</kbd>Steer or tap a route. Resupply restores 20 hull and all cells. Infested doubles
        points and sends two crawlers.
      </div>
      <p>
        Down arrows mark vertical shafts. The craft pitches down automatically. Steer across the shaft to
        collect gates. Dive below falling ceilings or fire twice to clear them. Listen for a wall tearing
        open before a crawler emerges.
      </p>
      <div>
        <kbd>Esc</kbd>Pause, review controls or end the flight.
      </div>
      <p>
        Every fifth junction earns a checkpoint bonus. Your high score and last 12 recordings stay on
        this device.
      </p>
    </section>
  )
}
