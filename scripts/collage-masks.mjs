// Derives the four photo-slot masks and placement quads from the collage
// template's chroma-green placeholders. Re-run after replacing
// public/collage/template.png with a higher-resolution version:
//   node scripts/collage-masks.mjs
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
// sharp ships with Next.js; resolve it through next so no extra dependency is needed.
const sharp = createRequire(createRequire(path.join(ROOT, 'package.json')).resolve('next/package.json'))('sharp')
const SRC = path.join(ROOT, 'public/collage/template.png')
const OUT = path.join(ROOT, 'public/collage')
const SLOTS_FILE = path.join(ROOT, 'lib/collage/slots.json')

const { data, info } = await sharp(SRC).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
const W = info.width
const H = info.height
const N = W * H
const score = new Float32Array(N)
const green = new Uint8Array(N)
for (let i = 0; i < N; i++) {
  const r = data[i * 4]
  const g = data[i * 4 + 1]
  const b = data[i * 4 + 2]
  const d = g - Math.max(r, b)
  score[i] = r < 170 ? Math.max(0, Math.min(1, (d - 50) / 110)) : 0
  green[i] = g > 150 && d > 100 && r < 140 ? 1 : 0
}

const neighbours = (p) => {
  const x = p % W
  const y = (p / W) | 0
  const out = []
  if (x > 0) out.push(p - 1)
  if (x < W - 1) out.push(p + 1)
  if (y > 0) out.push(p - W)
  if (y < H - 1) out.push(p + W)
  return out
}

const label = new Int32Array(N).fill(-1)
const comps = []
for (let s = 0; s < N; s++) {
  if (!green[s] || label[s] >= 0) continue
  const id = comps.length
  const stack = [s]
  label[s] = id
  const px = []
  while (stack.length) {
    const p = stack.pop()
    px.push(p)
    for (const q of neighbours(p)) {
      if (green[q] && label[q] < 0) {
        label[q] = id
        stack.push(q)
      }
    }
  }
  comps.push(px)
}
const big = comps.filter((px) => px.length > 400)
console.log('placeholder components:', big.map((c) => c.length))
if (big.length !== 4) throw new Error(`Expected 4 placeholders, found ${big.length}`)

const slots = big.map((px) => {
  const inComp = new Uint8Array(N)
  for (const p of px) inComp[p] = 1
  // Enclosed non-green pixels (the numbered grey discs) belong to the slot;
  // anything connected to the outside (phone body, pins, stars) does not.
  const reached = new Uint8Array(N)
  const stack = []
  const seed = (p) => {
    if (!inComp[p] && !reached[p]) {
      reached[p] = 1
      stack.push(p)
    }
  }
  for (let x = 0; x < W; x++) {
    seed(x)
    seed((H - 1) * W + x)
  }
  for (let y = 0; y < H; y++) {
    seed(y * W)
    seed(y * W + W - 1)
  }
  while (stack.length) {
    const p = stack.pop()
    for (const q of neighbours(p)) seed(q)
  }
  const core = new Uint8Array(N)
  const pts = []
  for (let p = 0; p < N; p++) {
    if (inComp[p] || !reached[p]) {
      core[p] = 1
      pts.push(p)
    }
  }
  const alpha = new Uint8Array(N)
  for (let p = 0; p < N; p++) {
    if (core[p]) {
      alpha[p] = 255
      continue
    }
    const x = p % W
    const y = (p / W) | 0
    let near1 = false
    let near2 = false
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const nx = x + dx
        const ny = y + dy
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || !core[ny * W + nx]) continue
        if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) near1 = true
        else near2 = true
      }
    }
    if (near1) alpha[p] = Math.max(170, Math.round(score[p] * 255))
    else if (near2) alpha[p] = Math.round(score[p] * 255)
  }

  let best = null
  for (let a = -45; a < 45; a += 0.25) {
    const t = (a * Math.PI) / 180
    const cs = Math.cos(t)
    const sn = Math.sin(t)
    let minU = Infinity
    let maxU = -Infinity
    let minV = Infinity
    let maxV = -Infinity
    for (const p of pts) {
      const x = p % W
      const y = (p / W) | 0
      const u = x * cs + y * sn
      const v = -x * sn + y * cs
      if (u < minU) minU = u
      if (u > maxU) maxU = u
      if (v < minV) minV = v
      if (v > maxV) maxV = v
    }
    const area = (maxU - minU) * (maxV - minV)
    if (!best || area < best.area) best = { area, a, minU, maxU, minV, maxV }
  }
  const t = (best.a * Math.PI) / 180
  const cs = Math.cos(t)
  const sn = Math.sin(t)
  const toXY = (u, v) => [u * cs - v * sn, u * sn + v * cs]
  const quad = [
    toXY(best.minU, best.minV),
    toXY(best.maxU + 1, best.minV),
    toXY(best.maxU + 1, best.maxV + 1),
    toXY(best.minU, best.maxV + 1),
  ].map(([x, y]) => [+(x / W).toFixed(5), +(y / H).toFixed(5)])
  let cx = 0
  for (const p of pts) cx += p % W
  return { cx: cx / pts.length / W, angle: best.a, quad, alpha, size: pts.length }
})

// Reference numbering: 1 upper-left print, 2 phone screen, 3 right print, 4 keychain screen.
slots.sort((a, b) => b.size - a.size)
const [bigA, bigB, mid, small] = slots
const ordered = bigA.cx < bigB.cx ? [bigA, mid, bigB, small] : [bigB, mid, bigA, small]

await Promise.all(
  ordered.map((s, i) => {
    const rgba = Buffer.alloc(N * 4, 255)
    for (let p = 0; p < N; p++) rgba[p * 4 + 3] = s.alpha[p]
    console.log(`slot ${i + 1}: ${s.size}px, ${s.angle}°`)
    return sharp(rgba, { raw: { width: W, height: H, channels: 4 } }).png().toFile(path.join(OUT, `mask-${i + 1}.png`))
  }),
)
fs.mkdirSync(path.dirname(SLOTS_FILE), { recursive: true })
fs.writeFileSync(SLOTS_FILE, `${JSON.stringify({ width: W, height: H, slots: ordered.map((s) => s.quad) }, null, 2)}\n`)
console.log('wrote', SLOTS_FILE)
