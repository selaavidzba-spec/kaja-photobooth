interface CountdownProps {
  value: number | null
}

export function Countdown({ value }: CountdownProps) {
  if (value === null || value <= 0) return null
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-live="assertive">
      <span
        key={value}
        className="animate-booth-count font-sans text-[min(34vw,14rem)] font-bold leading-none text-white tabular-nums [text-shadow:0_2px_24px_rgba(0,0,0,0.55)]"
      >
        {value}
      </span>
    </div>
  )
}
