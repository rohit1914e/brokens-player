import { createStore, useStore } from './store'
import type { Anchor } from './desktop'
import type { StyleId } from './styles'
import { STYLE_BY_ID } from './styles'
import type { MusicSource } from './media'

export type FontId = 'segoe' | 'instrument' | 'rounded' | 'newsreader' | 'bricolage' | 'jost' | 'playfair'
export type BgMode = 'album' | 'gradient' | 'solid' | 'black'
export type Entrance = 'fade' | 'rise' | 'blur' | 'pop'
export type Speed = 'calm' | 'normal' | 'snappy'

export const FONTS: { id: FontId; label: string; stack: string; weight: number }[] = [
  { id: 'segoe', label: 'Segoe UI Variable', stack: '"Segoe UI Variable Display", "Segoe UI", system-ui, sans-serif', weight: 700 },
  { id: 'instrument', label: 'Instrument Sans', stack: '"Instrument Sans Variable", "Segoe UI", sans-serif', weight: 700 },
  { id: 'rounded', label: 'Nunito Rounded', stack: '"Nunito Variable", "Segoe UI", sans-serif', weight: 800 },
  { id: 'newsreader', label: 'Newsreader', stack: '"Newsreader Variable", Georgia, serif', weight: 600 },
  { id: 'bricolage', label: 'Bricolage Grotesque', stack: '"Bricolage Grotesque Variable", "Segoe UI", sans-serif', weight: 800 },
  { id: 'jost', label: 'Jost', stack: '"Jost Variable", "Segoe UI", sans-serif', weight: 600 },
  { id: 'playfair', label: 'Playfair Display', stack: '"Playfair Display", Georgia, serif', weight: 700 },
]
export const FONT_BY_ID = Object.fromEntries(FONTS.map((f) => [f.id, f])) as Record<FontId, (typeof FONTS)[number]>

export type CinemaQuality = 'auto' | 'low' | 'medium' | 'high' | 'ultra'
export type LyricMode = 'minimal' | 'cinematic' | 'immersive'
export type LyricPos = 'auto' | 'top' | 'center' | 'bottom'

export interface Settings {
  version: 1
  /** Selected scene: a cinematic scene id, or "classic:<styleId>". */
  cinemaScene: string
  cinemaFavorites: string[]
  cinemaRecent: string[]
  cinemaLyricMode: LyricMode
  cinemaLyricPos: LyricPos
  cinemaLyricSize: number
  cinemaShowLyrics: boolean
  cinemaShowTrack: boolean
  cinemaQuality: CinemaQuality
  /** Frame cap; 0 = match the display. */
  cinemaFps: number
  cinemaScale: number
  cinemaBloom: boolean
  /** Opt-in: analyse system audio so scenes react to the real sound. */
  cinemaAudio: boolean
  cinemaDisplay: number | null
  /** Where songs come from: a music app detected on this PC, or the built-in demo songs. */
  musicSource: MusicSource
  style: StyleId
  pinned: StyleId[]
  font: FontId
  size: number
  textColor: string
  highlightColor: string
  secondaryColor: string
  matchAlbum: boolean
  bgMode: BgMode
  bgColor: string
  bgColor2: string
  grain: boolean
  dim: number
  transparency: number
  anchor: Anchor
  offsetX: number
  offsetY: number
  overlayScale: number
  overlayDisplay: number | null
  disabledDisplays: number[]
  showOverWindows: boolean
  keepAwake: boolean
  hideInFullscreenApps: boolean
  entrance: Entrance
  speed: Speed
  glow: boolean
  reduceMotion: boolean
  lyricOffset: number
  volume: number
}

export const DEFAULT_COLORS = { textColor: '#ecebe8', highlightColor: '#ff4d55', secondaryColor: '#c9c6c0' }

export const DEFAULTS: Settings = {
  version: 1,
  cinemaScene: 'abyss',
  cinemaFavorites: [],
  cinemaRecent: [],
  cinemaLyricMode: 'cinematic',
  cinemaLyricPos: 'auto',
  cinemaLyricSize: 100,
  cinemaShowLyrics: true,
  cinemaShowTrack: true,
  cinemaQuality: 'auto',
  cinemaFps: 60,
  cinemaScale: 1,
  cinemaBloom: true,
  cinemaAudio: false,
  cinemaDisplay: null,
  musicSource: 'demo',
  style: 'native',
  pinned: ['fisheye', 'constellation'],
  font: 'segoe',
  size: 100,
  ...DEFAULT_COLORS,
  matchAlbum: false,
  bgMode: 'album',
  bgColor: '#101418',
  bgColor2: '#3b1d4a',
  grain: true,
  dim: 20,
  transparency: 72,
  anchor: 'bc',
  offsetX: 0,
  offsetY: 0,
  overlayScale: 1,
  overlayDisplay: null,
  disabledDisplays: [],
  showOverWindows: true,
  keepAwake: true,
  hideInFullscreenApps: true,
  entrance: 'rise',
  speed: 'normal',
  glow: true,
  reduceMotion: false,
  lyricOffset: 0,
  volume: 72,
}

