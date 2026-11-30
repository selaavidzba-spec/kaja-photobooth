import { createRandom } from './noise'
import type { EffectFrame, VisualEffect } from './types'

/**
 * EFFECT 03 — FRAGMENTED IDENTITY
 *
 * The frame is treated like a printed photograph cut into rectangles and
 * reassembled wrongly. A persistent fragment map (source rect + offset +
 * behaviour) ages over time; movement accelerates the ageing so new
 * arrangements emerge as the sitter moves. Fragments are copied 1:1 with
 * drawImage — pixels are never stretched, smeared or resampled.
 */

type Kind = 'shift' | 'repeat' | 'void' | 'cut'

interface Fragment {
  sx: number
  sy: number
  w: number
  h: number
  kind: Kind
  /** Current and target displacement. */
  dx: number
  dy: number
  tx: number
  ty: number
  repeats: number
  stepX: number
  stepY: number
  age: number
  ttl: number
  z: number
  shadow: boolean
}

const MAX_FRAGMENTS = 20
const GRID = 4

export function createFragmentedIdentity(): VisualEffect {
  let W = 0
  let H = 0
  let fragments: Fragment[] = []
  let subjectX = 0.5
  let subjectY = 0.45
  let lastBurst = 0
  const rand = createRandom(4242)

  const snap = (v: number) => Math.round(v / GRID) * GRID

  function spawn(initialAge = 0): Fragment {
    const shape = rand()
    let w: number
    let h: number
    if (shape < 0.32) {
      w = W * (0.25 + rand() * 0.6)
      h = H * (0.03 + rand() * 0.09)
    } else if (shape < 0.55) {
      w = W * (0.03 + rand() * 0.1)
      h = H * (0.25 + rand() * 0.6)
    } else if (shape < 0.85) {
      w = W * (0.1 + rand() * 0.22)
      h = H * (0.08 + rand() * 0.22)
    } else {
      w = W * (0.25 + rand() * 0.25)
      h = H * (0.2 + rand() * 0.3)
    }
    w = Math.max(GRID * 2, snap(w))
    h = Math.max(GRID * 2, snap(h))

    const spread = rand() < 0.75 ? 0.22 : 0.5
    const cx = (subjectX + (rand() - 0.5) * spread * 2) * W
    const cy = (subjectY + (rand() - 0.5) * spread * 1.6) * H
    const sx = snap(Math.max(0, Math.min(W - w, cx - w / 2)))
    const sy = snap(Math.max(0, Math.min(H - h, cy - h / 2)))

    const k = rand()
    const kind: Kind = k < 0.36 ? 'shift' : k < 0.62 ? 'repeat' : k < 0.8 ? 'cut' : 'void'
    const horizontal = w < h ? rand() < 0.8 : rand() < 0.4
    let tx = 0
    let ty = 0
    let stepX = 0
    let stepY = 0
    let repeats = 1
    if (kind === 'repeat') {
      repeats = 2 + ((rand() * 3) | 0)
      const step = 0.55 + rand() * 0.5
      if (horizontal) stepX = snap(w * step * (rand() < 0.5 ? -1 : 1))
      else stepY = snap(h * step * (rand() < 0.5 ? -1 : 1))
      tx = stepX
      ty = stepY
    } else if (kind !== 'void') {
      const amt = 0.25 + rand() * 0.9
      if (horizontal) tx = snap(w * amt * (rand() < 0.5 ? -1 : 1))
      else ty = snap(h * amt * (rand() < 0.5 ? -1 : 1))
      if (rand() < 0.25) {
        tx += snap((rand() - 0.5) * W * 0.08)
        ty += snap((rand() - 0.5) * H * 0.08)
      }
    }

    return {
      sx,
      sy,
      w,
      h,
      kind,
      dx: 0,
      dy: 0,
      tx,
      ty,
      repeats,
      stepX,
      stepY,
      age: initialAge,
      ttl: 2200 + rand() * 5200,
      z: rand(),
      shadow: rand() < 0.55,
    }
  }

  function init(width: number, height: number) {
    W = width
    H = height
    reset()
  }

  function reset() {
    fragments = []
    for (let i = 0; i < MAX_FRAGMENTS; i++) {
      const f = spawn()
      f.age = rand() * f.ttl * 0.8
      fragments.push(f)
    }
  }

  function edgeColor(px: Uint8ClampedArray, y0: number, h: number, fromLeft: boolean) {
    let r = 0
    let g = 0
    let b = 0
    let n = 0
    const x = fromLeft ? 3 : W - 4
    for (let y = y0; y < Math.min(H, y0 + h); y += 3) {
      const i = (y * W + x) * 4
      r += px[i]
      g += px[i + 1]
      b += px[i + 2]
      n++
    }
    if (!n) return 'rgb(40,40,40)'
    return `rgb(${(r / n) | 0},${(g / n) | 0},${(b / n) | 0})`
  }

  function fillHole(out: CanvasRenderingContext2D, frame: EffectFrame, f: Fragment) {
    const fromLeft = f.sx + f.w / 2 > subjectX * W
    if (f.w <= W * 0.28) {
      const bx = fromLeft ? 0 : W - f.w
      out.drawImage(frame.source, bx, f.sy, f.w, f.h, f.sx, f.sy, f.w, f.h)
    } else {
      out.fillStyle = edgeColor(frame.pixels, f.sy, f.h, fromLeft)
      out.fillRect(f.sx, f.sy, f.w, f.h)
    }
  }

  function drawPiece(out: CanvasRenderingContext2D, frame: EffectFrame, f: Fragment, ox: number, oy: number) {
    const x = Math.round((f.sx + ox) / 2) * 2
    const y = Math.round((f.sy + oy) / 2) * 2
    if (f.shadow) {
      out.fillStyle = 'rgba(0,0,0,0.28)'
      out.fillRect(x + 2, y + 2, f.w, f.h)
    }
    out.drawImage(frame.source, f.sx, f.sy, f.w, f.h, x, y, f.w, f.h)
  }

  function render(frame: EffectFrame, out: CanvasRenderingContext2D) {
    if (frame.width !== W || frame.height !== H) init(frame.width, frame.height)
    const m = frame.motion
    subjectX += (m.centroidX - subjectX) * 0.05
    subjectY += (m.centroidY - subjectY) * 0.05

    const ageRate = 1 + m.level * 7
    const ease = 0.1 + m.level * 0.2
    for (let i = 0; i < fragments.length; i++) {
      const f = fragments[i]
      f.age += frame.delta * ageRate
      f.dx += (f.tx - f.dx) * ease
      f.dy += (f.ty - f.dy) * ease
      if (f.age > f.ttl) fragments[i] = spawn()
    }

    if (m.level > 0.35 && frame.time - lastBurst > 450) {
      lastBurst = frame.time
      const f = fragments[(rand() * fragments.length) | 0]
      const sign = rand() < 0.5 ? -1 : 1
      if (Math.abs(f.tx) >= Math.abs(f.ty)) f.tx = snap(f.tx + sign * f.w * 0.4)
      else f.ty = snap(f.ty + sign * f.h * 0.4)
      if (f.kind === 'repeat') {
        f.stepX = f.tx
        f.stepY = f.ty
      }
    }

    out.imageSmoothingEnabled = false
    out.drawImage(frame.source, 0, 0)

    const ordered = [...fragments].sort((a, b) => a.z - b.z)
    for (const f of ordered) {
      if (f.kind === 'void' || f.kind === 'cut') fillHole(out, frame, f)
    }
    for (const f of ordered) {
      if (f.kind === 'void') continue
      if (f.kind === 'repeat') {
        const progressX = f.stepX ? f.dx / f.stepX : 1
        const progressY = f.stepY ? f.dy / f.stepY : 1
        const p = Math.min(progressX, progressY)
        for (let r = f.repeats; r >= 1; r--) {
          drawPiece(out, frame, f, f.stepX * r * p, f.stepY * r * p)
        }
      } else {
        drawPiece(out, frame, f, f.dx, f.dy)
      }
    }
  }

  return { init, reset, render, dispose() { fragments = [] } }
}
