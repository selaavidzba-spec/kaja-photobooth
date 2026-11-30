import { fbm, hash2, valueNoise } from './noise'
import type { EffectFrame, EffectVariant, VisualEffect } from './types'

/**
 * EFFECT 04 — PRINTED MATTER
 *
 * Single-ink risograph simulation. All textures (stochastic screen, paper
 * fibre, ink density, erosion speckle) are generated once per resolution so
 * the print surface stays spatially stable; only the photographic tone map
 * changes from frame to frame.
 */

export const PRINT_VARIANTS: EffectVariant[] = [
  { id: 'pink-green', label: 'Pink / Green', colors: ['#FFA6D7', '#329E61'] },
  { id: 'ivory-cobalt', label: 'Ivory / Cobalt', colors: ['#F4EEDC', '#1F4FB4'] },
  { id: 'yellow-red', label: 'Yellow / Red', colors: ['#F8EBA0', '#A3191F'] },
  { id: 'white-black', label: 'Off-white / Black', colors: ['#F1EFEA', '#151515'] },
  { id: 'blue-burgundy', label: 'Blue / Burgundy', colors: ['#BFDDF2', '#6A1530'] },
]

function hexToRgb(hex: string): [number, number, number] {
  const v = parseInt(hex.slice(1), 16)
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
}

