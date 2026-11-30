'use client'

import { type RefObject, useEffect, useRef } from 'react'
import { EffectEngine, type EngineStatus } from '@/lib/effects/engine'

interface EffectRendererProps {
  videoRef: RefObject<HTMLVideoElement | null>
  engineRef: RefObject<EffectEngine | null>
  active: boolean
  effectIndex: number
  variants: Record<number, string>
  effectName: string
  onStatus: (status: EngineStatus) => void
}

export function EffectRenderer({
  videoRef,
  engineRef,
  active,
  effectIndex,
  variants,
  effectName,
  onStatus,
}: EffectRendererProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const onStatusRef = useRef(onStatus)
  const effectIndexRef = useRef(effectIndex)
  const variantsRef = useRef(variants)

  useEffect(() => {
    onStatusRef.current = onStatus
    effectIndexRef.current = effectIndex
    variantsRef.current = variants
  })

  useEffect(() => {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!active || !video || !canvas) return
    const engine = new EffectEngine(video, canvas, (s) => onStatusRef.current(s))
    for (const [index, id] of Object.entries(variantsRef.current)) engine.setVariant(Number(index), id)
    engine.setEffect(effectIndexRef.current)
    engine.start()
    engineRef.current = engine
    return () => {
      engine.dispose()
      engineRef.current = null
    }
  }, [active, videoRef, engineRef])

  useEffect(() => {
    engineRef.current?.setEffect(effectIndex)
  }, [effectIndex, engineRef])

  useEffect(() => {
    for (const [index, id] of Object.entries(variants)) engineRef.current?.setVariant(Number(index), id)
  }, [variants, engineRef])

  return (
    <canvas
      ref={canvasRef}
      width={640}
      height={480}
      role="img"
      aria-label={`Live camera with ${effectName} effect`}
      className="absolute inset-0 h-full w-full bg-black [image-rendering:auto]"
    />
  )
}
