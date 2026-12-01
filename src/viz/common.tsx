import { createContext, useContext, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { motion, type TargetAndTransition } from 'framer-motion'
import type { Cursor, Track } from '../lib/tracks'
import { FONT_BY_ID, SPEED_FACTOR, lyricColors, type Entrance, type Settings } from '../lib/settings'
import type { ResolvedLook } from '../theme/types'
import { withAlpha } from '../theme/color'

/** The resolved look of the style being drawn (set by StylePreview). */
export const LookContext = createContext<ResolvedLook | null>(null)

/** Every visualisation draws on this fixed canvas, then gets scaled to fit. */
export const W = 1000
export const H = 560

export interface VizProps {
  track: Track
  cursor: Cursor
  s: Settings
  /** Small tile rendering: skip expensive effects. */
  mini?: boolean
}

export interface LyricColors {
  text: string
  highlight: string
  secondary: string
  /** Colour for words not yet sung (may carry its own alpha). */
  upcoming?: string
  /** Strength of the glow on the sung word. */
  glowK: number
}

export function useLook(track: Track, s: Settings) {
  const look = useContext(LookContext)
  const font = FONT_BY_ID[look?.type.font ?? s.font]
  const album = s.matchAlbum ? lyricColors(s, track.accent, track.palette[2]) : null
  const c = look?.colors
  const colors: LyricColors = {
    text: album?.text ?? c?.text ?? s.textColor,
    highlight: album?.highlight ?? c?.highlight ?? s.highlightColor,
    secondary: album?.secondary ?? c?.secondary ?? s.secondaryColor,
    upcoming: album ? undefined : c?.upcoming,
    glowK: look ? look.type.glow : 1,
  }
  const k = SPEED_FACTOR[s.speed] / Math.max(0.1, look?.anim.speed ?? 1)
  const dur = s.reduceMotion ? 0 : 0.38 * k
  return { font, colors, dur, scale: (look?.type.size ?? s.size) / 100 }
}

export type WordState = 'past' | 'current' | 'future'

export function wordState(i: number, current: number): WordState {
  return i < current ? 'past' : i === current ? 'current' : 'future'
}

const ENTER: Record<Entrance, TargetAndTransition> = {
  fade: { opacity: 0 },
  rise: { opacity: 0, y: 22 },
  blur: { opacity: 0, filter: 'blur(12px)' },
  pop: { opacity: 0, scale: 0.55 },
}
const SHOWN: TargetAndTransition = { opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }

export function enterFrom(e: Entrance) {
  return ENTER[e]
}
export const enterTo = SHOWN

/** Colour + glow for a word in a given state. */
export function wordStyle(
  state: WordState,
  colors: { text: string; highlight: string; upcoming?: string; glowK?: number },
  glow: boolean,
  dimOpacity = 0.26,
): CSSProperties {
  const g = colors.glowK ?? 1
  if (state === 'current')
    return {
      color: colors.highlight,
      textShadow: glow && g > 0 ? `0 0 ${28 * g}px ${withAlpha(colors.highlight, 0.53)}, 0 0 2px ${colors.highlight}` : undefined,
    }
  if (state === 'past') return { color: colors.text }
  return colors.upcoming ? { color: colors.upcoming } : { color: colors.text, opacity: dimOpacity }
}

/** Scales the fixed W×H canvas into whatever box it sits in ("contain"). */
export function Stage({ children, className = '', style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => {
      const r = el.getBoundingClientRect()
      setScale(Math.min(r.width / W, r.height / H))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return (
    <div ref={ref} className={`absolute inset-0 overflow-hidden ${className}`} style={style}>
      <div
        className="absolute left-1/2 top-1/2"
        style={{
          width: W,
          height: H,
          transform: `translate(-50%, -50%) scale(${scale})`,
          visibility: scale ? 'visible' : 'hidden',
        }}
      >
        {children}
      </div>
    </div>
  )
}

const GRAIN =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .55 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")"

/** Full-bleed background behind a visualisation, from the album colours or the user's choice. */
export function Backdrop({
  track,
  s,
  opacity = 1,
  className = '',
}: {
  track: Track
  s: Settings
  opacity?: number
  className?: string
}) {
  const [deep, mid, light] = track.palette
  const look = useContext(LookContext)
  const tc = look?.colors
  opacity *= look?.anim.bgOpacity ?? 1
  let bg: string
  switch (s.bgMode) {
    case 'album':
      bg = [
        `radial-gradient(60% 70% at 78% 38%, ${light}cc 0%, transparent 60%)`,
        `radial-gradient(70% 80% at 30% 20%, ${mid} 0%, transparent 70%)`,
        `radial-gradient(90% 90% at 50% 100%, #000 10%, transparent 70%)`,
        `linear-gradient(180deg, ${mid} 0%, ${deep} 70%, #000 100%)`,
      ].join(',')
      break
    case 'gradient':
      bg = `linear-gradient(150deg, ${tc?.gradientA ?? s.bgColor} 0%, ${tc?.gradientB ?? s.bgColor2} 100%)`
      break
    case 'solid':
      bg = tc?.background ?? s.bgColor
      break
    default:
      bg = tc?.background ?? '#000'
  }
  return (
    <div className={`absolute inset-0 ${className}`} style={{ opacity }} aria-hidden>
      <motion.div
        key={`${track.id}-${s.bgMode}`}
        className="absolute inset-0"
        style={{ background: bg }}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: s.reduceMotion ? 0 : 0.9 }}
      />
      {s.dim > 0 && <div className="absolute inset-0 bg-black" style={{ opacity: s.dim / 100 }} />}
      {s.grain && <div className="absolute inset-0 opacity-[0.16] mix-blend-overlay" style={{ backgroundImage: GRAIN }} />}
    </div>
  )
}
