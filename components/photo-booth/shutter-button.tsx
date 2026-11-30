import { Camera, X } from 'lucide-react'

interface ShutterButtonProps {
  disabled: boolean
  counting: boolean
  onPress: () => void
}

export function ShutterButton({ disabled, counting, onPress }: ShutterButtonProps) {
  return (
    <button
      type="button"
      onClick={onPress}
      disabled={disabled}
      aria-label={counting ? 'Cancel countdown' : 'Take photo'}
      className="group relative flex size-16 items-center justify-center rounded-full bg-[#111] p-[3px] shadow-[0_1px_0_rgba(255,255,255,0.08),inset_0_1px_2px_rgba(0,0,0,0.8)] disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-4"
    >
      <span className="flex size-full items-center justify-center rounded-full border border-black/50 bg-shutter text-white shadow-[inset_0_2px_0_rgba(255,255,255,0.28),inset_0_-3px_6px_rgba(0,0,0,0.25)] transition-transform group-enabled:group-active:scale-95 group-enabled:group-hover:brightness-110">
        {counting ? <X className="size-6" aria-hidden="true" /> : <Camera className="size-6" aria-hidden="true" />}
      </span>
    </button>
  )
}
