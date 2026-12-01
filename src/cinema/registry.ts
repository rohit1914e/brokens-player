import type { CinemaCategory, SceneDef } from './types'
import { abyss } from './scenes/abyss'
import { crimsonNebula } from './scenes/crimsonNebula'
import { smokeSilence } from './scenes/smokeSilence'
import { afterRain } from './scenes/afterRain'
import { eclipse } from './scenes/eclipse'
import { blackHole } from './scenes/blackHole'
import { stardust } from './scenes/stardust'
import { liquidEmotion } from './scenes/liquidEmotion'
import { redTides } from './scenes/redTides'
import { fracture } from './scenes/fracture'
import { lastLight } from './scenes/lastLight'
import { midnight } from './scenes/midnight'
import { monolith } from './scenes/monolith'
import { STYLES, STYLE_BY_ID, type StyleId } from '../lib/styles'
import { registerLook } from '../theme/store'
import type { Slot } from '../theme/types'

/** Every cinematic scene, in browsing order. */
export const CINEMA_SCENES: SceneDef[] = [
  abyss,
  crimsonNebula,
  smokeSilence,
  afterRain,
  eclipse,
  blackHole,
  stardust,
  liquidEmotion,
  redTides,
  fracture,
  lastLight,
  midnight,
  monolith,
]

/** Colours every classic lyric style uses. */
const CLASSIC_SLOTS: Slot[] = [
  { role: 'background', label: 'Background', default: '#000000ff' },
  { role: 'gradientA', label: 'Gradient start', default: '#101418ff' },
  { role: 'gradientB', label: 'Gradient end', default: '#3b1d4aff' },
  { role: 'text', label: 'Lyric text', default: '#ecebe8ff' },
  { role: 'highlight', label: 'Current word', default: '#ff4d55ff' },
  { role: 'upcoming', label: 'Upcoming words', default: '#ecebe842' },
  { role: 'secondary', label: 'Secondary text', default: '#c9c6c0ff' },
]
const NATIVE_SLOTS: Slot[] = [
  { role: 'accent', label: 'Sent bubbles & accents', default: '#0a84ffff', own: true },
  { role: 'object', label: 'Cards & received bubbles', default: '#2c2c2eff', own: true },
]
for (const s of CINEMA_SCENES) registerLook(s.id, { slots: s.slots, params: s.params })
for (const s of STYLES) registerLook(`classic:${s.id}`, { slots: s.ownColours ? [...CLASSIC_SLOTS, ...NATIVE_SLOTS] : CLASSIC_SLOTS, params: [] })

export const CINEMA_BY_ID = Object.fromEntries(CINEMA_SCENES.map((s) => [s.id, s])) as Record<string, SceneDef>

export type BrowserCategory = CinemaCategory | 'Classic'
export const CATEGORIES: BrowserCategory[] = ['Atmospheric', 'Cosmic', 'Cinematic', 'Abstract', 'Typography', 'Minimal', 'Classic']

/** A selectable entry: a cinematic scene, or one of the 13 classic lyric styles. */
export interface Entry {
  key: string
  name: string
  category: BrowserCategory
  description: string
  kind: 'cinema' | 'classic'
}

export const ENTRIES: Entry[] = [
  ...CINEMA_SCENES.map((s) => ({ key: s.id, name: s.name, category: s.category, description: s.description, kind: 'cinema' as const })),
  ...STYLES.map((s) => ({ key: `classic:${s.id}`, name: s.name, category: 'Classic' as const, description: s.description, kind: 'classic' as const })),
]
export const ENTRY_BY_KEY = Object.fromEntries(ENTRIES.map((e) => [e.key, e])) as Record<string, Entry>

export function classicStyle(key: string): StyleId | null {
  if (!key.startsWith('classic:')) return null
  const id = key.slice(8) as StyleId
  return STYLE_BY_ID[id] ? id : null
}

export function resolveKey(key: string): string {
  return ENTRY_BY_KEY[key] ? key : CINEMA_SCENES[0].id
}
