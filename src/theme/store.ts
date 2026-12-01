import { createStore, useStore } from '../lib/store'
import { FONT_BY_ID, settingsStore } from '../lib/settings'
import { normHex } from './color'
import { DEFAULT_ANIM, DEFAULT_THEME, DEFAULT_TYPE, PRESETS } from './presets'
import { ROLES, type AnimParams, type Appearance, type ParamDef, type Palette, type ResolvedLook, type Role, type SceneConfig, type Slot, type Theme, type Typography } from './types'

const KEY = 'brokens-player.appearance.v1'

/* ------------------------------------------------------------- validation */

const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d)
const ANIM_LIMITS: Record<keyof AnimParams, [number, number]> = {
  speed: [0, 3],
  particles: [0.1, 2],
  glow: [0, 2.5],
  blur: [0, 2],
  motion: [0, 2],
  bgOpacity: [0, 1],
  audio: [0, 2],
}
const TYPE_LIMITS: Record<Exclude<keyof Typography, 'font'>, [number, number]> = {
  weight: [100, 900],
  size: [50, 200],
  letterSpacing: [-10, 40],
  lineHeight: [0.8, 2],
  opacity: [0.1, 1],
  glow: [0, 2],
  shadow: [0, 1],
}

export function cleanPalette(raw: unknown): Palette {
  const out: Palette = {}
  if (!raw || typeof raw !== 'object') return out
  for (const r of ROLES) {
    const h = normHex((raw as Record<string, unknown>)[r])
    if (h) out[r] = h
  }
  return out
}
function cleanAnim(raw: unknown, partial: boolean): Partial<AnimParams> {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const out: Partial<AnimParams> = {}
  for (const k of Object.keys(ANIM_LIMITS) as (keyof AnimParams)[]) {
    if (partial && typeof r[k] !== 'number') continue
    out[k] = num(r[k], ANIM_LIMITS[k][0], ANIM_LIMITS[k][1], DEFAULT_ANIM[k])
  }
  return out
}
function cleanType(raw: unknown, partial: boolean): Partial<Typography> {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const out: Partial<Typography> = {}
  if (typeof r.font === 'string' && FONT_BY_ID[r.font as Typography['font']]) out.font = r.font as Typography['font']
  else if (!partial) out.font = DEFAULT_TYPE.font
  for (const k of Object.keys(TYPE_LIMITS) as Exclude<keyof Typography, 'font'>[]) {
    if (partial && typeof r[k] !== 'number') continue
    out[k] = num(r[k], TYPE_LIMITS[k][0], TYPE_LIMITS[k][1], DEFAULT_TYPE[k])
  }
  return out
}
const cleanName = (v: unknown, d: string) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 48) : d)
const cleanId = (v: unknown) => (typeof v === 'string' && /^[a-z0-9-]{1,48}$/i.test(v) ? v : newId())

export function cleanTheme(raw: unknown): Theme {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return {
    id: cleanId(r.id),
    name: cleanName(r.name, 'Untitled theme'),
    colors: cleanPalette(r.colors),
    anim: cleanAnim(r.anim, false) as AnimParams,
    type: cleanType(r.type, false) as Typography,
  }
}
function cleanScene(raw: unknown): SceneConfig {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const params: Record<string, number> = {}
  if (r.params && typeof r.params === 'object')
    for (const [k, v] of Object.entries(r.params as Record<string, unknown>)) if (/^[a-z][a-zA-Z0-9]{0,30}$/.test(k) && typeof v === 'number' && Number.isFinite(v)) params[k] = v
  return { colors: cleanPalette(r.colors), anim: cleanAnim(r.anim, true), type: cleanType(r.type, true), params }
}

function sanitize(raw: unknown): Appearance {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const scenes: Record<string, SceneConfig> = {}
  if (r.scenes && typeof r.scenes === 'object')
    for (const [k, v] of Object.entries(r.scenes as Record<string, unknown>).slice(0, 80)) if (/^[a-z0-9:-]{1,60}$/.test(k)) scenes[k] = cleanScene(v)
  const current = r.current ? { ...cleanTheme(r.current), builtIn: false } : copyOf(DEFAULT_THEME)
  return {
    version: 1,
    current,
    themes: Array.isArray(r.themes) ? r.themes.slice(0, 60).map(cleanTheme) : [],
    scenes,
    themeWins: r.themeWins === true,
    mode: r.mode === 'advanced' ? 'advanced' : 'basic',
  }
}

function newId() {
  return `t-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`
}
function copyOf(t: Theme, name = t.name): Theme {
  return { id: t.builtIn ? t.id : t.id, name, colors: { ...t.colors }, anim: { ...t.anim }, type: { ...t.type } }
}

/* ---------------------------------------------------------------- loading */

function load(): Appearance {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return sanitize(JSON.parse(raw))
  } catch {
    /* fall through */
  }
  // First run: carry over the colours and font chosen in earlier versions.
  const s = settingsStore.get()
  const a = sanitize(null)
  a.current.colors.text = normHex(s.textColor) ?? a.current.colors.text
  a.current.colors.highlight = normHex(s.highlightColor) ?? a.current.colors.highlight
  a.current.colors.secondary = normHex(s.secondaryColor) ?? a.current.colors.secondary
  a.current.type.font = s.font
  a.current.type.size = s.size
  return a
}

