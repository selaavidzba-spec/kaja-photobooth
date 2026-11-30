export interface Landmark {
  x: number
  y: number
  z: number
}

/** Face landmarks normalised to the processing canvas (already mirrored). */
export interface FaceData {
  landmarks: Landmark[]
}

export interface MotionInfo {
  /** Smoothed global motion, 0 (still) – 1 (very active). */
  level: number
  /** Per-cell motion energy (0–1), row-major gridW × gridH. */
  grid: Float32Array
  gridW: number
  gridH: number
  /** Motion-weighted centre of activity, normalised 0–1. */
  centroidX: number
  centroidY: number
}

export interface EffectFrame {
  width: number
  height: number
  /** Unprocessed, mirrored webcam frame at processing resolution. */
  source: HTMLCanvasElement
  /** RGBA pixels of `source`. Effects must treat this as read-only. */
  pixels: Uint8ClampedArray
  time: number
  delta: number
  frameIndex: number
  motion: MotionInfo
  manualFace?: {x:number;y:number}
  face: FaceData | null
}

export interface EffectVariant {
  id: string
  label: string
  /** [paper/background, ink/foreground] */
  colors: [string, string]
}

/**
 * Shared contract for every visual effect. New effects only need to
 * implement this interface and be registered in `lib/effects/index.ts`.
 */
export interface VisualEffect {
  init(width: number, height: number): void
  reset(): void
  render(frame: EffectFrame, out: CanvasRenderingContext2D): void
  setVariant?(id: string): void
  dispose(): void
}

export interface EffectDefinition {
  id: string
  name: string
  description: string
  requiresFace?: boolean
  variants?: EffectVariant[]
  create: () => VisualEffect
}
