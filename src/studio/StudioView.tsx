import { AnimatePresence, motion } from 'framer-motion'
import { ChevronDown, Copy, Download, Pencil, RotateCcw, Save, Trash2, Upload } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ColorPicker, Swatch } from './ColorPicker'
import { Segmented, Slider, Switch } from '../components/controls'
import { CinemaStage } from '../cinema/CinemaStage'
import { CINEMA_SCENES, ENTRY_BY_KEY } from '../cinema/registry'
import { STYLES } from '../lib/styles'
import { FONTS, setSettings, useSettings, type CinemaQuality } from '../lib/settings'
import { desktop } from '../lib/desktop'
import { toast } from '../lib/ui'
import { PRESETS, DEFAULT_ANIM, DEFAULT_TYPE } from '../theme/presets'
import {
  allThemes,
  appearance,
  applyTheme,
  deleteTheme,
  duplicateTheme,
  exportTheme,
  importTheme,
  lookDef,
  renameTheme,
  resetScene,
  restoreDefaults,
  saveTheme,
  setAnim,
  setColor,
  setParam,
  setType,
  useAppearance,
  useResolvedLook,
  type Target,
} from '../theme/store'
import { BASIC_ROLES, ROLES, ROLE_LABEL, TEXT_ROLES, type AnimParams, type Role, type Typography } from '../theme/types'

/* ------------------------------------------------------------- small parts */

