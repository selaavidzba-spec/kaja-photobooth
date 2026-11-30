'use client'

import { ChevronLeft, ChevronRight, Download, Trash2, Video } from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { Photo } from './photo-filmstrip'

interface PhotoPreviewProps {
  photo: Photo
  index: number
  total: number
  onClose: () => void
  onDelete: () => void
  onPrev: () => void
  onNext: () => void
}

function fileName(photo: Photo) {
  const slug = photo.effectName.toLowerCase().replace(/\s+/g, '-')
  const stamp = new Date(photo.createdAt).toISOString().replace(/[:.]/g, '-').slice(0, 19)
  return `photo-booth-${slug}-${stamp}.png`
}

const buttonClass =
  'flex items-center gap-1.5 rounded-sm border border-black/70 bg-frame-raised px-3 py-1.5 text-xs text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] hover:bg-frame-edge focus-visible:outline-2 focus-visible:outline-offset-2'

export function PhotoPreview({ photo, index, total, onClose, onDelete, onPrev, onNext }: PhotoPreviewProps) {
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    closeRef.current?.focus()
  }, [])

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="photo-preview-title"
      className="absolute inset-0 z-20 flex flex-col bg-black"
    >
      <div className="relative flex min-h-0 flex-1 items-center justify-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={photo.url}
          alt={`Photo ${index + 1} taken with the ${photo.effectName} effect`}
          className="max-h-full max-w-full object-contain"
        />
        {total > 1 && (
          <>
            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous photo"
              className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-1.5 text-white hover:bg-black/80 focus-visible:outline-2"
            >
              <ChevronLeft className="size-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onNext}
              aria-label="Next photo"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-1.5 text-white hover:bg-black/80 focus-visible:outline-2"
            >
              <ChevronRight className="size-5" aria-hidden="true" />
            </button>
          </>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black bg-frame px-3 py-2">
        <p id="photo-preview-title" className="text-xs text-muted-foreground">
          <span className="font-mono text-foreground tabular-nums">
            {index + 1}/{total}
          </span>{' '}
          {photo.effectName}
        </p>
        <div className="flex items-center gap-2">
          <a href={photo.url} download={fileName(photo)} className={buttonClass}>
            <Download className="size-3.5" aria-hidden="true" />
            Download PNG
          </a>
          <button type="button" onClick={onDelete} className={buttonClass}>
            <Trash2 className="size-3.5" aria-hidden="true" />
            Delete
          </button>
          <button ref={closeRef} type="button" onClick={onClose} className={buttonClass}>
            <Video className="size-3.5" aria-hidden="true" />
            Back to Camera
          </button>
        </div>
      </div>
    </div>
  )
}