export function createPrintedMatter(): VisualEffect {
  let W = 0
  let H = 0
  let threshold = new Float32Array(0)
  let paper = new Float32Array(0)
  let density = new Float32Array(0)
  let erosion = new Float32Array(0)
  let lum = new Float32Array(0)
  let blur = new Float32Array(0)
  let mask = new Uint8Array(0)
  let output: ImageData | null = null
  let primed = false
  let lo = 30
  let hi = 220
  const hist = new Uint32Array(256)
  let paperRgb = hexToRgb(PRINT_VARIANTS[0].colors[0])
  let inkRgb = hexToRgb(PRINT_VARIANTS[0].colors[1])

  function buildTextures() {
    const n = W * H
    threshold = new Float32Array(n)
    paper = new Float32Array(n)
    density = new Float32Array(n)
    erosion = new Float32Array(n)

    // Stochastic grain: clustered white noise, then histogram-equalised so
    // tone reproduction stays linear.
    const raw = new Float32Array(n)
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) raw[y * W + x] = hash2(x, y, 3)
    }
    const clustered = new Float32Array(n)
    const angle = Math.PI / 4
    const ca = Math.cos(angle)
    const sa = Math.sin(angle)
    const period = 4.2
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let s = 0
        let c = 0
        for (let j = -1; j <= 1; j++) {
          const yy = y + j
          if (yy < 0 || yy >= H) continue
          for (let i = -1; i <= 1; i++) {
            const xx = x + i
            if (xx < 0 || xx >= W) continue
            s += raw[yy * W + xx] * (i === 0 && j === 0 ? 2 : 1)
            c += i === 0 && j === 0 ? 2 : 1
          }
        }
        const u = (x * ca + y * sa) / period
        const v = (-x * sa + y * ca) / period
        const dot = (Math.cos(u * Math.PI * 2) + Math.cos(v * Math.PI * 2)) * 0.25 + 0.5
        clustered[y * W + x] = (s / c) * 0.62 + raw[y * W + x] * 0.18 + dot * 0.2
      }
    }
    const BINS = 4096
    const bins = new Uint32Array(BINS)
    for (let i = 0; i < n; i++) bins[Math.min(BINS - 1, (clustered[i] * BINS) | 0)]++
    const cdf = new Float32Array(BINS)
    let running = 0
    for (let b = 0; b < BINS; b++) {
      cdf[b] = (running + bins[b] * 0.5) / n
      running += bins[b]
    }
    for (let i = 0; i < n; i++) threshold[i] = cdf[Math.min(BINS - 1, (clustered[i] * BINS) | 0)]

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x
        const fibre = valueNoise(x * 0.35, y * 0.04, 7) * 0.5 + valueNoise(x * 0.05, y * 0.4, 8) * 0.5
        const tooth = hash2(x, y, 9)
        const cloud = fbm(x / 90, y / 90, 3, 10)
        paper[i] = (fibre - 0.5) * 0.06 + (tooth - 0.5) * 0.05 + (cloud - 0.5) * 0.05

        const uneven = fbm(x / 160 + 3.1, y / 130 + 1.7, 3, 21)
        const roller = valueNoise(0.5, y / 26, 22) * 0.5 + valueNoise(x / 300, y / 6, 23) * 0.5
        density[i] = 0.7 + uneven * 0.24 + roller * 0.08

        const speck = fbm(x / 2.2, y / 2.2, 2, 31)
        const pin = hash2(x, y, 33)
        erosion[i] = speck * 0.75 + pin * 0.25 + (cloud - 0.5) * 0.15
      }
    }
  }

  function init(width: number, height: number) {
    W = width
    H = height
    lum = new Float32Array(W * H)
    blur = new Float32Array(W * H)
    mask = new Uint8Array(W * H)
    output = new ImageData(W, H)
    buildTextures()
    reset()
  }

  function reset() {
    primed = false
  }

  function setVariant(id: string) {
    const v = PRINT_VARIANTS.find((p) => p.id === id)
    if (!v) return
    paperRgb = hexToRgb(v.colors[0])
    inkRgb = hexToRgb(v.colors[1])
  }

  function render(frame: EffectFrame, out: CanvasRenderingContext2D) {
    if (!output || frame.width !== W || frame.height !== H) init(frame.width, frame.height)
    const px = frame.pixels
    const n = W * H
    const keep = primed ? 0.45 : 0
    hist.fill(0)
    for (let i = 0, j = 0; i < n; i++, j += 4) {
      const l = px[j] * 0.299 + px[j + 1] * 0.587 + px[j + 2] * 0.114
      lum[i] = lum[i] * keep + l * (1 - keep)
    }
    primed = true

    // 3×3 box blur to knock out fine photographic detail.
    for (let y = 0; y < H; y++) {
      const y0 = y > 0 ? y - 1 : y
      const y1 = y < H - 1 ? y + 1 : y
      for (let x = 0; x < W; x++) {
        const x0 = x > 0 ? x - 1 : x
        const x1 = x < W - 1 ? x + 1 : x
        const v =
          (lum[y0 * W + x0] + lum[y0 * W + x] + lum[y0 * W + x1] +
            lum[y * W + x0] + lum[y * W + x] * 2 + lum[y * W + x1] +
            lum[y1 * W + x0] + lum[y1 * W + x] + lum[y1 * W + x1]) / 10
        blur[y * W + x] = v
        hist[v | 0]++
      }
    }

    let acc = 0
    let pLo = 0
    let pHi = 255
    for (let i = 0; i < 256; i++) {
      acc += hist[i]
      if (acc < n * 0.03) pLo = i
      if (acc < n * 0.985) pHi = i
    }
    lo += (pLo - lo) * 0.08
    hi += (Math.max(pLo + 40, pHi) - hi) * 0.08
    const range = 1 / Math.max(30, hi - lo)

    for (let i = 0; i < n; i++) {
      let v = (blur[i] - lo) * range
      v = v < 0 ? 0 : v > 1 ? 1 : v
      let d = 1 - v
      d = (d - 0.48) * 1.75 + 0.5
      d = d < 0 ? 0 : d > 1 ? 1 : d
      d = d * d * (3 - 2 * d)
      const t = threshold[i] + paper[i] * 2.2
      let ink = d > t ? 1 : 0
      if (ink && erosion[i] > 0.8 - (1 - d) * 0.25) ink = 0
      mask[i] = ink
    }

    const data = output!.data
    const [pr, pg, pb] = paperRgb
    const [ir, ig, ib] = inkRgb
    const mr = (ir * pr) / 255
    const mg = (ig * pg) / 255
    const mb = (ib * pb) / 255
    const er = ir * 0.72 + mr * 0.28
    const eg = ig * 0.72 + mg * 0.28
    const eb = ib * 0.72 + mb * 0.28

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x
        let ink = mask[i]
        if (x > 0 && x < W - 1 && y > 0 && y < H - 1) {
          const nb = mask[i - 1] + mask[i + 1] + mask[i - W] + mask[i + W]
          if (ink && nb <= 1 && erosion[i] > 0.45) ink = 0
          else if (!ink && nb >= 3 && erosion[i] < 0.3) ink = 1
        }
        const p = 1 + paper[i]
        const j = i * 4
        if (ink) {
          const a = density[i] * (0.9 + (threshold[i] - 0.5) * 0.12)
          const shade = 1 + paper[i] * 0.6
          data[j] = (pr * p * (1 - a) + er * a) * shade
          data[j + 1] = (pg * p * (1 - a) + eg * a) * shade
          data[j + 2] = (pb * p * (1 - a) + eb * a) * shade
        } else {
          data[j] = pr * p
          data[j + 1] = pg * p
          data[j + 2] = pb * p
        }
        data[j + 3] = 255
      }
    }
    out.putImageData(output!, 0, 0)
  }

  return {
    init,
    reset,
    render,
    setVariant,
    dispose() {
      output = null
    },
  }
}
