// Broken's Player theme model.
//
// A Theme is a palette (colour roles), animation values and typography.
// Visualisations declare which roles they use, with their own designed defaults.
// Resolution for any visualisation:
//   per-visualisation override  >  theme value  >  the visualisation's designed default
// (or theme first, when "the theme overrides individual styles" is on).

import type { FontId } from '../lib/settings'

export const ROLES = [
  'background',
  'text',
  'secondary',
  'highlight',
  'previous',
  'upcoming',
  'accent',
  'glow',
  'border',
  'shadow',
  'particle',
  'star',
  'light',
  'ambient',
  'gradientA',
  'gradientB',
  'cloud',
  'smoke',
  'nebula',
  'wave',
  'fluid',
  'object',
] as const
export type Role = (typeof ROLES)[number]

export const ROLE_LABEL: Record<Role, string> = {
  background: 'Background',
  text: 'Primary text',
  secondary: 'Secondary text',
  highlight: 'Current lyric',
  previous: 'Previous lyric',
  upcoming: 'Upcoming lyric',
  accent: 'Accent',
  glow: 'Glow',
  border: 'Border',
  shadow: 'Shadow',
  particle: 'Particles',
  star: 'Stars & highlights',
  light: 'Primary light',
  ambient: 'Ambient light',
  gradientA: 'Gradient start',
  gradientB: 'Gradient end',
  cloud: 'Clouds & fog',
  smoke: 'Smoke',
  nebula: 'Nebula',
  wave: 'Waves',
  fluid: 'Liquid',
  object: 'Objects',
}

/** Roles shown in Basic mode. */
export const BASIC_ROLES: Role[] = ['background', 'text', 'highlight', 'secondary', 'accent', 'glow', 'particle', 'light']
/** Roles that only colour the lyric text and app UI. Always set in a theme. */
export const TEXT_ROLES: Role[] = ['text', 'secondary', 'highlight', 'previous', 'upcoming', 'accent', 'border', 'shadow']

export interface AnimParams {
  /** Animation speed multiplier. */
  speed: number
  /** Particle density multiplier. */
  particles: number
  glow: number
  blur: number
  /** How far things drift and sway. */
  motion: number
  /** Opacity of the visualisation over its background colour. */
  bgOpacity: number
  /** How strongly the music (or lyric timing) drives the scene. */
  audio: number
}

export interface Typography {
  font: FontId
  weight: number
  /** Percent. */
  size: number
  /** In hundredths of an em. */
  letterSpacing: number
  lineHeight: number
  opacity: number
  /** Glow on the current word, 0..2. */
  glow: number
  /** Drop shadow strength, 0..1. */
  shadow: number
}

/** Colours are "#rrggbbaa". A missing scene role means "use each scene's designed colour". */
export type Palette = Partial<Record<Role, string>>

export interface Theme {
  id: string
  name: string
  builtIn?: boolean
  colors: Palette
  anim: AnimParams
  type: Typography
}

export interface SceneConfig {
  colors?: Palette
  anim?: Partial<AnimParams>
  type?: Partial<Typography>
  params?: Record<string, number>
}

export interface Appearance {
  version: 1
  /** The working theme: what the app shows now. */
  current: Theme
  /** Saved custom themes. */
  themes: Theme[]
  /** Per-visualisation configuration, keyed by scene id or "classic:<style>". */
  scenes: Record<string, SceneConfig>
  /** When true, the theme wins over per-visualisation colour/animation/type overrides. */
  themeWins: boolean
  mode: 'basic' | 'advanced'
}

/** A colour slot a visualisation exposes. */
export interface Slot {
  role: Role
  label: string
  /** The visualisation's designed colour for this role. */
  default: string
  /** The theme doesn't recolour this slot; only this visualisation's own override does. */
  own?: boolean
}

/** A numeric control a visualisation exposes. */
export interface ParamDef {
  key: string
  label: string
  min: number
  max: number
  step: number
  default: number
  advanced?: boolean
  /** Shown next to the value, e.g. "×" or "%". */
  unit?: string
}

/** Everything a visualisation needs to draw itself in the user's style. */
export interface ResolvedLook {
  colors: Record<Role, string>
  anim: AnimParams
  type: Typography
  params: Record<string, number>
}
