import type * as THREE from 'three'
import type { ParamDef, ResolvedLook, Slot } from '../theme/types'

export type Quality = 'low' | 'medium' | 'high' | 'ultra'

export type CinemaCategory = 'Atmospheric' | 'Cosmic' | 'Cinematic' | 'Abstract' | 'Typography' | 'Minimal'

/** What drives the reactive parts of a scene this frame. */
export interface ReactiveSignal {
  /** 'audio': real analysis of the system audio output. 'lyrics': derived from lyric timing only. 'none': still. */
  source: 'audio' | 'lyrics' | 'none'
  bass: number
  mid: number
  treble: number
  level: number
  /** 1 on a detected beat (or sung word), decaying to 0. */
  beat: number
}

export interface LyricState {
  /** Text of the current line ('' when none). */
  line: string
  lineIndex: number
  word: number
  /** Progress through the current line, 0..1. */
  lineProgress: number
}

export interface Frame {
  /** Scene time in seconds (slowed by reduced motion, frozen while paused). */
  time: number
  dt: number
  signal: ReactiveSignal
  lyric: LyricState
  width: number
  height: number
  reduceMotion: boolean
  /** Motion intensity from the user's look, 0..2. */
  motion: number
  /** Scene parameters from the user's look. */
  params: Record<string, number>
}

export interface SceneContext {
  quality: Quality
  renderer: THREE.WebGLRenderer
  /** Bloom is composited after the scene: shaders must output linear colour. */
  linearOutput: boolean
  /** The scene's controls; helpers declare them as `u_p_<key>` uniforms. */
  params: ParamDef[]
}

export interface SceneInstance {
  scene: THREE.Scene
  camera: THREE.Camera
  update(f: Frame): void
  resize(w: number, h: number): void
  dispose(): void
  bloom?: { strength: number; radius: number; threshold: number }
  /** Where lyrics read best over this scene. */
  lyricAnchor?: 'center' | 'lower' | 'upper'
  /** Soft scenes render below native resolution (multiplied with the user's scale). */
  renderScale?: number
  /** Called when the sung line changes (scenes that draw the lyric themselves). */
  setLine?(text: string): void
  /** Colours/parameters changed: update anything that isn't a shader uniform. */
  onLook?(look: ResolvedLook): void
}

export interface SceneDef {
  id: string
  name: string
  category: CinemaCategory
  description: string
  /** Colours this scene uses, with its designed defaults. */
  slots: Slot[]
  /** Scene-specific controls. A "speed" param scales the scene's clock. */
  params: ParamDef[]
  create(ctx: SceneContext): SceneInstance
}

export const QUALITY: Record<Quality, { steps: number; particles: number; bloom: boolean; scale: number }> = {
  low: { steps: 10, particles: 0.25, bloom: false, scale: 0.6 },
  medium: { steps: 18, particles: 0.5, bloom: false, scale: 0.8 },
  high: { steps: 28, particles: 1, bloom: true, scale: 1 },
  ultra: { steps: 40, particles: 1.6, bloom: true, scale: 1 },
}
