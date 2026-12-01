import { motion } from 'framer-motion'
import { Check } from 'lucide-react'
import { useId, type ReactNode } from 'react'

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-[24px] w-[42px] shrink-0 rounded-full transition-colors duration-200 ${checked ? 'bg-accent' : 'bg-white/14'}`}
    >
      <motion.span
        className="absolute top-[3px] h-[18px] w-[18px] rounded-full bg-white shadow-[0_1px_4px_rgba(0,0,0,0.4)]"
        initial={false}
        animate={{ left: checked ? 21 : 3 }}
        transition={{ type: 'spring', stiffness: 600, damping: 36 }}
      />
    </button>
  )
}

export function Slider({
  value,
  min,
  max,
  step = 1,
  onChange,
  label,
  fill = '#fff',
}: {
  value: number
  min: number
  max: number
  step?: number
  onChange: (v: number) => void
  label: string
  fill?: string
}) {
  const pct = ((value - min) / (max - min)) * 100
  return (
    <input
      type="range"
      className="range"
      aria-label={label}
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      style={{ ['--pct' as string]: `${pct}%`, ['--fill' as string]: fill }}
    />
  )
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  label: string
}) {
  const id = useId()
  return (
    <div role="radiogroup" aria-label={label} className="relative flex rounded-full bg-white/[0.06] p-[3px]">
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={`relative z-10 flex-1 whitespace-nowrap rounded-full px-3 py-[6px] text-[13px] font-medium transition-colors ${on ? 'text-black' : 'text-white/65 hover:text-white'}`}
          >
            {on && (
              <motion.span
                layoutId={`seg-${id}`}
                className="absolute inset-0 -z-10 rounded-full bg-white"
                transition={{ type: 'spring', stiffness: 500, damping: 38 }}
              />
            )}
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

const SWATCHES = ['#ecebe8', '#ffffff', '#ff4d55', '#e0313a', '#c9c6c0', '#8a8f98', '#e8b4a8', '#9fb3c8']

export function ColorWell({ value, onChange, label, presets = SWATCHES }: { value: string; onChange: (v: string) => void; label: string; presets?: string[] }) {
  return (
    <div className="flex items-center gap-[7px]">
      {presets.map((c) => (
        <button
          key={c}
          type="button"
          aria-label={`${label}: ${c}`}
          onClick={() => onChange(c)}
          className="grid h-[18px] w-[18px] place-items-center rounded-full ring-1 ring-white/15 transition-transform hover:scale-110"
          style={{ background: c }}
        >
          {c.toLowerCase() === value.toLowerCase() && <Check className="h-3 w-3 text-black/70" strokeWidth={3} />}
        </button>
      ))}
      <label className="relative ml-1 h-[30px] w-[30px] shrink-0 rounded-full ring-2 ring-white/25 transition hover:ring-white/50" style={{ background: value }} title="Pick a custom colour">
        <span className="sr-only">{label}: custom colour</span>
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
      </label>
    </div>
  )
}

/** A label + control row used in panels and the settings page. */
export function Row({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex min-h-[54px] items-center justify-between gap-6 py-[10px]">
      <div className="min-w-0">
        <div className="text-[14px] font-medium text-white/92">{title}</div>
        {hint && <div className="mt-[2px] text-[12.5px] leading-[1.4] text-white/45">{hint}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}
