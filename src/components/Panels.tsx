import { Check, Minus, Monitor, Plus, RotateCcw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { ColorWell, Row, Slider, Switch } from './controls'
import { FONTS, setSettings, useSettings } from '../lib/settings'
import { resetLyricColors, setThemeColor, setType, useThemeColor, useThemeType } from '../theme/store'
import { listDisplays, type DisplayInfo } from '../lib/desktop'

export function SizePanel() {
  const size = useThemeType('size')
  return (
    <div className="w-[340px] p-5">
      <div className="flex items-center gap-4">
        <span className="text-[13px] font-semibold text-white/70">A</span>
        <Slider label="Lyric size" value={size} min={70} max={150} onChange={(v) => setType(null, 'size', v)} />
        <span className="text-[22px] font-semibold text-white/70">A</span>
      </div>
      <div className="mt-4 flex items-center justify-between">
        <span className="text-[14px] tabular-nums text-white/70">{size}%</span>
        <button type="button" onClick={() => setType(null, 'size', 100)} className="rounded-full bg-white/10 px-4 py-[6px] text-[13px] font-semibold text-white/90 hover:bg-white/15">
          Reset
        </button>
      </div>
    </div>
  )
}

export function FontPanel({ columns = 1 }: { columns?: 1 | 2 }) {
  const font = useThemeType('font')
  return (
    <div role="radiogroup" aria-label="Typeface" className={`grid gap-[2px] p-2 ${columns === 2 ? 'grid-cols-2' : 'w-[300px]'}`}>
      {FONTS.map((f) => {
        const on = font === f.id
        return (
          <button
            key={f.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => setType(null, 'font', f.id)}
            className={`flex items-center justify-between rounded-[12px] px-4 py-[10px] text-left transition-colors ${on ? 'bg-white/[0.09]' : 'hover:bg-white/[0.05]'}`}
          >
            <span className="text-[18px] text-white" style={{ fontFamily: f.stack, fontWeight: 600 }}>
              {f.label}
            </span>
            {on && <Check className="h-4 w-4 text-accent" strokeWidth={2.6} />}
          </button>
        )
      })}
    </div>
  )
}

export function useDisplays() {
  const [displays, setDisplays] = useState<DisplayInfo[]>([])
  useEffect(() => {
    let live = true
    void listDisplays().then((d) => live && setDisplays(d))
    return () => {
      live = false
    }
  }, [])
  return displays
}

export function DisplayPanel() {
  const s = useSettings()
  const displays = useDisplays()
  const toggle = (id: number, on: boolean) =>
    setSettings({ disabledDisplays: on ? s.disabledDisplays.filter((d) => d !== id) : [...s.disabledDisplays, id] })
  return (
    <div className="w-[380px] px-5 py-2">
      <Row title="Show lyrics over other windows" hint="Off keeps them to full-screen preview only.">
        <Switch label="Show lyrics over other windows" checked={s.showOverWindows} onChange={(v) => setSettings({ showOverWindows: v })} />
      </Row>
      <Row title="Keep the screen awake" hint="While music is playing.">
        <Switch label="Keep the screen awake" checked={s.keepAwake} onChange={(v) => setSettings({ keepAwake: v })} />
      </Row>
      <div className="my-2 h-px bg-white/10" />
      <div className="pb-1 pt-2 text-[13px] font-semibold text-white/60">Show on</div>
      {displays.map((d) => (
        <Row key={d.id} title={d.label} hint={`${d.width} × ${d.height}${d.primary ? ' · main display' : ''}`}>
          <div className="flex items-center gap-3">
            <Monitor className="h-4 w-4 text-white/40" />
            <Switch label={`Show on ${d.label}`} checked={!s.disabledDisplays.includes(d.id)} onChange={(v) => toggle(d.id, v)} />
          </div>
        </Row>
      ))}
    </div>
  )
}

export function AestheticsPanel() {
  const s = useSettings()
  const textC = useThemeColor('text')
  const hiC = useThemeColor('highlight')
  const secC = useThemeColor('secondary')
  return (
    <div className="w-[400px] px-5 pb-5 pt-4">
      <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <div className="text-[15px] font-semibold text-white">Match the album cover</div>
          <div className="text-[13px] text-white/50">Colours follow whatever is playing.</div>
        </div>
        <Switch label="Match the album cover" checked={s.matchAlbum} onChange={(v) => setSettings({ matchAlbum: v })} />
      </div>
      <fieldset disabled={s.matchAlbum} className={`mt-2 transition-opacity ${s.matchAlbum ? 'opacity-40' : ''}`}>
        <ColourRow title="Lyric text" value={textC} onChange={(v) => setThemeColor('text', v)} />
        <ColourRow title="Highlight" value={hiC} onChange={(v) => setThemeColor('highlight', v)} />
        <ColourRow title="Secondary text" value={secC} onChange={(v) => setThemeColor('secondary', v)} />
      </fieldset>
      <div className="mt-3 flex justify-end">
        <button type="button" onClick={resetLyricColors} className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-[7px] text-[13px] font-semibold text-white/90 hover:bg-white/15">
          <RotateCcw className="h-[13px] w-[13px]" /> Reset colours
        </button>
      </div>
      <p className="mt-4 text-[12.5px] leading-[1.45] text-white/45">The phone-screen styles always use their own colours.</p>
    </div>
  )
}

function ColourRow({ title, value, onChange }: { title: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex items-center justify-between py-[9px]">
      <span className="text-[14.5px] text-white/90">{title}</span>
      <ColorWell label={title} value={value} onChange={onChange} presets={[]} />
    </div>
  )
}

export function OffsetNudge() {
  const s = useSettings()
  const set = (v: number) => setSettings({ lyricOffset: Math.round(Math.max(-2, Math.min(2, v)) * 100) / 100 })
  return (
    <div className="flex items-center gap-2">
      <button type="button" aria-label="Show lyrics earlier" onClick={() => set(s.lyricOffset + 0.25)} className="grid h-8 w-8 place-items-center rounded-full bg-white/10 hover:bg-white/15">
        <Minus className="h-4 w-4" />
      </button>
      <span className="w-[92px] text-center text-[13px] tabular-nums text-white/80">
        {s.lyricOffset === 0 ? 'On time' : `${Math.abs(s.lyricOffset).toFixed(2)}s ${s.lyricOffset > 0 ? 'earlier' : 'later'}`}
      </span>
      <button type="button" aria-label="Show lyrics later" onClick={() => set(s.lyricOffset - 0.25)} className="grid h-8 w-8 place-items-center rounded-full bg-white/10 hover:bg-white/15">
        <Plus className="h-4 w-4" />
      </button>
    </div>
  )
}