export const appearance = createStore<Appearance>(load())

let saveTimer: number | undefined
let version = 0
appearance.subscribe(() => {
  version++
  cache.clear()
  window.clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(appearance.get()))
    } catch {
      /* storage unavailable */
    }
  }, 150)
})

/** Apply appearance received from another window or an import. */
export function applyExternalAppearance(raw: unknown) {
  appearance.set(sanitize(raw))
}

window.addEventListener('storage', (e) => {
  if (e.key === KEY && e.newValue) {
    try {
      applyExternalAppearance(JSON.parse(e.newValue))
    } catch {
      /* ignore */
    }
  }
})

/* ------------------------------------------------- what each visual exposes */

export interface LookDef {
  slots: Slot[]
  params: ParamDef[]
}
const registry = new Map<string, LookDef>()
export function registerLook(key: string, def: LookDef) {
  registry.set(key, def)
  cache.clear()
}
export function lookDef(key: string): LookDef {
  return registry.get(key) ?? { slots: [], params: [] }
}

const BASE_FALLBACK: Record<Role, string> = {
  background: '#000000ff',
  text: '#ecebe8ff',
  secondary: '#c9c6c0ff',
  highlight: '#ff4d55ff',
  previous: '#ecebe847',
  upcoming: '#ecebe842',
  accent: '#e0313aff',
  glow: '#ff1a10ff',
  border: '#ffffff17',
  shadow: '#000000b3',
  particle: '#ff4030ff',
  star: '#f2ebe6ff',
  light: '#ff0e09ff',
  ambient: '#0b090bff',
  gradientA: '#3a0a0dff',
  gradientB: '#0a0203ff',
  cloud: '#ffffffff',
  smoke: '#f2ede6ff',
  nebula: '#6b0508ff',
  wave: '#d90810ff',
  fluid: '#ff0a08ff',
  object: '#141215ff',
}

const cache = new Map<string, ResolvedLook>()

/** The fully resolved look for one visualisation. Stable until appearance changes. */
export function resolve(key: string): ResolvedLook {
  const hit = cache.get(key)
  if (hit) return hit
  const a = appearance.get()
  const t = a.current
  const sc = a.scenes[key] ?? {}
  const def = lookDef(key)
  const slotDefault = new Map(def.slots.map((s) => [s.role, s.default]))
  const own = new Set(def.slots.filter((s) => s.own).map((s) => s.role))
  const colors = {} as Record<Role, string>
  for (const r of ROLES) {
    const tv = t.colors[r]
    const ov = sc.colors?.[r]
    colors[r] = own.has(r) ? (ov ?? slotDefault.get(r) ?? BASE_FALLBACK[r]) : ((a.themeWins ? (tv ?? ov) : (ov ?? tv)) ?? slotDefault.get(r) ?? BASE_FALLBACK[r])
  }
  const params: Record<string, number> = {}
  for (const p of def.params) params[p.key] = sc.params?.[p.key] ?? p.default
  const look: ResolvedLook = {
    colors,
    anim: { ...t.anim, ...(a.themeWins ? {} : sc.anim) },
    type: { ...t.type, ...(a.themeWins ? {} : sc.type) },
    params,
  }
  cache.set(key, look)
  return look
}

export const useResolvedLook = (key: string) => useStore(appearance, () => resolve(key))
export const useAppearance = () => useStore(appearance, (a) => a)
export const appearanceVersion = () => version

/* ---------------------------------------------------------------- editing */

/** null target = the global theme. */
export type Target = string | null

export function setColor(target: Target, role: Role, hex: string | null) {
  appearance.set((a) => {
    if (target === null) {
      const colors = { ...a.current.colors }
      if (hex) colors[role] = hex
      else delete colors[role]
      return { current: { ...a.current, colors } }
    }
    const sc = a.scenes[target] ?? {}
    const colors = { ...sc.colors }
    if (hex) colors[role] = hex
    else delete colors[role]
    return { scenes: { ...a.scenes, [target]: { ...sc, colors } } }
  })
}

export function setAnim(target: Target, key: keyof AnimParams, v: number | null) {
  appearance.set((a) => {
    if (target === null) return { current: { ...a.current, anim: { ...a.current.anim, [key]: v ?? DEFAULT_ANIM[key] } } }
    const sc = a.scenes[target] ?? {}
    const anim = { ...sc.anim }
    if (v === null) delete anim[key]
    else anim[key] = v
    return { scenes: { ...a.scenes, [target]: { ...sc, anim } } }
  })
}

export function setType<K extends keyof Typography>(target: Target, key: K, v: Typography[K] | null) {
  appearance.set((a) => {
    if (target === null) return { current: { ...a.current, type: { ...a.current.type, [key]: v ?? DEFAULT_TYPE[key] } } }
    const sc = a.scenes[target] ?? {}
    const type = { ...sc.type }
    if (v === null) delete type[key]
    else type[key] = v
    return { scenes: { ...a.scenes, [target]: { ...sc, type } } }
  })
}

