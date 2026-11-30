import type { FaceLandmarker } from '@mediapipe/tasks-vision'
import { createFaceLandmarker } from '@/lib/vision/mediapipe'
import { EFFECTS } from './index'
import type { EffectFrame, FaceData, MotionInfo, VisualEffect } from './types'

export type FaceModelStatus = 'idle' | 'loading' | 'ready' | 'error'

export interface EngineStatus {
  faceModel: FaceModelStatus
  faceFound: boolean
  fps: number
}

const QUALITY_LEVELS: [number, number][] = [
  [640, 480],
  [480, 360],
]
const MOTION_W = 40
const MOTION_H = 30
const FACE_INTERVAL_MS = 50

/**
 * Owns the render loop. Keeps the raw webcam frame (`source`) separate from
 * the processed output canvas, runs shared motion analysis, schedules face
 * landmark detection only when the active effect asks for it, and adapts the
 * processing resolution if the device cannot keep up.
 */
export class EffectEngine {
  private manualFace: {x:number;y:number}|undefined
  private lastSeen=0
  private image: HTMLImageElement | null = null
  private video: HTMLVideoElement
  private output: HTMLCanvasElement
  private outCtx: CanvasRenderingContext2D
  private source: HTMLCanvasElement
  private sourceCtx: CanvasRenderingContext2D
  private width = 0
  private height = 0
  private quality = 0
  private effects = new Map<number, VisualEffect>()
  private activeIndex = 0
  private raf = 0
  private running = false
  private lastTime = 0
  private frameIndex = 0
  private rendered = false
  hasFrame() { return this.rendered }
  private motionPrev = new Float32Array(MOTION_W * MOTION_H)
  private motion: MotionInfo = {
    level: 0,
    grid: new Float32Array(MOTION_W * MOTION_H),
    gridW: MOTION_W,
    gridH: MOTION_H,
    centroidX: 0.5,
    centroidY: 0.45,
  }
  private faceLandmarker: FaceLandmarker | null = null
  private faceStatus: FaceModelStatus = 'idle'
  private face: FaceData | null = null
  private lastFaceTime = 0
  private lastFaceTs = 0
  private frameTimes: number[] = []
  private slowStreak = 0
  private lastStatusEmit = 0
  private variantIds = new Map<number, string>()
  private disposed = false

  constructor(
    video: HTMLVideoElement,
    output: HTMLCanvasElement,
    private onStatus: (status: EngineStatus) => void,
  ) {
    this.video = video
    this.output = output
    this.outCtx = output.getContext('2d', { alpha: false })!
    this.source = document.createElement('canvas')
    this.sourceCtx = this.source.getContext('2d', { willReadFrequently: true, alpha: false })!
    this.applyQuality(0)
  }

  private applyQuality(level: number) {
    this.rendered = false
    this.quality = level
    const [w, h] = QUALITY_LEVELS[level]
    this.width = w
    this.height = h
    this.source.width = w
    this.source.height = h
    this.output.width = w
    this.output.height = h
    for (const effect of this.effects.values()) effect.init(w, h)
  }

  private getEffect(index: number) {
    let effect = this.effects.get(index)
    if (!effect) {
      effect = EFFECTS[index].create()
      effect.init(this.width, this.height)
      const variant = this.variantIds.get(index)
      if (variant) effect.setVariant?.(variant)
      this.effects.set(index, effect)
    }
    return effect
  }

  setEffect(index: number) {
    if (index === this.activeIndex && this.effects.has(index)) return
    this.activeIndex = index
    this.getEffect(index).reset()
    if (EFFECTS[index].requiresFace) void this.ensureFaceModel()
  }

  setVariant(index: number, variantId: string) {
    this.variantIds.set(index, variantId)
    this.effects.get(index)?.setVariant?.(variantId)
  }

  private async ensureFaceModel() {
    if (this.faceStatus === 'loading' || this.faceStatus === 'ready') return
    this.faceStatus = 'loading'
    this.emitStatus(true)
    try {
      const landmarker = await createFaceLandmarker()
      if (this.disposed) {
        landmarker.close()
        return
      }
      this.faceLandmarker = landmarker
      this.faceStatus = 'ready'
    } catch (error) {
      console.error('[photo-booth] Face landmarker failed to load', error)
      this.faceStatus = 'error'
    }
    this.emitStatus(true)
  }

  start() {
    if (this.running) return
    this.running = true
    this.lastTime = performance.now()
    const loop = (now: number) => {
      if (!this.running) return
      this.raf = requestAnimationFrame(loop)
      this.tick(now)
    }
    this.raf = requestAnimationFrame(loop)
  }

  stop() {
    this.running = false
    cancelAnimationFrame(this.raf)
  }

  setManualFace(x:number,y:number){this.manualFace={x,y}}
  clearManualFace(){this.manualFace=undefined}
  setImage(image: HTMLImageElement | null) {
    this.image = image
    this.manualFace=undefined
    this.lastSeen=0
    this.face = null
    this.lastFaceTime = 0
    this.getEffect(this.activeIndex).reset()
  }

