export type GestureEvent = 'next' | 'previous' | 'capture' | 'cancel'

export interface HandObservation {
  /** Palm centre in mirrored (user-perspective) normalised coords. */
  x: number
  y: number
  gesture: string
  score: number
  extendedFingers: number
}

interface Sample {
  t: number
  x: number
  y: number
  open: boolean
}

export const GESTURE_CONFIG = {
  minScore: 0.65,
  swipeWindowMs: 450,
  swipeMinDistance: 0.17,
  swipeAxisRatio: 1.7,
  swipeMinOpenRatio: 0.6,
  victoryHoldMs: 260,
  victoryReleaseMs: 350,
  fistHoldMs: 200,
  cooldownMs: 1200,
}

/**
 * Turns per-frame hand observations into debounced high-level events.
 * Pure logic: no MediaPipe or DOM dependency, so it is easy to tune.
 */
export class GestureInterpreter {
  private history: Sample[] = []
  private cooldownUntil = 0
  private victorySince: number | null = null
  private victoryLatched = false
  private victoryReleaseSince: number | null = null
  private fistSince: number | null = null
  private fistLatched = false
  private lastSeen = 0

  constructor(private config = GESTURE_CONFIG) {}

  update(t: number, hand: HandObservation | null): GestureEvent | null {
    const c = this.config
    if (!hand) {
      this.history = []
      this.victorySince = null
      this.fistSince = null
      this.fistLatched = false
      if (this.victoryLatched && t - this.lastSeen > c.victoryReleaseMs) {
        this.victoryLatched = false
        this.victoryReleaseSince = null
      }
      return null
    }
    this.lastSeen = t

    const isFist = hand.gesture === 'Closed_Fist' && hand.score >= c.minScore
    const isVictory = hand.gesture === 'Victory' && hand.score >= c.minScore
    const open =
      (hand.gesture === 'Open_Palm' && hand.score >= c.minScore * 0.8) ||
      (!isFist && !isVictory && hand.extendedFingers >= 4)

    // Fist cancels immediately, independent of cooldown.
    if (isFist) {
      this.fistSince ??= t
      if (!this.fistLatched && t - this.fistSince >= c.fistHoldMs) {
        this.fistLatched = true
        this.history = []
        return 'cancel'
      }
    } else {
      this.fistSince = null
      this.fistLatched = false
    }

    // Victory: hold to fire once, must be released before it can fire again.
    if (isVictory) {
      this.victoryReleaseSince = null
      this.victorySince ??= t
      if (!this.victoryLatched && t >= this.cooldownUntil && t - this.victorySince >= c.victoryHoldMs) {
        this.victoryLatched = true
        this.cooldownUntil = t + c.cooldownMs
        this.history = []
        return 'capture'
      }
    } else {
      this.victorySince = null
      if (this.victoryLatched) {
        this.victoryReleaseSince ??= t
        if (t - this.victoryReleaseSince >= c.victoryReleaseMs) {
          this.victoryLatched = false
          this.victoryReleaseSince = null
        }
      }
    }

    // Swipe: palm travel across the recent window.
    this.history.push({ t, x: hand.x, y: hand.y, open })
    while (this.history.length && t - this.history[0].t > c.swipeWindowMs) this.history.shift()
    if (t < this.cooldownUntil || this.history.length < 3) return null

    const first = this.history[0]
    const dx = hand.x - first.x
    const dy = hand.y - first.y
    const openRatio = this.history.filter((s) => s.open).length / this.history.length
    if (
      Math.abs(dx) >= c.swipeMinDistance &&
      Math.abs(dx) >= Math.abs(dy) * c.swipeAxisRatio &&
      openRatio >= c.swipeMinOpenRatio
    ) {
      this.cooldownUntil = t + c.cooldownMs
      this.history = []
      return dx < 0 ? 'next' : 'previous'
    }
    return null
  }

  /** Progress (0–1) of an in-progress victory hold, for UI feedback. */
  victoryProgress(t: number) {
    if (this.victoryLatched || this.victorySince === null) return 0
    return Math.min(1, (t - this.victorySince) / this.config.victoryHoldMs)
  }

  reset() {
    this.history = []
    this.victorySince = null
    this.victoryLatched = false
    this.fistSince = null
    this.fistLatched = false
  }
}