export function setParam(target: string, key: string, v: number | null) {
  appearance.set((a) => {
    const sc = a.scenes[target] ?? {}
    const params = { ...sc.params }
    if (v === null) delete params[key]
    else params[key] = v
    return { scenes: { ...a.scenes, [target]: { ...sc, params } } }
  })
}

export function resetScene(target: string) {
  appearance.set((a) => {
    const scenes = { ...a.scenes }
    delete scenes[target]
    return { scenes }
  })
}

export function hasOverrides(target: string) {
  const sc = appearance.get().scenes[target]
  return Boolean(sc && (Object.keys(sc.colors ?? {}).length || Object.keys(sc.anim ?? {}).length || Object.keys(sc.type ?? {}).length || Object.keys(sc.params ?? {}).length))
}

/* ----------------------------------------------------------------- themes */

export const allThemes = () => [...PRESETS, ...appearance.get().themes]

/** Load a preset or saved theme into the working theme. */
export function applyTheme(id: string) {
  const t = allThemes().find((x) => x.id === id)
  if (t) appearance.set({ current: { ...copyOf(t), builtIn: false } })
}

/** Save the working theme. Overwrites when it came from a saved custom theme. */
export function saveTheme(name?: string) {
  const a = appearance.get()
  const existing = a.themes.find((t) => t.id === a.current.id)
  if (existing && !name) {
    appearance.set({ themes: a.themes.map((t) => (t.id === existing.id ? { ...copyOf(a.current), id: existing.id, name: existing.name } : t)) })
    return existing.id
  }
  const t: Theme = { ...copyOf(a.current), id: newId(), name: cleanName(name, `${a.current.name} (custom)`) }
  appearance.set({ themes: [...a.themes, t], current: { ...copyOf(t) } })
  return t.id
}

export function renameTheme(id: string, name: string) {
  appearance.set((a) => ({
    themes: a.themes.map((t) => (t.id === id ? { ...t, name: cleanName(name, t.name) } : t)),
    current: a.current.id === id ? { ...a.current, name: cleanName(name, a.current.name) } : a.current,
  }))
}

export function duplicateTheme(id: string) {
  const t = allThemes().find((x) => x.id === id)
  if (!t) return null
  const copy: Theme = { ...copyOf(t), id: newId(), name: `${t.name} copy` }
  appearance.set((a) => ({ themes: [...a.themes, copy] }))
  return copy.id
}

export function deleteTheme(id: string) {
  appearance.set((a) => ({ themes: a.themes.filter((t) => t.id !== id) }))
}

/** Theme file for sharing. Includes per-visualisation settings when asked. */
export function exportTheme(withScenes = true) {
  const a = appearance.get()
  return JSON.stringify(
    { format: 'brokens-player-theme', version: 1, theme: { ...copyOf(a.current) }, scenes: withScenes ? a.scenes : undefined, themeWins: a.themeWins },
    null,
    2,
  )
}

/** Import a theme file: adds it to saved themes and makes it current. */
export function importTheme(json: string): { ok: true; name: string } | { ok: false; message: string } {
  let raw: unknown
  try {
    if (json.length > 500_000) return { ok: false, message: 'That file is too large to be a theme.' }
    raw = JSON.parse(json)
  } catch {
    return { ok: false, message: 'That file isn’t valid JSON.' }
  }
  const r = raw as Record<string, unknown>
  if (!r || r.format !== 'brokens-player-theme') return { ok: false, message: 'That file isn’t a Broken’s Player theme.' }
  const t = { ...cleanTheme(r.theme), id: newId() }
  const scenes = r.scenes && typeof r.scenes === 'object' ? sanitize({ scenes: r.scenes }).scenes : null
  appearance.set((a) => ({ themes: [...a.themes, t], current: copyOf(t), ...(scenes ? { scenes } : {}) }))
  return { ok: true, name: t.name }
}

export function restoreDefaults() {
  appearance.set({ current: copyOf(DEFAULT_THEME), scenes: {}, themeWins: false })
}

/* --------------------------------------------- quick edits of the global theme */

/** A global theme colour as #rrggbb (for simple colour wells). */
export const useThemeColor = (role: Role) => useStore(appearance, (a) => (a.current.colors[role] ?? resolve('classic:ship').colors[role]).slice(0, 7))
/** Set a global theme colour from #rrggbb, keeping its current alpha. */
export function setThemeColor(role: Role, hex: string) {
  const cur = appearance.get().current.colors[role]
  const alpha = cur && cur.length === 9 ? cur.slice(7) : 'ff'
  const h = normHex(hex)
  if (h) setColor(null, role, h.slice(0, 7) + alpha)
}
export const useThemeType = <K extends keyof Typography>(k: K) => useStore(appearance, (a) => a.current.type[k])
/** Put the lyric colours back to the house look. */
export function resetLyricColors() {
  for (const r of ['text', 'highlight', 'secondary', 'previous', 'upcoming'] as Role[]) setColor(null, r, DEFAULT_THEME.colors[r] ?? null)
}
