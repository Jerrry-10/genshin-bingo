// A small dependency-free confetti burst drawn on a temporary full-screen canvas.
// The canvas ignores clicks and removes itself when the last piece falls off screen.

const DEFAULT_COLORS = ['#e8b23a', '#2bb39a', '#3b7dd8', '#e0603a', '#9a62d8', '#ffffff']

interface Piece {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  rot: number
  spin: number
  color: string
  wobble: number
}

let canvas: HTMLCanvasElement | null = null
let pieces: Piece[] = []
let frame = 0

function ensureCanvas(): CanvasRenderingContext2D | null {
  if (!canvas) {
    canvas = document.createElement('canvas')
    canvas.setAttribute('aria-hidden', 'true')
    Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '2000' })
    document.body.appendChild(canvas)
  }
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = window.innerWidth * dpr
  canvas.height = window.innerHeight * dpr
  const ctx = canvas.getContext('2d')
  ctx?.setTransform(dpr, 0, 0, dpr, 0, 0)
  return ctx
}

function tick() {
  const ctx = canvas?.getContext('2d')
  if (!canvas || !ctx) return
  const w = window.innerWidth
  const h = window.innerHeight
  ctx.clearRect(0, 0, w, h)
  for (const p of pieces) {
    p.vy += 0.18
    p.vx *= 0.99
    p.vy *= 0.99
    p.x += p.vx + Math.sin(p.wobble) * 0.6
    p.y += p.vy
    p.wobble += 0.1
    p.rot += p.spin
    ctx.save()
    ctx.translate(p.x, p.y)
    ctx.rotate(p.rot)
    ctx.fillStyle = p.color
    // Flatten the piece as it turns so it flutters.
    ctx.fillRect(-p.size / 2, (-p.size / 2) * Math.abs(Math.cos(p.wobble)), p.size, p.size * 0.6 * Math.abs(Math.cos(p.wobble)) + 1)
    ctx.restore()
  }
  pieces = pieces.filter((p) => p.y < h + 40)
  if (pieces.length) {
    frame = requestAnimationFrame(tick)
  } else {
    canvas.remove()
    canvas = null
    frame = 0
  }
}

/** Throws confetti up from both bottom corners. Skipped for people who ask for reduced motion. */
export function fireConfetti(colors: string[] = []) {
  if (typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  const ctx = ensureCanvas()
  if (!ctx) return
  const palette = [...colors, ...DEFAULT_COLORS]
  const w = window.innerWidth
  const h = window.innerHeight
  const count = Math.round(Math.min(220, Math.max(110, w / 6)))
  for (let i = 0; i < count; i++) {
    const left = i % 2 === 0
    const angle = (left ? -60 : -120) + (Math.random() - 0.5) * 40
    const speed = 9 + Math.random() * 10 * Math.min(1.4, h / 700)
    pieces.push({
      x: left ? w * 0.05 : w * 0.95,
      y: h + 10,
      vx: Math.cos((angle * Math.PI) / 180) * speed,
      vy: Math.sin((angle * Math.PI) / 180) * speed * 1.6,
      size: 7 + Math.random() * 7,
      rot: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 0.3,
      color: palette[Math.floor(Math.random() * palette.length)],
      wobble: Math.random() * Math.PI * 2,
    })
  }
  if (!frame) frame = requestAnimationFrame(tick)
}
