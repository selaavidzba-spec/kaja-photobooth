import type { HandTrackingStatus } from './gesture-controller'
import { cn } from '@/lib/utils'

interface GestureInstructionsProps {
  status: HandTrackingStatus
}

const ROWS = [
  { gesture: 'Open hand swipe ←', action: 'Next', key: '→' },
  { gesture: 'Open hand swipe →', action: 'Prev', key: '←' },
  { gesture: 'Victory sign', action: 'Photo', key: 'Space' },
  { gesture: 'Closed fist', action: 'Cancel', key: 'Esc' },
]

const STATUS_LABEL: Record<HandTrackingStatus, string> = {
  off: 'Hand tracking off',
  loading: 'Loading hand tracking…',
  ready: 'Hand tracking on',
  error: 'Hand tracking unavailable — use keys',
}

export function GestureInstructions({ status }: GestureInstructionsProps) {
  return (
    <div className="flex flex-col gap-1.5 text-[11px] leading-tight text-muted-foreground">
      <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider">
        <span
          aria-hidden="true"
          className={cn(
            'size-1.5 rounded-full',
            status === 'ready' && 'bg-[#3ccf5a]',
            status === 'loading' && 'animate-booth-pulse bg-[#febc2e]',
            status === 'error' && 'bg-shutter',
            status === 'off' && 'bg-frame-edge',
          )}
        />
        <span role="status">{STATUS_LABEL[status]}</span>
      </p>
      <dl className="grid grid-cols-[auto_auto_auto] gap-x-3 gap-y-0.5">
        {ROWS.map((row) => (
          <div key={row.gesture} className="contents">
            <dt className="whitespace-nowrap text-foreground/80">{row.gesture}</dt>
            <dd>{row.action}</dd>
            <dd className="font-mono text-[10px] text-muted-foreground/70">
              <kbd>{row.key}</kbd>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
