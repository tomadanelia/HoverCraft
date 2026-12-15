const glyphs = {
  start: 'M3 21 12 3l9 18-9-4-9 4Z M12 11v6',
  logs: 'M4 5h6l2 2h9v13H3V5z M7 11h10M7 15h7',
  watch:
    'M8 8a6 6 0 0 0 0 8m8-8a6 6 0 0 1 0 8M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14M10 12a2 2 0 1 1 4 0 2 2 0 1 1-4 0',
  controls: 'M3 6h18v13H3z M6.5 10H7m3 0h.5m3 0h.5m3 0h.5M6.5 13H7m3 0h.5m3 0h.5m3 0h.5M9 16h6',
  settings: 'M3 6h10m4 0h4M3 12h4m4 0h10M3 18h10m4 0h4M13 4h4v4h-4zM7 10h4v4H7zM13 16h4v4h-4z',
  sound: 'M3 9v6h4l5 4V5L7 9H3M15 9a5 5 0 0 1 0 6m3-9a9 9 0 0 1 0 12',
  mute: 'M3 9v6h4l5 4V5L7 9H3M16 10l5 5m-5 0 5-5',
  expand: 'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5',
  exit: 'M8 4v5H3M21 9h-5V4M16 20v-5h5M3 15h5v5',
  close: 'M5 5l14 14M5 19 19 5',
  pause: 'M8 4v16m8-16v16',
  play: 'M6 4v16l13-8z',
  arrow: 'M4 12h16M14 6l6 6-6 6',
  pencil: 'M4 20l1-5L17 3l4 4L9 19zM14 6l4 4',
  pin: 'M12 22c-3-4-7-8-7-13a7 7 0 1 1 14 0c0 5-4 9-7 13Zm0-10a3 3 0 1 0 0-6 3 3 0 0 0 0 6',
}
export type Glyph = keyof typeof glyphs
export function Icon({ name }: { name: Glyph }) {
  return (
    <svg
      className="icon"
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.55"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={glyphs[name]} />
    </svg>
  )
}
export function Insignia() {
  return (
    <svg className="insignia" viewBox="0 0 64 36" aria-hidden>
      <path
        fill="currentColor"
        d="M0 2H26L32 12L38 2H64L59 8H42L32 25L22 8H5ZM8 12H20L24 18H13ZM56 12H44L40 18H51ZM21 21L32 29L43 21L32 36Z"
      />
    </svg>
  )
}
export function Logo() {
  // Wide, stencil-cut lettering based on the shapes of the hull plating.
  const letters = [
    'M0 0H51V9H0ZM0 20H44V29H11V50H0Z',
    'M61 0H72V41H110V50H61Z',
    'M100 0H114L132 21L150 0H164L137.5 31V50H126.5V31Z',
    'M172 50V0H184L205 29L226 0H238V50H227V16L208 42H202L183 16V50Z',
    'M261 0H302L312 10V40L302 50H261L251 40V10ZM266 9L262 13V37L266 41H297L301 37V13L297 9Z',
    'M325 0H373L381 8V20L376 25L383 31V42L375 50H325ZM336 9V21H368L370 19V11L368 9ZM336 29V41H370L372 39V31L370 29Z',
    'M396 0H407V50H396Z',
    'M421 0H432V41H470V50H421Z',
    'M480 0H532V9H480ZM480 20H526V29H491V41H532V50H480Z',
  ]
  return (
    <h1 aria-label="Flymobile">
      <svg viewBox="0 0 532 50" aria-hidden>
        <path fill="currentColor" fillRule="evenodd" d={letters.join('')} />
      </svg>
    </h1>
  )
}
