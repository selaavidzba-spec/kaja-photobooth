'use client'

import { Camera } from 'lucide-react'
import type { ReactNode, RefObject } from 'react'
import type { CameraStatus } from '@/hooks/use-webcam'

interface WebcamPreviewProps {
  videoRef: RefObject<HTMLVideoElement | null>
  status: CameraStatus
  onActivate: () => void
  children: ReactNode
}

const MESSAGES: Partial<Record<CameraStatus, { title: string; body: string; retry?: boolean }>> = {
  idle: {
    title: 'Camera is off',
    body: 'Everything runs locally in your browser. Nothing is uploaded.',
    retry: true,
  },
  requesting: { title: 'Waiting for camera…', body: 'Allow camera access in your browser prompt.' },
  denied: {
    title: 'Camera access was blocked',
    body: 'Allow camera access in your browser’s site settings. If this is an embedded preview, open the app in its own tab.',
    retry: true,
  },
  unavailable: { title: 'No camera found', body: 'Connect a webcam and try again.', retry: true },
  busy: { title: 'Camera is in use', body: 'Close other apps using the camera, then try again.', retry: true },
  unsupported: { title: 'Camera not supported', body: 'This browser does not support webcam access. Try a recent Chrome, Edge, Firefox or Safari.' },
  insecure: { title: 'Secure connection required', body: 'Webcam access needs HTTPS or localhost.' },
  error: { title: 'Camera failed to start', body: 'Something went wrong while starting the camera.', retry: true },
}

export function WebcamPreview({ videoRef, status, onActivate, children }: WebcamPreviewProps) {
  const message = status === 'active' ? null : MESSAGES[status]
  return (
    <div className="relative aspect-[4/3] w-full overflow-hidden bg-black shadow-[0_0_0_1px_#000,0_1px_0_1px_rgba(255,255,255,0.04)]">
      <video
        ref={videoRef}
        muted
        playsInline
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 h-px w-px opacity-0"
      />
      {children}
      {message && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black px-6 text-center">
          <div className="flex size-12 items-center justify-center rounded-full border border-frame-edge text-muted-foreground">
            <Camera className="size-5" aria-hidden="true" />
          </div>
          <p className="text-sm font-semibold text-foreground">{message.title}</p>
          <p className="max-w-sm text-xs leading-relaxed text-muted-foreground text-pretty">{message.body}</p>
          {message.retry && (
            <button
              type="button"
              onClick={onActivate}
              className="mt-2 rounded-sm border border-black/60 bg-shutter px-4 py-1.5 text-xs font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25)] hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              {status === 'idle' ? 'Turn On Camera' : 'Try Again'}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
