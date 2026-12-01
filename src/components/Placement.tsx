import { Check } from 'lucide-react'
import type { Anchor } from '../lib/desktop'
import { setSettings, useSettings } from '../lib/settings'
import { Row, Slider } from './controls'
import { useDisplays } from './Panels'

const ANCHORS: { id: Anchor; label: string }[] = [
  { id: 'tl', label: 'Top left' },
  { id: 'tc', label: 'Top centre' },
  { id: 'tr', label: 'Top right' },
  { id: 'ml', label: 'Middle left' },
  { id: 'mc', label: 'Centre' },
  { id: 'mr', label: 'Middle right' },
  { id: 'bl', label: 'Bottom left' },
  { id: 'bc', label: 'Bottom centre' },
  { id: 'br', label: 'Bottom right' },
]

export function AnchorGrid() {
  const s = useSettings()
  return (
    <div role="radiogroup" aria-label="Overlay position" className="grid w-[132px] grid-cols-3 gap-[6px] rounded-[14px] bg-white/[0.05] p-[6px]">
      {ANCHORS.map((a) => {
        const on = s.anchor === a.id
        return (
          <button
            key={a.id}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={a.label}
            title={a.label}
            onClick={() => setSettings({ anchor: a.id, offsetX: 0, offsetY: 0 })}
            className={`grid h-[34px] place-items-center rounded-[9px] transition-colors ${on ? 'bg-white' : 'bg-white/[0.06] hover:bg-white/[0.14]'}`}
          >
            <span className={`block rounded-full ${on ? 'h-[8px] w-[8px] bg-black' : 'h-[5px] w-[5px] bg-white/40'}`} />
          </button>
        )
      })}
    </div>
  )
}

export function PlacementControls() {
  const s = useSettings()
  return (
    <>
      <Row title="Position" hint="Where the overlay sits on the screen.">
        <AnchorGrid />
      </Row>
      <Row title="Nudge sideways" hint={`${s.offsetX > 0 ? '+' : ''}${s.offsetX} px`}>
        <div className="w-[200px]">
          <Slider label="Horizontal offset" value={s.offsetX} min={-300} max={300} step={4} onChange={(v) => setSettings({ offsetX: v })} />
        </div>
      </Row>
      <Row title="Nudge up or down" hint={`${s.offsetY > 0 ? '+' : ''}${s.offsetY} px`}>
        <div className="w-[200px]">
          <Slider label="Vertical offset" value={s.offsetY} min={-300} max={300} step={4} onChange={(v) => setSettings({ offsetY: v })} />
        </div>
      </Row>
      <Row title="Overlay size" hint={`${Math.round(s.overlayScale * 100)}%`}>
        <div className="w-[200px]">
          <Slider label="Overlay size" value={s.overlayScale} min={0.6} max={1.6} step={0.05} onChange={(v) => setSettings({ overlayScale: v })} />
        </div>
      </Row>
    </>
  )
}

export function TransparencyControl() {
  const s = useSettings()
  return (
    <Row title="Background opacity" hint={s.transparency === 0 ? 'Lyrics only, no backdrop' : `${s.transparency}%`}>
      <div className="w-[200px]">
        <Slider label="Background opacity" value={s.transparency} min={0} max={100} onChange={(v) => setSettings({ transparency: v })} />
      </div>
    </Row>
  )
}

export function DisplayPicker() {
  const s = useSettings()
  const displays = useDisplays()
  const chosen = s.overlayDisplay ?? displays.find((d) => d.primary)?.id
  return (
    <div role="radiogroup" aria-label="Display for the overlay" className="grid grid-cols-2 gap-3">
      {displays.map((d) => {
        const on = d.id === chosen
        const ratio = d.width / d.height
        return (
          <button
            key={d.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => setSettings({ overlayDisplay: d.id })}
            className={`flex items-center gap-4 rounded-[14px] p-3 text-left transition-colors ${on ? 'bg-white/[0.09] ring-1 ring-white/30' : 'bg-white/[0.04] hover:bg-white/[0.07]'}`}
          >
            <span className="relative grid h-[40px] w-[64px] shrink-0 place-items-center">
              <span className={`block rounded-[4px] border-2 ${on ? 'border-white' : 'border-white/35'}`} style={{ width: 40 * ratio > 64 ? 64 : 40 * ratio, height: 40 * ratio > 64 ? 64 / ratio : 40 }} />
              {on && (
                <span className="absolute grid h-[18px] w-[18px] place-items-center rounded-full bg-accent">
                  <Check className="h-3 w-3 text-black" strokeWidth={3} />
                </span>
              )}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[14px] font-medium text-white">{d.label}</span>
              <span className="block text-[12px] text-white/45">
                {d.width} × {d.height}
                {d.primary ? ' · main' : ''}
              </span>
            </span>
          </button>
        )
      })}
    </div>
  )
}