function Section({ title, hint, children, open = true, testid }: { title: string; hint?: string; children: ReactNode; open?: boolean; testid?: string }) {
  const [o, setO] = useState(open)
  return (
    <section className="mb-4 rounded-[18px] bg-white/[0.035]" data-testid={testid}>
      <button type="button" aria-expanded={o} onClick={() => setO(!o)} className="flex w-full items-center justify-between px-5 py-4 text-left">
        <span>
          <span className="block text-[15px] font-semibold text-white">{title}</span>
          {hint && <span className="mt-[2px] block text-[12.5px] text-white/45">{hint}</span>}
        </span>
        <ChevronDown className={`h-4 w-4 text-white/50 transition-transform ${o ? 'rotate-180' : ''}`} />
      </button>
      <AnimatePresence initial={false}>
        {o && (
          <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
            <div className="px-5 pb-4">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}

function ResetBtn({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="grid h-[26px] w-[26px] shrink-0 place-items-center rounded-full text-white/50 hover:bg-white/10 hover:text-white">
      <RotateCcw className="h-[13px] w-[13px]" />
    </button>
  )
}

function NumberRow({ label, value, min, max, step, unit = '', onChange, onReset, changed }: { label: string; value: number; min: number; max: number; step: number; unit?: string; onChange: (v: number) => void; onReset?: () => void; changed?: boolean }) {
  return (
    <div className="flex items-center gap-3 py-[7px]">
      <span className="w-[150px] shrink-0 text-[13.5px] text-white/85">{label}</span>
      <div className="flex-1">
        <Slider label={label} value={value} min={min} max={max} step={step} onChange={onChange} />
      </div>
      <input
        aria-label={`${label} value`}
        type="number"
        min={min}
        max={max}
        step={step}
        value={Number(value.toFixed(step < 1 ? 2 : 0))}
        onChange={(e) => {
          const v = Number(e.target.value)
          if (Number.isFinite(v)) onChange(Math.min(max, Math.max(min, v)))
        }}
        className="w-[64px] rounded-[8px] bg-white/[0.06] px-2 py-[4px] text-right text-[12.5px] tabular-nums text-white outline-none ring-1 ring-white/10"
      />
      <span className="w-[14px] text-[12px] text-white/40">{unit}</span>
      {changed && onReset ? <ResetBtn onClick={onReset} label={`Reset ${label}`} /> : <span className="w-[26px]" />}
    </div>
  )
}

function ColorRow({ label, value, auto, changed, onChange, onReset, resetLabel }: { label: string; value: string; auto?: boolean; changed?: boolean; onChange: (h: string) => void; onReset?: () => void; resetLabel?: string }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const off = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('pointerdown', off)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('pointerdown', off)
      window.removeEventListener('keydown', esc)
    }
  }, [open])
  return (
    <div ref={ref} className="relative flex items-center gap-3 py-[6px]" data-testid={`color-row-${label}`}>
      <button type="button" aria-expanded={open} aria-label={`${label}: ${auto ? 'each visualisation’s own colour' : value}`} onClick={() => setOpen(!open)} className="flex flex-1 items-center gap-3 rounded-[10px] px-1 py-1 text-left hover:bg-white/[0.04]">
        <Swatch color={value} auto={auto} />
        <span className="flex-1 text-[13.5px] text-white/85">{label}</span>
        <span className="font-mono text-[11.5px] uppercase text-white/40">{auto ? 'scene colours' : value.slice(0, 7)}</span>
      </button>
      {changed && onReset ? <ResetBtn onClick={onReset} label={resetLabel ?? `Reset ${label}`} /> : <span className="w-[26px]" />}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="glass absolute left-0 top-[calc(100%+4px)] z-40 rounded-[18px]"
          >
            <ColorPicker value={value} onChange={onChange} onReset={onReset} resetLabel={resetLabel} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/* ------------------------------------------------------------------ studio */

const targetName = (t: Target) => (t === null ? 'Every visualisation' : ENTRY_BY_KEY[t]?.name ?? t)

function ThemeBar() {
  const a = useAppearance()
  const [renaming, setRenaming] = useState(false)
  const [name, setName] = useState('')
  const saved = a.themes.find((t) => t.id === a.current.id)
  const list = allThemes()
  const doExport = async () => {
    const json = exportTheme(true)
    if (desktop) {
      const r = (await desktop.themeFile.save(a.current.name, json)) as { ok: boolean; file?: string }
      if (r.ok) toast('Theme exported')
      return
    }
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `${a.current.name}.bptheme.json`
    link.click()
    URL.revokeObjectURL(url)
  }
  const fileInput = useRef<HTMLInputElement>(null)
  const doImport = async () => {
    if (desktop) {
      const r = (await desktop.themeFile.open()) as { ok: boolean; json?: string; message?: string; canceled?: boolean }
      if (r.ok && r.json) {
        const res = importTheme(r.json)
        toast(res.ok ? `Imported “${res.name}”` : res.message)
      } else if (!r.canceled) toast(r.message ?? 'Couldn’t open that file.')
      return
    }
    fileInput.current?.click()
  }
  return (
    <div className="mb-4 rounded-[18px] bg-white/[0.035] p-4" data-testid="theme-bar">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex min-w-[220px] flex-1 items-center gap-2">
          <span className="text-[12.5px] text-white/50">Theme</span>
          {renaming ? (
            <input
              autoFocus
              aria-label="Theme name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  if (saved) renameTheme(saved.id, name)
                  else saveTheme(name)
                  setRenaming(false)
                  toast('Theme saved')
                }
                if (e.key === 'Escape') setRenaming(false)
              }}
              onBlur={() => setRenaming(false)}
              className="flex-1 rounded-[10px] bg-white/[0.08] px-3 py-[7px] text-[14px] text-white outline-none ring-1 ring-accent/60"
              data-testid="theme-name-input"
            />
          ) : (
            <select
              aria-label="Choose a theme"
              value={list.some((t) => t.id === a.current.id) ? a.current.id : ''}
              onChange={(e) => e.target.value && applyTheme(e.target.value)}
              className="flex-1 rounded-[10px] bg-white/[0.06] px-3 py-[7px] text-[14px] text-white outline-none ring-1 ring-white/10"
              data-testid="theme-select"
            >
              {!list.some((t) => t.id === a.current.id) && <option value="">{a.current.name} (unsaved)</option>}
              <optgroup label="Starter presets">
                {PRESETS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </optgroup>
              {a.themes.length > 0 && (
                <optgroup label="My themes">
                  {a.themes.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          )}
        </label>
        <ToolBtn icon={Save} label={saved ? 'Save changes' : 'Save as my theme'} onClick={() => (saved ? (saveTheme(), toast('Theme saved')) : (setName(`${a.current.name} (custom)`), setRenaming(true)))} testid="theme-save" />
        <ToolBtn icon={Pencil} label="Rename" disabled={!saved} onClick={() => (setName(a.current.name), setRenaming(true))} testid="theme-rename" />
        <ToolBtn icon={Copy} label="Duplicate" onClick={() => { const id = duplicateTheme(a.current.id) ?? saveTheme(`${a.current.name} copy`); if (id) applyTheme(id); toast('Theme duplicated') }} testid="theme-duplicate" />
        <ToolBtn icon={Trash2} label="Delete" disabled={!saved} onClick={() => { if (saved) { deleteTheme(saved.id); applyTheme(PRESETS[0].id); toast('Theme deleted') } }} testid="theme-delete" />
        <span className="mx-1 h-5 w-px bg-white/15" />
        <ToolBtn icon={Upload} label="Import theme file" onClick={doImport} testid="theme-import" />
        <ToolBtn icon={Download} label="Export theme file" onClick={doExport} testid="theme-export" />
        <ToolBtn icon={RotateCcw} label="Restore default appearance" onClick={() => { restoreDefaults(); toast('Default appearance restored') }} testid="theme-restore" />
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            if (!f) return
            const res = importTheme(await f.text())
            toast(res.ok ? `Imported “${res.name}”` : res.message)
            e.target.value = ''
          }}
        />
      </div>
      <div className="mt-4 flex flex-wrap gap-2" data-testid="preset-gallery">
        {PRESETS.map((t) => {
          const chips = (['background', 'text', 'highlight', 'light', 'particle'] as Role[]).map((r) => t.colors[r] ?? '#000000ff')
          const on = a.current.id === t.id
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => applyTheme(t.id)}
              aria-pressed={on}
              className={`flex items-center gap-2 rounded-full py-[5px] pl-[5px] pr-3 text-[12.5px] transition-colors ${on ? 'bg-white/[0.14] ring-1 ring-white/40' : 'bg-white/[0.05] hover:bg-white/[0.09]'}`}
              data-testid={`preset-${t.id}`}
            >
              <span className="flex -space-x-[6px]">
                {chips.map((c, i) => (
                  <Swatch key={i} color={c} size={16} />
                ))}
              </span>
              <span className="text-white/85">{t.name}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function ToolBtn({ icon: Icon, label, onClick, disabled, testid }: { icon: typeof Save; label: string; onClick: () => void; disabled?: boolean; testid?: string }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="grid h-[34px] w-[34px] place-items-center rounded-full bg-white/[0.06] text-white/80 hover:bg-white/[0.12] hover:text-white disabled:opacity-30" data-testid={testid}>
      <Icon className="h-[15px] w-[15px]" />
    </button>
  )
}

const ANIM_ROWS: { key: keyof AnimParams; label: string; min: number; max: number; step: number; unit: string; basic?: boolean }[] = [
  { key: 'speed', label: 'Animation speed', min: 0, max: 3, step: 0.05, unit: '×', basic: true },
  { key: 'particles', label: 'Particle density', min: 0.1, max: 2, step: 0.05, unit: '×', basic: true },
  { key: 'glow', label: 'Glow intensity', min: 0, max: 2.5, step: 0.05, unit: '×', basic: true },
  { key: 'motion', label: 'Motion intensity', min: 0, max: 2, step: 0.05, unit: '×', basic: true },
  { key: 'blur', label: 'Blur intensity', min: 0, max: 2, step: 0.05, unit: '×' },
  { key: 'bgOpacity', label: 'Visual opacity', min: 0, max: 1, step: 0.01, unit: '' },
  { key: 'audio', label: 'Reaction strength', min: 0, max: 2, step: 0.05, unit: '×' },
]
const TYPE_ROWS: { key: Exclude<keyof Typography, 'font'>; label: string; min: number; max: number; step: number; unit: string; basic?: boolean }[] = [
  { key: 'size', label: 'Font size', min: 50, max: 200, step: 5, unit: '%', basic: true },
  { key: 'weight', label: 'Font weight', min: 100, max: 900, step: 100, unit: '', basic: true },
  { key: 'letterSpacing', label: 'Letter spacing', min: -10, max: 40, step: 1, unit: '' },
  { key: 'lineHeight', label: 'Line spacing', min: 0.8, max: 2, step: 0.05, unit: '' },
  { key: 'opacity', label: 'Text opacity', min: 0.1, max: 1, step: 0.05, unit: '' },
  { key: 'glow', label: 'Text glow', min: 0, max: 2, step: 0.05, unit: '×', basic: true },
  { key: 'shadow', label: 'Text shadow', min: 0, max: 1, step: 0.05, unit: '' },
]

export function StudioView() {
  const a = useAppearance()
  const s = useSettings()
  const [target, setTarget] = useState<Target>(null)
  const adv = a.mode === 'advanced'
  const previewKey = target ?? s.cinemaScene
  const look = useResolvedLook(previewKey)
  const sc = target ? a.scenes[target] : undefined
  const def = target ? lookDef(target) : null

  // Colours shown for the current target.
  const colorRows = useMemo(() => {
    if (target === null) return (adv ? ROLES : BASIC_ROLES).map((r) => ({ role: r, label: ROLE_LABEL[r] }))
    const slots = def?.slots ?? []
    const rows = slots.map((sl) => ({ role: sl.role, label: sl.label }))
    if (adv) for (const r of TEXT_ROLES) if (!rows.some((x) => x.role === r)) rows.push({ role: r, label: ROLE_LABEL[r] })
    return rows
  }, [target, adv, def])

  const isCinema = target === null || !target.startsWith('classic:')

  return (
    <div className="grid h-full grid-cols-[minmax(0,1fr)_minmax(360px,0.9fr)]">
      <div className="scroll-thin h-full overflow-y-auto px-[44px] pb-16 pt-8">
        <div className="mb-5 flex items-end justify-between gap-6">
          <div>
            <h1 className="font-display text-[34px] font-extrabold tracking-[-0.035em]">Studio</h1>
            <p className="mt-1 text-[14px] text-white/50">Make Broken’s Player look like yours. Every change shows up immediately.</p>
          </div>
          <div className="w-[220px]">
            <Segmented<'basic' | 'advanced'>
              label="Detail"
              value={a.mode}
              onChange={(v) => appearance.set({ mode: v })}
              options={[
                { value: 'basic', label: 'Basic' },
                { value: 'advanced', label: 'Advanced' },
              ]}
            />
          </div>
        </div>

        <ThemeBar />

        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-[18px] bg-white/[0.035] px-5 py-4">
          <span className="text-[13px] text-white/60">Editing</span>
          <select
            aria-label="What to customise"
            value={target ?? ''}
            onChange={(e) => setTarget(e.target.value || null)}
            className="min-w-[240px] flex-1 rounded-[10px] bg-white/[0.06] px-3 py-[7px] text-[14px] text-white outline-none ring-1 ring-white/10"
            data-testid="studio-target"
          >
            <option value="">Every visualisation (the theme)</option>
            <optgroup label="Cinematic scenes">
              {CINEMA_SCENES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {a.scenes[c.id] && Object.values(a.scenes[c.id]).some((v) => v && Object.keys(v).length) ? ' •' : ''}
                </option>
              ))}
            </optgroup>
            <optgroup label="Classic styles">
              {STYLES.map((c) => (
                <option key={c.id} value={`classic:${c.id}`}>
                  {c.name}
                  {a.scenes[`classic:${c.id}`] ? ' •' : ''}
                </option>
              ))}
            </optgroup>
          </select>
          {target && (
            <button type="button" onClick={() => { resetScene(target); toast(`${targetName(target)} reset`) }} className="flex items-center gap-2 rounded-full bg-white/10 px-3 py-[6px] text-[12.5px] font-semibold text-white/85 hover:bg-white/15" data-testid="reset-visualisation">
              <RotateCcw className="h-[13px] w-[13px]" /> Reset this visualisation
            </button>
          )}
          <label className="flex w-full items-center justify-between gap-3 pt-1 text-[13px] text-white/70">
            <span>The theme overrides individual visualisation settings</span>
            <Switch label="The theme overrides individual visualisation settings" checked={a.themeWins} onChange={(v) => appearance.set({ themeWins: v })} />
          </label>
        </div>

        <Section title="Colours" hint={target === null ? 'Striped swatches mean each scene keeps its own designed colour for that part.' : `Changes here affect ${targetName(target)} only.`} testid="studio-colours">
          {colorRows.map(({ role, label }) => {
            const globalVal = a.current.colors[role]
            const sceneVal = sc?.colors?.[role]
            const value = target === null ? globalVal ?? look.colors[role] : look.colors[role]
            const auto = target === null && !globalVal
            const changed = target === null ? Boolean(globalVal) && globalVal !== PRESETS.find((p) => p.id === a.current.id)?.colors[role] : Boolean(sceneVal)
            return (
              <ColorRow
                key={role}
                label={label}
                value={value}
                auto={auto}
                changed={target === null ? Boolean(globalVal) : changed}
                onChange={(h) => setColor(target, role, h)}
                onReset={() => setColor(target, role, target === null ? (PRESETS.find((p) => p.id === a.current.id)?.colors[role] ?? null) : null)}
                resetLabel={target === null ? 'Back to the theme’s colour' : 'Back to the theme'}
              />
            )
          })}
        </Section>

        {target && def && def.params.length > 0 && (
          <Section title={`${targetName(target)} controls`} testid="studio-scene">
            {def.params
              .filter((p) => adv || !p.advanced)
              .map((p) => (
                <NumberRow
                  key={p.key}
                  label={p.label}
                  value={look.params[p.key] ?? p.default}
                  min={p.min}
                  max={p.max}
                  step={p.step}
                  unit={p.unit}
                  changed={sc?.params?.[p.key] !== undefined}
                  onChange={(v) => setParam(target, p.key, v)}
                  onReset={() => setParam(target, p.key, null)}
                />
              ))}
          </Section>
        )}

        <Section title="Typography" hint="Lyric type in every visualisation, including full screen." testid="studio-type">
          <div className="flex items-center gap-3 py-[7px]">
            <span className="w-[150px] shrink-0 text-[13.5px] text-white/85">Font family</span>
            <select
              aria-label="Font family"
              value={look.type.font}
              onChange={(e) => setType(target, 'font', e.target.value as Typography['font'])}
              className="flex-1 rounded-[10px] bg-white/[0.06] px-3 py-[7px] text-[14px] text-white outline-none ring-1 ring-white/10"
              style={{ fontFamily: FONTS.find((f) => f.id === look.type.font)?.stack }}
            >
              {FONTS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
            {target && sc?.type?.font ? <ResetBtn onClick={() => setType(target, 'font', null)} label="Reset font" /> : <span className="w-[26px]" />}
          </div>
          {TYPE_ROWS.filter((r) => adv || r.basic).map((r) => (
            <NumberRow
              key={r.key}
              label={r.label}
              value={look.type[r.key]}
              min={r.min}
              max={r.max}
              step={r.step}
              unit={r.unit}
              changed={target ? sc?.type?.[r.key] !== undefined : look.type[r.key] !== DEFAULT_TYPE[r.key]}
              onChange={(v) => setType(target, r.key, v)}
              onReset={() => setType(target, r.key, null)}
            />
          ))}
        </Section>

        <Section title="Animation & effects" testid="studio-anim">
          {ANIM_ROWS.filter((r) => adv || r.basic).map((r) => (
            <NumberRow
              key={r.key}
              label={r.label}
              value={look.anim[r.key]}
              min={r.min}
              max={r.max}
              step={r.step}
              unit={r.unit}
              changed={target ? sc?.anim?.[r.key] !== undefined : look.anim[r.key] !== DEFAULT_ANIM[r.key]}
              onChange={(v) => setAnim(target, r.key, v)}
              onReset={() => setAnim(target, r.key, null)}
            />
          ))}
        </Section>

        {adv && (
          <Section title="Performance" hint="Applies to every cinematic scene." open={false} testid="studio-perf">
            <div className="py-2">
              <Segmented<CinemaQuality>
                label="Rendering quality"
                value={s.cinemaQuality}
                onChange={(v) => setSettings({ cinemaQuality: v })}
                options={[
                  { value: 'auto', label: 'Auto' },
                  { value: 'low', label: 'Low' },
                  { value: 'medium', label: 'Medium' },
                  { value: 'high', label: 'High' },
                  { value: 'ultra', label: 'Ultra' },
                ]}
              />
            </div>
            <div className="py-2">
              <Segmented<string>
                label="Frame rate limit"
                value={String(s.cinemaFps)}
                onChange={(v) => setSettings({ cinemaFps: Number(v) })}
                options={[
                  { value: '30', label: '30 FPS' },
                  { value: '60', label: '60 FPS' },
                  { value: '120', label: '120 FPS' },
                  { value: '0', label: 'Display' },
                ]}
              />
            </div>
            <NumberRow label="Render resolution" value={s.cinemaScale} min={0.4} max={1} step={0.05} unit="" onChange={(v) => setSettings({ cinemaScale: v })} />
            <div className="flex items-center justify-between py-2 text-[13.5px] text-white/85">
              Reduced motion
              <Switch label="Reduced motion" checked={s.reduceMotion} onChange={(v) => setSettings({ reduceMotion: v })} />
            </div>
          </Section>
        )}
      </div>

      <aside className="h-full border-l border-white/[0.06] p-6" aria-label="Live preview">
        <div className="sticky top-6">
          <div className="mb-3 flex items-baseline justify-between">
            <span className="text-[14px] font-semibold text-white/90">Live preview</span>
            <span className="text-[13px] text-white/45">{targetName(previewKey)}</span>
          </div>
          <div className="relative aspect-video overflow-hidden rounded-[18px] ring-1 ring-white/10" data-testid="studio-preview">
            <CinemaStage entryKey={previewKey} showChrome={false} />
          </div>
          {target === null && (
            <div className="mt-3">
              <div className="mb-2 text-[12.5px] text-white/45">Preview with</div>
              <select
                aria-label="Preview scene"
                value={s.cinemaScene}
                onChange={(e) => setSettings({ cinemaScene: e.target.value })}
                className="w-full rounded-[10px] bg-white/[0.06] px-3 py-[7px] text-[13px] text-white outline-none ring-1 ring-white/10"
              >
                {CINEMA_SCENES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
                {STYLES.map((c) => (
                  <option key={c.id} value={`classic:${c.id}`}>
                    {c.name} (classic)
                  </option>
                ))}
              </select>
            </div>
          )}
          {!isCinema && <p className="mt-3 text-[12px] text-white/40">Classic styles also use the backdrop mode chosen in Settings › Background.</p>}
        </div>
      </aside>
    </div>
  )
}