const KEY = 'brokens-player.settings.v1'
const HEX = /^#[0-9a-f]{6}$/i

/** Merge stored JSON over the defaults, dropping anything with the wrong type. */
function sanitize(raw: unknown): Settings {
  const s = { ...DEFAULTS }
  if (!raw || typeof raw !== 'object') return s
  const r = raw as Record<string, unknown>
  for (const k of Object.keys(DEFAULTS) as (keyof Settings)[]) {
    const d = DEFAULTS[k]
    const v = r[k]
    if (v === undefined) continue
    if (k === 'overlayDisplay' || k === 'cinemaDisplay') {
      if (v === null || typeof v === 'number') (s as Record<string, unknown>)[k] = v
    } else if (Array.isArray(d)) {
      if (Array.isArray(v)) (s as Record<string, unknown>)[k] = v.filter((x) => typeof x === typeof (d[0] ?? x))
    } else if (typeof v === typeof d) {
      if (typeof d === 'string' && d.startsWith('#') && !HEX.test(v as string)) continue
      ;(s as Record<string, unknown>)[k] = v
    }
  }
  if (!STYLE_BY_ID[s.style]) s.style = DEFAULTS.style
  s.pinned = s.pinned.filter((p) => STYLE_BY_ID[p])
  if (!FONT_BY_ID[s.font]) s.font = DEFAULTS.font
  if (!['demo', 'spotify', 'apple-music', 'any'].includes(s.musicSource)) s.musicSource = 'demo'
  const strs = (a: unknown[]) => a.filter((x): x is string => typeof x === 'string' && x.length < 60).slice(0, 40)
  s.cinemaFavorites = strs(s.cinemaFavorites)
  s.cinemaRecent = strs(s.cinemaRecent).slice(0, 8)
  if (!['minimal', 'cinematic', 'immersive'].includes(s.cinemaLyricMode)) s.cinemaLyricMode = DEFAULTS.cinemaLyricMode
  if (!['auto', 'top', 'center', 'bottom'].includes(s.cinemaLyricPos)) s.cinemaLyricPos = DEFAULTS.cinemaLyricPos
  if (!['auto', 'low', 'medium', 'high', 'ultra'].includes(s.cinemaQuality)) s.cinemaQuality = DEFAULTS.cinemaQuality
  if (![0, 30, 60, 120].includes(s.cinemaFps)) s.cinemaFps = DEFAULTS.cinemaFps
  s.cinemaScale = Math.min(1, Math.max(0.4, s.cinemaScale))
  s.cinemaLyricSize = Math.min(170, Math.max(60, s.cinemaLyricSize))
  s.size = Math.min(150, Math.max(70, s.size))
  return s
}

function load(): Settings {
  try {
    return sanitize(JSON.parse(localStorage.getItem(KEY) ?? 'null'))
  } catch {
    return { ...DEFAULTS }
  }
}

export const settingsStore = createStore<Settings>(load())

let saveTimer: number | undefined
settingsStore.subscribe(() => {
  window.clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(settingsStore.get()))
    } catch {
      /* storage can be unavailable; settings stay in memory */
    }
  }, 150)
})

/** Apply settings that arrived from another window (overlay sync). */
export function applyExternalSettings(raw: unknown) {
  settingsStore.set(sanitize(raw))
}

window.addEventListener('storage', (e) => {
  if (e.key === KEY && e.newValue) {
    try {
      applyExternalSettings(JSON.parse(e.newValue))
    } catch {
      /* ignore malformed value */
    }
  }
})

export const setSettings = settingsStore.set
export const useSettings = () => useStore(settingsStore, (s) => s)
export const useSetting = <K extends keyof Settings>(k: K) => useStore(settingsStore, (s) => s[k])

export function resetColors() {
  setSettings({ ...DEFAULT_COLORS, matchAlbum: false })
}
export function resetAll() {
  setSettings({ ...DEFAULTS })
}

/** Colours a visualisation should use, after "Match the album cover". */
export function lyricColors(s: Settings, accent: string, light: string) {
  if (s.matchAlbum) return { text: light, highlight: accent, secondary: '#ffffff' }
  return { text: s.textColor, highlight: s.highlightColor, secondary: s.secondaryColor }
}

export const SPEED_FACTOR: Record<Speed, number> = { calm: 1.6, normal: 1, snappy: 0.55 }
