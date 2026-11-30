import { createRandom, fbm } from './noise'
import type { EffectFrame, VisualEffect } from './types'

/**
 * EFFECT 01 — DATA CORRUPTION
 *
 * A software datamosh. The previous *output* is kept as a stale reference
 * frame. Per 16×16 macroblock we estimate a motion vector on a quarter-res
 * luma plane and, in moving blocks, re-apply that (amplified) vector to the
 * stale reference instead of the fresh frame — exactly what happens when a
 * video decoder loses its I-frames. Blocks carry a small state machine so
 * corruption persists, evolves and slowly heals when the sitter stops moving.
 */

const BLOCK = 16
const LOW = 4
const SEARCH = 3
const HISTORY = 6

const enum State {
  Clean = 0,
  Smear = 1,
  Trail = 2,
  Repeat = 3,
  Color = 4,
  Crush = 5,
  Hold = 6,
}

interface Band {
  y: number
  h: number
  shift: number
  stretch: boolean
  life: number
}

interface Streak {
  x: number
  w: number
  y0: number
  len: number
  life: number
}

export function createDataCorruption(): VisualEffect {
  let W = 0
  let H = 0
  let BW = 0
  let BH = 0
  let LW = 0
  let LH = 0
  let mosh = new Uint32Array(0)
  let next: Uint32Array = new Uint32Array(0)
  let nextBytes: Uint8ClampedArray = new Uint8ClampedArray(0)
  let history: Uint32Array[] = []
  let histCursor = 0
  let histFilled = 0
  let lowPrev = new Float32Array(0)
  let lowCur = new Float32Array(0)
  let state = new Uint8Array(0)
  let life = new Uint8Array(0)
  let paramA = new Int16Array(0)
  let paramB = new Int16Array(0)
  let mvx = new Int8Array(0)
  let mvy = new Int8Array(0)
  let energy = new Float32Array(0)
  let rowBuf = new Uint32Array(0)
  let output: ImageData | null = null
  let bands: Band[] = []
  let streaks: Streak[] = []
  let primed = false
  let intensity = 0
  const rand = createRandom(1337)

  function init(width: number, height: number) {
    W = width
    H = height
    BW = Math.ceil(W / BLOCK)
    BH = Math.ceil(H / BLOCK)
    LW = Math.floor(W / LOW)
    LH = Math.floor(H / LOW)
    mosh = new Uint32Array(W * H)
    output = new ImageData(W, H)
    nextBytes = output.data
    next = new Uint32Array(nextBytes.buffer)
    history = Array.from({ length: HISTORY }, () => new Uint32Array(W * H))
    lowPrev = new Float32Array(LW * LH)
    lowCur = new Float32Array(LW * LH)
    const n = BW * BH
    state = new Uint8Array(n)
    life = new Uint8Array(n)
    paramA = new Int16Array(n)
    paramB = new Int16Array(n)
    mvx = new Int8Array(n)
    mvy = new Int8Array(n)
    energy = new Float32Array(n)
    rowBuf = new Uint32Array(W)
    reset()
  }

  function reset() {
    primed = false
    histFilled = 0
    histCursor = 0
    state.fill(0)
    life.fill(0)
    bands = []
    streaks = []
    intensity = 0
  }

  function computeLowLuma(px: Uint8ClampedArray) {
    for (let ly = 0; ly < LH; ly++) {
      const y = ly * LOW + 1
      for (let lx = 0; lx < LW; lx++) {
        const x = lx * LOW + 1
        const i = (y * W + x) * 4
        const j = i + (W + 2) * 4
        lowCur[ly * LW + lx] =
          (px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11 +
            px[j] * 0.3 + px[j + 1] * 0.59 + px[j + 2] * 0.11) * 0.5
      }
    }
  }

  function blockSad(lx0: number, ly0: number, dx: number, dy: number) {
    let sad = 0
    const size = BLOCK / LOW
    for (let j = 0; j < size; j++) {
      const cy = ly0 + j
      const py = cy + dy
      if (cy >= LH || py < 0 || py >= LH) return Infinity
      for (let i = 0; i < size; i++) {
        const cx = lx0 + i
        const pxx = cx + dx
        if (cx >= LW || pxx < 0 || pxx >= LW) return Infinity
        sad += Math.abs(lowCur[cy * LW + cx] - lowPrev[py * LW + pxx])
      }
    }
    return sad
  }

  function estimateMotion() {
    const size = BLOCK / LOW
    const norm = 1 / (size * size * 255)
    for (let by = 0; by < BH; by++) {
      for (let bx = 0; bx < BW; bx++) {
        const b = by * BW + bx
        const lx0 = bx * size
        const ly0 = by * size
        const zero = blockSad(lx0, ly0, 0, 0)
        const e = Number.isFinite(zero) ? zero * norm : 0
        energy[b] = energy[b] * 0.5 + e * 0.5
        if (e < 0.03) {
          mvx[b] = 0
          mvy[b] = 0
          continue
        }
        let best = zero
        let bdx = 0
        let bdy = 0
        for (let dy = -SEARCH; dy <= SEARCH; dy++) {
          for (let dx = -SEARCH; dx <= SEARCH; dx++) {
            if (dx === 0 && dy === 0) continue
            const s = blockSad(lx0, ly0, dx, dy)
            if (s < best) {
              best = s
              bdx = dx
              bdy = dy
            }
          }
        }
        mvx[b] = bdx
        mvy[b] = bdy
      }
    }
    const tmp = lowPrev
    lowPrev = lowCur
    lowCur = tmp
  }

  function chooseState(b: number, s: number) {
    const e = energy[b]
    const k = s * (0.1 + intensity * 1.15)
    const r = rand()
    const prev = state[b]
    if (e > 0.028 && r < k * (0.55 + e * 7)) {
      state[b] = State.Smear
      life[b] = 2 + ((rand() * 6) | 0)
      paramA[b] = 2 + ((rand() * 3) | 0)
      return
    }
    const r2 = rand()
    if (r2 < k * 0.035 && histFilled > 2) {
      state[b] = State.Trail
      life[b] = 6 + ((rand() * 18) | 0)
      paramA[b] = 1 + ((rand() * (histFilled - 1)) | 0)
    } else if (r2 < k * 0.065) {
      state[b] = State.Repeat
      life[b] = 4 + ((rand() * 14) | 0)
      paramA[b] = ((rand() * 7) | 0) - 3 || 1
      paramB[b] = rand() < 0.7 ? 0 : ((rand() * 3) | 0) - 1
    } else if (r2 < k * 0.08) {
      state[b] = State.Color
      life[b] = 6 + ((rand() * 26) | 0)
      paramA[b] = (rand() * 4) | 0
    } else if (r2 < k * 0.12) {
      state[b] = State.Crush
      life[b] = 3 + ((rand() * 10) | 0)
    } else if (prev !== State.Clean && prev !== State.Hold) {
      state[b] = State.Hold
      life[b] = 8 + ((rand() * 24) | 0)
    } else if (prev === State.Hold) {
      state[b] = rand() < 0.3 + (1 - intensity) * 0.5 ? State.Clean : State.Hold
      life[b] = 4 + ((rand() * 10) | 0)
    } else {
      state[b] = State.Clean
      life[b] = 0
    }
  }

  function applyBlock(b: number, bx: number, by: number, cur: Uint32Array, px: Uint8ClampedArray) {
    const x0 = bx * BLOCK
    const y0 = by * BLOCK
    const x1 = Math.min(W, x0 + BLOCK)
    const y1 = Math.min(H, y0 + BLOCK)
    switch (state[b]) {
      case State.Clean: {
        for (let y = y0; y < y1; y++) {
          const row = y * W
          for (let x = x0; x < x1; x++) next[row + x] = cur[row + x]
        }
        return
      }
      case State.Smear: {
        const amp = paramA[b]
        let dx = mvx[b] * LOW * amp
        let dy = mvy[b] * LOW * amp
        if (dx === 0 && dy === 0) dy = -(2 + ((energy[b] * 30) | 0))
        const bleed = 0.06 + (1 - intensity) * 0.08
        const keep = 1 - bleed
        for (let y = y0; y < y1; y++) {
          const sy = Math.min(H - 1, Math.max(0, y + dy))
          const row = y * W
          const srow = sy * W
          for (let x = x0; x < x1; x++) {
            const sx = Math.min(W - 1, Math.max(0, x + dx))
            const m = mosh[srow + sx]
            const c = cur[row + x]
            next[row + x] = blend(m, c, keep, bleed)
          }
        }
        return
      }
      case State.Hold: {
        const a = 0.05 + (1 - intensity) * 0.14
        const k = 1 - a
        for (let y = y0; y < y1; y++) {
          const row = y * W
          for (let x = x0; x < x1; x++) {
            next[row + x] = blend(mosh[row + x], cur[row + x], k, a)
          }
        }
        return
      }
      case State.Trail: {
        const idx = (histCursor - paramA[b] + HISTORY * 4) % HISTORY
        const old = history[idx]
        for (let y = y0; y < y1; y++) {
          const row = y * W
          for (let x = x0; x < x1; x++) next[row + x] = old[row + x]
        }
        return
      }
      case State.Repeat: {
        const sbx = Math.min(BW - 1, Math.max(0, bx + paramA[b]))
        const sby = Math.min(BH - 1, Math.max(0, by + paramB[b]))
        const ox = sbx * BLOCK - x0
        const oy = sby * BLOCK - y0
        for (let y = y0; y < y1; y++) {
          const sy = Math.min(H - 1, y + oy)
          const row = y * W
          for (let x = x0; x < x1; x++) {
            const sx = Math.min(W - 1, x + ox)
            next[row + x] = mosh[sy * W + sx]
          }
        }
        return
      }
      case State.Color: {
        const pal = paramA[b]
        for (let y = y0; y < y1; y++) {
          const row = y * W
          for (let x = x0; x < x1; x++) {
            const i = (row + x) * 4
            const l = px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11
            let r: number, g: number, bl: number
            if (pal === 0) {
              r = l * 0.25
              g = l * 1.15 + 28
              bl = l * 0.35
            } else if (pal === 1) {
              r = l * 1.1 + 34
              g = l * 0.2
              bl = l * 0.95 + 26
            } else if (pal === 2) {
              r = px[i + 2]
              g = px[i]
              bl = px[i + 1]
            } else {
              r = (px[i] >> 5) << 5
              g = 255 - ((px[i + 1] >> 5) << 5)
              bl = (px[i + 2] >> 4) << 4
            }
            next[row + x] = pack(r, g, bl)
          }
        }
        return
      }
      case State.Crush: {
        for (let y = y0; y < y1; y += 4) {
          for (let x = x0; x < x1; x += 4) {
            let r = 0
            let g = 0
            let bl = 0
            let n = 0
            const ye = Math.min(y1, y + 4)
            const xe = Math.min(x1, x + 4)
            for (let yy = y; yy < ye; yy++) {
              for (let xx = x; xx < xe; xx++) {
                const i = (yy * W + xx) * 4
                r += px[i]
                g += px[i + 1]
                bl += px[i + 2]
                n++
              }
            }
            const c = pack(((r / n) >> 4) << 4, ((g / n) >> 4) << 4, ((bl / n) >> 4) << 4)
            for (let yy = y; yy < ye; yy++) {
              for (let xx = x; xx < xe; xx++) next[yy * W + xx] = c
            }
          }
        }
        return
      }
    }
  }

  function spawnGlitches(frame: EffectFrame) {
    const cy = frame.motion.centroidY * H
    if (bands.length < 5 && rand() < 0.015 + intensity * 0.2) {
      const near = rand() < 0.65
      const y = near ? cy + (rand() - 0.5) * H * 0.6 : rand() * H
      bands.push({
        y: Math.max(0, Math.min(H - 2, y | 0)),
        h: 2 + ((rand() * (8 + intensity * 30)) | 0),
        shift: ((rand() < 0.5 ? -1 : 1) * (8 + rand() * (20 + intensity * 140))) | 0,
        stretch: rand() < 0.35,
        life: 3 + ((rand() * 16) | 0),
      })
    }
    if (streaks.length < 4 && rand() < 0.008 + intensity * 0.09) {
      const cx = frame.motion.centroidX * W
      streaks.push({
        x: Math.max(0, Math.min(W - 8, (cx + (rand() - 0.5) * W * 0.7) | 0)),
        w: 4 + ((rand() * 40) | 0),
        y0: (rand() * H * 0.8) | 0,
        len: 20 + ((rand() * (60 + intensity * 200)) | 0),
        life: 3 + ((rand() * 12) | 0),
      })
    }
  }

  function applyBands() {
    for (const band of bands) {
      const y1 = Math.min(H, band.y + band.h)
      for (let y = band.y; y < y1; y++) {
        const row = y * W
        if (band.stretch) {
          const x0 = band.shift > 0 ? band.shift : W + band.shift
          const anchor = next[row + Math.max(0, Math.min(W - 1, x0))]
          if (band.shift > 0) for (let x = x0; x < W; x++) next[row + x] = anchor
          else for (let x = 0; x < x0; x++) next[row + x] = anchor
        } else {
          rowBuf.set(next.subarray(row, row + W))
          for (let x = 0; x < W; x++) {
            let sx = x - band.shift
            if (sx < 0) sx += W
            else if (sx >= W) sx -= W
            next[row + x] = rowBuf[sx]
          }
        }
      }
      band.life--
    }
    bands = bands.filter((b) => b.life > 0)

    for (const s of streaks) {
      const yEnd = Math.min(H, s.y0 + s.len)
      const src = s.y0 * W
      const xEnd = Math.min(W, s.x + s.w)
      for (let y = s.y0 + 1; y < yEnd; y++) {
        const row = y * W
        for (let x = s.x; x < xEnd; x++) next[row + x] = next[src + x]
      }
      s.life--
    }
    streaks = streaks.filter((s) => s.life > 0)
  }

  function scatterArtifacts(frame: EffectFrame, cur: Uint32Array) {
    const seedRand = createRandom(((frame.frameIndex / 3) | 0) * 9973)
    const count = (6 + intensity * 70) | 0
    for (let n = 0; n < count; n++) {
      const size = 1 + ((seedRand() * 4) | 0)
      const x = (seedRand() * (W - size)) | 0
      const y = (seedRand() * (H - size)) | 0
      const sx = (seedRand() * W) | 0
      const sy = (seedRand() * H) | 0
      const c = seedRand() < 0.5 ? cur[sy * W + sx] : invertish(cur[y * W + x])
      for (let yy = y; yy < y + size; yy++) {
        for (let xx = x; xx < x + size * 2; xx++) {
          if (xx < W) next[yy * W + xx] = c
        }
      }
    }
  }

  function render(frame: EffectFrame, out: CanvasRenderingContext2D) {
    if (!output || frame.width !== W || frame.height !== H) init(frame.width, frame.height)
    const px = frame.pixels
    const cur = new Uint32Array(px.buffer, px.byteOffset, W * H)
    intensity += (Math.min(1, frame.motion.level * 1.7) - intensity) * 0.15

    computeLowLuma(px)
    if (!primed) {
      mosh.set(cur)
      lowPrev.set(lowCur)
      for (const h of history) h.set(cur)
      histFilled = 1
      primed = true
    }
    estimateMotion()

    const t = frame.time
    for (let by = 0; by < BH; by++) {
      for (let bx = 0; bx < BW; bx++) {
        const b = by * BW + bx
        const f = fbm(bx * 0.16 + t * 0.00004, by * 0.2 - t * 0.000025, 3, 11)
        const s = Math.min(1, Math.max(0, (f - 0.32) * 3.2))
        if (life[b] > 0) life[b]--
        else chooseState(b, s)
        applyBlock(b, bx, by, cur, px)
      }
    }

    spawnGlitches(frame)
    applyBands()
    scatterArtifacts(frame, cur)

    mosh.set(next)
    if (frame.frameIndex % 4 === 0) {
      histCursor = (histCursor + 1) % HISTORY
      history[histCursor].set(cur)
      histFilled = Math.min(HISTORY, histFilled + 1)
    }
    if (output) out.putImageData(output, 0, 0)
  }

  return {
    init,
    reset,
    render,
    dispose() {
      output = null
      history = []
    },
  }
}

function pack(r: number, g: number, b: number) {
  const rr = r < 0 ? 0 : r > 255 ? 255 : r | 0
  const gg = g < 0 ? 0 : g > 255 ? 255 : g | 0
  const bb = b < 0 ? 0 : b > 255 ? 255 : b | 0
  return (0xff000000 | (bb << 16) | (gg << 8) | rr) >>> 0
}

function blend(a: number, b: number, ka: number, kb: number) {
  return pack(
    (a & 0xff) * ka + (b & 0xff) * kb,
    ((a >>> 8) & 0xff) * ka + ((b >>> 8) & 0xff) * kb,
    ((a >>> 16) & 0xff) * ka + ((b >>> 16) & 0xff) * kb,
  )
}

function invertish(c: number) {
  const r = c & 0xff
  const g = (c >>> 8) & 0xff
  const b = (c >>> 16) & 0xff
  return pack(g, 255 - r, b * 0.5 + 100)
}
