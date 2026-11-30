'use client'

import { useEffect, useRef } from 'react'
import { cn } from '@/lib/utils'

export interface Photo {
  id: string
  url: string
  effectName: string
  createdAt: number
}

interface PhotoFilmstripProps {
  photos: Photo[]
  selectedId: string | null
  onOpen: (id: string) => void
}

export function PhotoFilmstrip({ photos, selectedId, onOpen }: PhotoFilmstripProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const count = photos.length

  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTo({ left: el.scrollWidth, behavior: 'smooth' })
  }, [count])

  return (
    <section aria-label="Captured photos" className="border-t border-black/70 bg-well">
      <div
        ref={scrollRef}
        className="flex h-[84px] items-center gap-2 overflow-x-auto px-3 [scrollbar-width:thin]"
      >
        {count === 0 ? (
          <p className="w-full text-center text-[11px] text-muted-foreground">
            Photos you take will appear here.
          </p>
        ) : (
          photos.map((photo, i) => (
            <button
              key={photo.id}
              type="button"
              onClick={() => onOpen(photo.id)}
              aria-label={`Open photo ${i + 1}, ${photo.effectName}`}
              className={cn(
                'animate-booth-insert relative shrink-0 border bg-black focus-visible:outline-2 focus-visible:outline-offset-1',
                selectedId === photo.id ? 'border-shutter' : 'border-black hover:border-frame-edge',
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo.url} alt="" className="block h-16 w-auto aspect-[4/3] object-cover" />
            </button>
          ))
        )}
      </div>
    </section>
  )
}
