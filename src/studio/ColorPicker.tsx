import { Pipette, RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { hsvToRgb, normHex, parseHex, rgbToHsv, toHex8 } from '../theme/color'

const CHECKER = 'repeating-conic-gradient(#3a3a3a 0% 25%, #222 0% 50%) 50% / 10px 10px'

const SWATCHES = ['#000000', '#141414', '#ffffff', '#ecebe8', '#e0313a', '#ff4d55', '#8c0805', '#ff8c52', '#ffb347', '#f4e19c', '#3fbf6b', '#1f8fe0', '#4fc3ff', '#9b5cff', '#c0c0c8', '#d4af37']

/** A colour as a small swatch. `auto` = not set, the visualisation's own colour applies. */
export function Swatch({ color, auto = false, size = 28 }: { color: string; auto?: boolean; size?: number }) {
  return (
    <span className="relative inline-block shrink-0 overflow-hidden rounded-full ring-1 ring-white/20" style={{ width: size, height: size, background: CHECKER }}>
      <span className="absolute inset-0" style={{ background: color }} />
      {auto && <span className="absolute inset-0" style={{ background: 'repeating-linear-gradient(135deg, transparent 0 4px, rgba(0,0,0,.45) 4px 6px)' }} />}
    </span>
  )
}

interface Props {
  value: string
  onChange: (hex8: string) => void
  onReset?: () => void
  resetLabel?: string
}

/** HSV field + hue + alpha, HEX/RGB/HSV inputs, eyedropper, swatches. */
export function ColorPicker({ value, onChange, onReset, resetLabel = 'Reset' }: Props) {
  const initial = useRef(value)
  const rgba = parseHex(value)
  const [hsv, setHsv] = useState(() => rgbToHsv(rgba))
  const [hexText, setHexText] = useState(value.slice(0, 7))
  const lastSent = useRef(value)

  // Follow outside changes (e.g. reset) without fighting the user's drag.
  useEffect(() => {
    if (value !== lastSent.current) {
      setHsv(rgbToHsv(parseHex(value)))
      setHexText(value.slice(0, 7))
      lastSent.current = value
    }
  }, [value])

  const emit = (h: number, s: number, v: number, a: number) => {
    const { r, g, b } = hsvToRgb(h, s, v)
    const hex = toHex8({ r, g, b, a })
    lastSent.current = hex
    setHexText(hex.slice(0, 7))
    onChange(hex)
  }
  const setHSV = (h: number, s: number, v: number) => {
    setHsv({ h, s, v })
    emit(h, s, v, rgba.a)
  }

  const svRef = useRef<HTMLDivElement>(null)
  const dragSV = (e: RPointerEvent<HTMLDivElement>) => {
    const r = svRef.current!.getBoundingClientRect()
    const s = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width))
    const v = Math.min(1, Math.max(0, 1 - (e.clientY - r.top) / r.height))
    setHSV(hsv.h, s, v)
  }
  const pureHue = hsvToRgb(hsv.h, 1, 1)
  const hueCss = `rgb(${pureHue.r}, ${pureHue.g}, ${pureHue.b})`
  const solid = value.slice(0, 7)

  const eyeDropper = typeof window !== 'undefined' && 'EyeDropper' in window
  const pick = async () => {
    try {
      const ED = (window as unknown as { EyeDropper: new () => { open(): Promise<{ sRGBHex: string }> } }).EyeDropper
      const res = await new ED().open()
      const h = normHex(res.sRGBHex)
      if (h) {
        const c = parseHex(h)
        const next = toHex8({ ...c, a: rgba.a })
        setHsv(rgbToHsv(c))
        setHexText(next.slice(0, 7))
        lastSent.current = next
        onChange(next)
      }
    } catch {
      /* cancelled */
    }
  }

  const num = (v: number) => Math.round(v)
  const setRGB = (k: 'r' | 'g' | 'b', v: number) => {
    const c = { ...rgba, [k]: Math.max(0, Math.min(255, v || 0)) }
    setHsv(rgbToHsv(c))
    const hex = toHex8(c)
    lastSent.current = hex
    setHexText(hex.slice(0, 7))
    onChange(hex)
  }

  return (
    <div className="w-[300px] space-y-3 p-4" data-testid="color-picker">
      <div
        ref={svRef}
        role="slider"
        aria-label="Saturation and brightness"
        aria-valuetext={`${num(hsv.s * 100)}% saturation, ${num(hsv.v * 100)}% brightness`}
        tabIndex={0}
        className="relative h-[150px] w-full cursor-crosshair rounded-[10px]"
        style={{ background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, ${hueCss})` }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          dragSV(e)
        }}
        onPointerMove={(e) => e.buttons === 1 && dragSV(e)}
        onKeyDown={(e) => {
          const d = 0.02
          if (e.key === 'ArrowRight') setHSV(hsv.h, Math.min(1, hsv.s + d), hsv.v)
          if (e.key === 'ArrowLeft') setHSV(hsv.h, Math.max(0, hsv.s - d), hsv.v)
          if (e.key === 'ArrowUp') setHSV(hsv.h, hsv.s, Math.min(1, hsv.v + d))
          if (e.key === 'ArrowDown') setHSV(hsv.h, hsv.s, Math.max(0, hsv.v - d))
        }}
      >
        <span
          className="pointer-events-none absolute h-[14px] w-[14px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,.5)]"
          style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: solid }}
        />
      </div>
      <input
        type="range"
        aria-label="Hue"
        min={0}
        max={360}
        value={hsv.h}
        onChange={(e) => setHSV(Number(e.target.value), hsv.s, hsv.v)}
        className="hue-range w-full"
      />
      <div className="relative h-[14px] rounded-full" style={{ background: CHECKER }}>
        <input
          type="range"
          aria-label="Opacity"
          min={0}
          max={100}
          value={Math.round(rgba.a * 100)}
          onChange={(e) => emit(hsv.h, hsv.s, hsv.v, Number(e.target.value) / 100)}
          className="alpha-range absolute inset-0 w-full"
          style={{ background: `linear-gradient(to right, transparent, ${solid})` }}
        />
      </div>

      <div className="flex items-center gap-2">
        <span className="flex overflow-hidden rounded-[8px] ring-1 ring-white/15" title="Before / after">
          <span className="h-[30px] w-[26px]" style={{ background: `${initial.current.slice(0, 7)}` }} />
          <span className="h-[30px] w-[26px]" style={{ background: value }} />
        </span>
        <label className="flex flex-1 items-center gap-1 rounded-[8px] bg-white/[0.06] px-2 ring-1 ring-white/10">
          <span className="text-[11px] text-white/45">HEX</span>
          <input
            aria-label="Hex colour"
            value={hexText}
            spellCheck={false}
            onChange={(e) => {
              setHexText(e.target.value)
              const h = normHex(e.target.value)
              if (h && /^#?[0-9a-f]{6}([0-9a-f]{2})?$/i.test(e.target.value.trim())) {
                const c = parseHex(h)
                const next = e.target.value.replace('#', '').length === 8 ? h : toHex8({ ...c, a: rgba.a })
                setHsv(rgbToHsv(c))
                lastSent.current = next
                onChange(next)
              }
            }}
            className="w-full bg-transparent py-[6px] font-mono text-[13px] uppercase text-white outline-none"
          />
        </label>
        <label className="flex w-[78px] items-center gap-1 rounded-[8px] bg-white/[0.06] px-2 ring-1 ring-white/10">
          <input
            aria-label="Opacity percent"
            type="number"
            min={0}
            max={100}
            value={Math.round(rgba.a * 100)}
            onChange={(e) => emit(hsv.h, hsv.s, hsv.v, Math.max(0, Math.min(100, Number(e.target.value))) / 100)}
            className="w-full bg-transparent py-[6px] text-[13px] text-white outline-none"
          />
          <span className="text-[11px] text-white/45">%</span>
        </label>
        {eyeDropper && (
          <button type="button" aria-label="Pick a colour from the screen" title="Eyedropper" onClick={pick} className="grid h-[32px] w-[32px] place-items-center rounded-[8px] bg-white/[0.06] text-white/80 ring-1 ring-white/10 hover:bg-white/10">
            <Pipette className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2">
        {(['r', 'g', 'b'] as const).map((k) => (
          <label key={k} className="flex items-center gap-1 rounded-[8px] bg-white/[0.06] px-2 ring-1 ring-white/10">
            <span className="text-[11px] uppercase text-white/45">{k}</span>
            <input aria-label={k.toUpperCase()} type="number" min={0} max={255} value={num(rgba[k])} onChange={(e) => setRGB(k, Number(e.target.value))} className="w-full bg-transparent py-[5px] text-[13px] text-white outline-none" />
          </label>
        ))}
        {([
          ['H', hsv.h, 360, (v: number) => setHSV(v, hsv.s, hsv.v)],
          ['S', hsv.s * 100, 100, (v: number) => setHSV(hsv.h, v / 100, hsv.v)],
          ['V', hsv.v * 100, 100, (v: number) => setHSV(hsv.h, hsv.s, v / 100)],
        ] as const).map(([k, v, max, set]) => (
          <label key={k} className="flex items-center gap-1 rounded-[8px] bg-white/[0.06] px-2 ring-1 ring-white/10">
            <span className="text-[11px] text-white/45">{k}</span>
            <input aria-label={k === 'H' ? 'Hue degrees' : k === 'S' ? 'Saturation percent' : 'Brightness percent'} type="number" min={0} max={max} value={num(v)} onChange={(e) => set(Math.max(0, Math.min(max, Number(e.target.value) || 0)))} className="w-full bg-transparent py-[5px] text-[13px] text-white outline-none" />
          </label>
        ))}
      </div>

      <div className="flex flex-wrap gap-[6px]">
        {SWATCHES.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`Use ${c}`}
            onClick={() => {
              const next = toHex8({ ...parseHex(c), a: rgba.a })
              setHsv(rgbToHsv(parseHex(c)))
              setHexText(c)
              lastSent.current = next
              onChange(next)
            }}
            className="h-[20px] w-[20px] rounded-full ring-1 ring-white/20 transition-transform hover:scale-110"
            style={{ background: c }}
          />
        ))}
      </div>

      {onReset && (
        <button type="button" onClick={onReset} className="flex w-full items-center justify-center gap-2 rounded-full bg-white/10 py-[7px] text-[13px] font-semibold text-white/85 hover:bg-white/15" data-testid="color-reset">
          <RotateCcw className="h-[13px] w-[13px]" /> {resetLabel}
        </button>
      )}
    </div>
  )
}
