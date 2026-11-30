'use client'

import type { GestureRecognizer, NormalizedLandmark } from '@mediapipe/tasks-vision'
import { type RefObject, useEffect, useRef } from 'react'
import { type GestureEvent, GestureInterpreter, type HandObservation } from '@/lib/gestures/interpreter'
import { createGestureRecognizer } from '@/lib/vision/mediapipe'

export type HandTrackingStatus = 'off' | 'loading' | 'ready' | 'error'

export interface HandCursor {
  /** Position within the 4:3 preview, 0–1. */
  x: number
  y: number
  gesture: string
  victoryProgress: number
}

interface GestureControllerProps {
  videoRef: RefObject<HTMLVideoElement | null>
  enabled: boolean
  paused: boolean
  previewAspect: number
  onGesture: (event: GestureEvent) => void
  onHand: (cursor: HandCursor | null) => void
  onStatus: (status: HandTrackingStatus) => void
}

const INTERVAL_MS = 66
const PALM = [0, 5, 9, 13, 17]
const TIPS = [8, 12, 16, 20]
const PIPS = [6, 10, 14, 18]

function dist(a: NormalizedLandmark, b: NormalizedLandmark) {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function observe(lms: NormalizedLandmark[], gesture: string, score: number): HandObservation {
  let x = 0
  let y = 0
  for (const i of PALM) {
    x += lms[i].x
    y += lms[i].y
  }
  x /= PALM.length
  y /= PALM.length
  let extended = 0
  for (let f = 0; f < TIPS.length; f++) {
    if (dist(lms[0], lms[TIPS[f]]) > dist(lms[0], lms[PIPS[f]]) * 1.15) extended++
  }
  return { x: 1 - x, y, gesture, score, extendedFingers: extended }
}

/**
 * Runs MediaPipe Gesture Recognizer on the *raw* webcam video (never the
 * processed canvas) at ~15 Hz and forwards debounced gesture events.
 */
export function GestureController({
  videoRef,
  enabled,
  paused,
  previewAspect,
  onGesture,
  onHand,
  onStatus,
}: GestureControllerProps) {
  const callbacks = useRef({ onGesture, onHand, onStatus, paused, previewAspect })

  useEffect(() => {
    callbacks.current = { onGesture, onHand, onStatus, paused, previewAspect }
  })

  useEffect(() => {
    if (!enabled) {
      callbacks.current.onStatus('off')
      return
    }
    let cancelled = false
    let recognizer: GestureRecognizer | null = null
    let raf = 0
    let last = 0
    let lastTs = 0
    const interpreter = new GestureInterpreter()

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      const video = videoRef.current
      if (!recognizer || !video || video.readyState < 2 || now - last < INTERVAL_MS) return
      last = now
      const ts = Math.max(lastTs + 1, Math.round(now))
      lastTs = ts
      let obs: HandObservation | null = null
      try {
        const result = recognizer.recognizeForVideo(video, ts)
        const lms = result.landmarks?.[0]
        if (lms) {
          const top = result.gestures?.[0]?.[0]
          obs = observe(lms, top?.categoryName ?? 'None', top?.score ?? 0)
        }
      } catch (error) {
        console.warn('[photo-booth] Gesture recognition error', error)
      }

      const cb = callbacks.current
      const event = interpreter.update(now, obs)
      if (event && !cb.paused) cb.onGesture(event)

      if (obs) {
        const vw = video.videoWidth
        const vh = video.videoHeight
        let px = obs.x
        let py = obs.y
        if (vw / vh > cb.previewAspect) {
          const sw = vh * cb.previewAspect
          px = (obs.x * vw - (vw - sw) / 2) / sw
        } else {
          const sh = vw / cb.previewAspect
          py = (obs.y * vh - (vh - sh) / 2) / sh
        }
        cb.onHand({ x: px, y: py, gesture: obs.gesture, victoryProgress: interpreter.victoryProgress(now) })
      } else {
        cb.onHand(null)
      }
    }

    callbacks.current.onStatus('loading')
    createGestureRecognizer()
      .then((r) => {
        if (cancelled) {
          r.close()
          return
        }
        recognizer = r
        callbacks.current.onStatus('ready')
        raf = requestAnimationFrame(loop)
      })
      .catch((error) => {
        console.error('[photo-booth] Gesture recognizer failed to load', error)
        if (!cancelled) callbacks.current.onStatus('error')
      })

    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      recognizer?.close()
      recognizer = null
      callbacks.current.onHand(null)
    }
  }, [enabled, videoRef])

  return null
}
