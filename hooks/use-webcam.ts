'use client'

import { type RefObject, useCallback, useEffect, useRef, useState } from 'react'

export type CameraStatus =
  | 'idle'
  | 'requesting'
  | 'active'
  | 'denied'
  | 'unavailable'
  | 'busy'
  | 'unsupported'
  | 'insecure'
  | 'error'

export function useWebcam(videoRef: RefObject<HTMLVideoElement | null>) {
  const [status, setStatus] = useState<CameraStatus>('idle')
  const streamRef = useRef<MediaStream | null>(null)

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
  }, [videoRef])

  const start = useCallback(async () => {
    if (typeof window === 'undefined') return
    if (!window.isSecureContext) {
      setStatus('insecure')
      return
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('unsupported')
      return
    }
    setStatus('requesting')
    try {
      stop()
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
      })
      streamRef.current = stream
      const video = videoRef.current
      if (!video) {
        stop()
        return
      }
      video.srcObject = stream
      video.muted = true
      video.playsInline = true
      await video.play()
      stream.getVideoTracks()[0]?.addEventListener('ended', () => setStatus('unavailable'))
      setStatus('active')
    } catch (error) {
      const name = (error as DOMException)?.name
      if (name === 'NotAllowedError' || name === 'SecurityError') setStatus('denied')
      else if (name === 'NotFoundError' || name === 'OverconstrainedError') setStatus('unavailable')
      else if (name === 'NotReadableError' || name === 'AbortError') setStatus('busy')
      else setStatus('error')
      console.error('[photo-booth] Camera error', error)
    }
  }, [stop, videoRef])

  useEffect(() => {
    let cancelled = false
    const permissions = navigator.permissions as Permissions | undefined
    permissions
      ?.query({ name: 'camera' as PermissionName })
      .then((result) => {
        if (!cancelled && result.state === 'granted') void start()
      })
      .catch(() => {})
    return () => {
      cancelled = true
      stop()
    }
  }, [start, stop])

  return { status, start, stop }
}
