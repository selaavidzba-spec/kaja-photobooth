import type { EffectDefinition } from '@/lib/effects/types'
import { cn } from '@/lib/utils'

interface EffectIndicatorProps {
  effects: EffectDefinition[]
  activeIndex: number
  activeVariant?: string
  onSelect: (index: number) => void
  onVariant: (variantId: string) => void
}

export function EffectIndicator({ effects, activeIndex, activeVariant, onSelect, onVariant }: EffectIndicatorProps) {
  const effect = effects[activeIndex]
  const number = String(activeIndex + 1).padStart(2, '0')
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex items-center gap-1.5" role="group" aria-label="Effects">
        {effects.map((e, i) => (
          <button
            key={e.id}
            type="button"
            onClick={() => onSelect(i)}
            aria-label={`${String(i + 1).padStart(2, '0')} ${e.name}`}
            aria-pressed={i === activeIndex}
            className={cn(
              'h-2 w-6 border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2',
              i === activeIndex
                ? 'border-shutter bg-shutter shadow-[0_0_6px_rgba(224,50,43,0.55)]'
                : 'border-frame-edge bg-well hover:bg-frame-raised',
            )}
          />
        ))}
      </div>
      <div className="flex min-w-0 items-baseline gap-2">
        <span className="font-mono text-xs text-shutter tabular-nums">
          {number}
          <span className="text-muted-foreground">/{String(effects.length).padStart(2, '0')}</span>
        </span>
        <span className="truncate text-sm font-semibold text-foreground" aria-live="polite">
          {effect.name}
        </span>
      </div>
      {effect.variants && (
        <div className="flex items-center gap-1.5" role="group" aria-label="Paper and ink">
          {effect.variants.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => onVariant(v.id)}
              aria-label={v.label}
              aria-pressed={activeVariant === v.id}
              title={v.label}
              className={cn(
                'relative size-4 overflow-hidden border focus-visible:outline-2 focus-visible:outline-offset-2',
                activeVariant === v.id ? 'border-white' : 'border-black/60 opacity-70 hover:opacity-100',
              )}
              style={{ backgroundColor: v.colors[0] }}
            >
              <span className="absolute bottom-0 right-0 size-2" style={{ backgroundColor: v.colors[1] }} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