  private captureFrame() {
    const v = this.video
    if (this.image) {
      const im = this.image
      const scale = Math.min(this.width / im.naturalWidth, this.height / im.naturalHeight)
      const w = im.naturalWidth * scale, h = im.naturalHeight * scale
      this.sourceCtx.fillStyle = "#fff"
      this.sourceCtx.fillRect(0, 0, this.width, this.height)
      this.sourceCtx.drawImage(im, (this.width-w)/2, (this.height-h)/2, w, h)
      return this.sourceCtx.getImageData(0,0,this.width,this.height).data
    }
    const vw = v.videoWidth
    const vh = v.videoHeight
    const targetAspect = this.width / this.height
    let sw = vw
    let sh = vh
    if (vw / vh > targetAspect) sw = vh * targetAspect
    else sh = vw / targetAspect
    const sx = (vw - sw) / 2
    const sy = (vh - sh) / 2
    const ctx = this.sourceCtx
    ctx.setTransform(-1, 0, 0, 1, this.width, 0)
    ctx.drawImage(v, sx, sy, sw, sh, 0, 0, this.width, this.height)
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    return ctx.getImageData(0, 0, this.width, this.height).data
  }

  private analyseMotion(px: Uint8ClampedArray) {
    const { width: W, height: H } = this
    const grid = this.motion.grid
    const stepX = W / MOTION_W
    const stepY = H / MOTION_H
    let total = 0
    let wx = 0
    let wy = 0
    for (let gy = 0; gy < MOTION_H; gy++) {
      for (let gx = 0; gx < MOTION_W; gx++) {
        const x = Math.floor(gx * stepX + stepX / 2)
        const y = Math.floor(gy * stepY + stepY / 2)
        const i = (y * W + x) * 4
        const l = px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11
        const g = gy * MOTION_W + gx
        const d = Math.abs(l - this.motionPrev[g]) / 255
        this.motionPrev[g] = l
        const e = d < 0.04 ? 0 : d
        grid[g] = grid[g] * 0.6 + e * 0.4
        total += e
        wx += e * gx
        wy += e * gy
      }
    }
    const n = MOTION_W * MOTION_H
    const raw = Math.min(1, (total / n) * 9)
    const m = this.motion
    m.level += (raw - m.level) * (raw > m.level ? 0.35 : 0.06)
    if (total > 0.5) {
      m.centroidX += (wx / total / MOTION_W - m.centroidX) * 0.15
      m.centroidY += (wy / total / MOTION_H - m.centroidY) * 0.15
    }
  }

  private detectFace(now: number) {
    if (!this.faceLandmarker || now - this.lastFaceTime < FACE_INTERVAL_MS) return
    this.lastFaceTime = now
    const ts = Math.max(this.lastFaceTs + 1, Math.round(now))
    this.lastFaceTs = ts
    try {
      const result = this.faceLandmarker.detectForVideo(this.source, ts)
      const lms = result.faceLandmarks?.[0]
      if(lms){this.face={landmarks:lms};this.lastSeen=now}else if(now-this.lastSeen>650)this.face=null
    } catch (error) {
      console.warn('[photo-booth] Face detection error', error)
      this.face = null
    }
  }

  private tick(now: number) {
    const v = this.video
    if (!this.image && (v.readyState < 2 || !v.videoWidth)) return
    const delta = Math.min(100, now - this.lastTime)
    this.lastTime = now
    const started = performance.now()

    const pixels = this.captureFrame()
    this.analyseMotion(pixels)

    const def = EFFECTS[this.activeIndex]
    if (def.requiresFace) this.detectFace(now)

    const frame: EffectFrame = {
      width: this.width,
      height: this.height,
      source: this.source,
      pixels,
      time: now,
      delta,
      frameIndex: this.frameIndex++,
      motion: this.motion,
      manualFace: this.manualFace,
      face: def.requiresFace ? this.face : null,
    }
    this.getEffect(this.activeIndex).render(frame, this.outCtx)
    this.rendered = true

    this.trackPerformance(performance.now() - started, delta)
    this.emitStatus(false)
  }

  private trackPerformance(cost: number, delta: number) {
    this.frameTimes.push(delta)
    if (this.frameTimes.length > 60) this.frameTimes.shift()
    if (cost > 30) this.slowStreak++
    else this.slowStreak = Math.max(0, this.slowStreak - 1)
    if (this.slowStreak > 90 && this.quality < QUALITY_LEVELS.length - 1) {
      this.slowStreak = 0
      this.applyQuality(this.quality + 1)
    }
  }

  private emitStatus(force: boolean) {
    const now = performance.now()
    if (!force && now - this.lastStatusEmit < 500) return
    this.lastStatusEmit = now
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / (this.frameTimes.length || 1)
    this.onStatus({
      faceModel: this.faceStatus,
      faceFound: !!this.face,
      fps: avg ? Math.round(1000 / avg) : 0,
    })
  }

  /** PNG of the processed canvas only — never the raw feed or UI. */
  capture(): Promise<Blob | null> {
    return new Promise((resolve) => this.output.toBlob((b) => resolve(b), 'image/png'))
  }

  dispose() {
    this.disposed = true
    this.stop()
    for (const effect of this.effects.values()) effect.dispose()
    this.effects.clear()
    this.faceLandmarker?.close()
    this.faceLandmarker = null
  }
}
