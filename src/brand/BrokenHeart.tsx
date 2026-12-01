import { motion, useAnimationControls, type Transition } from 'framer-motion'
import { useEffect, useId, useMemo } from 'react'
import { COLORS, CRACK_LINE, LEFT_HALF, REST, RIGHT_HALF, SHARDS, TIP } from './logoSvg'
import { useCursor, usePlaying, useTrack } from '../lib/playback'
import { useSetting } from '../lib/settings'

type Mode = 'intro' | 'live' | 'still'

interface Props {
  size: number
  /** intro: the launch sequence. live: idle heartbeat, synced pulse while playing. still: no motion. */
  mode?: Mode
  glow?: boolean
  className?: string
  title?: string
}

const INTRO = 2.1

/** Embers that drift up out of the split during the intro. */
const EMBERS = [
  { x: 250, y: 220, dx: -40, dy: -170, r: 4, d: 0.75 },
  { x: 262, y: 300, dx: 46, dy: -210, r: 3, d: 0.85 },
  { x: 240, y: 260, dx: -70, dy: -120, r: 2.5, d: 0.95 },
  { x: 270, y: 200, dx: 30, dy: -150, r: 2.5, d: 1.05 },
  { x: 252, y: 360, dx: -24, dy: -240, r: 3, d: 0.9 },
  { x: 266, y: 340, dx: 70, dy: -160, r: 2, d: 1.1 },
]

export function BrokenHeart({ size, mode = 'live', glow = true, className = '', title = "Broken's Player" }: Props) {
  const raw = useId().replace(/:/g, '')
  const id = (n: string) => `${raw}-${n}`
  const playing = usePlaying()
  const track = useTrack()
  const reduce = useSetting('reduceMotion')
  const m: Mode = reduce ? 'still' : mode
  // Demo songs have a known tempo. Detected songs don't, so the heart beats on each sung word instead.
  const beat = track.bpm ? 60 / track.bpm : 0.75
  const wordBeat = m === 'live' && playing && !track.bpm
  const cursor = useCursor()
  const wordCode = cursor.line * 1000 + cursor.word
  const controls = useAnimationControls()
  useEffect(() => {
    if (wordBeat && cursor.word >= 0) void controls.start({ scale: [1, 1.045, 1], transition: { duration: 0.42, times: [0, 0.25, 1], ease: 'easeOut' } })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wordCode, wordBeat])

  // Heartbeat (scale of the whole mark).
  const pulse = useMemo(() => {
    if (m === 'still') return { animate: { scale: 1 }, transition: { duration: 0.3 } as Transition }
    if (m === 'intro')
      return {
        animate: { scale: [0.82, 1, 1, 1.075, 0.995, 1.045, 1] },
        transition: { duration: INTRO, times: [0, 0.28, 0.55, 0.64, 0.72, 0.8, 1], ease: 'easeOut' } as Transition,
      }
    if (playing && track.bpm)
      return {
        animate: { scale: [1, 1.05, 0.995, 1.022, 1] },
        transition: { duration: beat, times: [0, 0.14, 0.32, 0.46, 1], repeat: Infinity, ease: 'easeOut' } as Transition,
      }
    return {
      animate: { scale: [1, 1.018, 1, 1.01, 1] },
      transition: { duration: 2.8, times: [0, 0.1, 0.22, 0.32, 1], repeat: Infinity, ease: 'easeInOut' } as Transition,
    }
  }, [m, playing, beat, track.bpm])

  // The halves part and close: closed at launch, open wide, then settle.
  const halves = (dir: -1 | 1) => {
    if (m === 'intro')
      return {
        animate: { x: [dir * -REST.spread, dir * -REST.spread, dir * 12, dir * -2, 0] },
        transition: { duration: INTRO * 0.8, times: [0, 0.3, 0.55, 0.78, 1], ease: 'easeInOut' } as Transition,
      }
    if (m === 'live' && playing && track.bpm)
      return {
        animate: { x: [0, dir * 2.5, 0] },
        transition: { duration: beat, times: [0, 0.16, 1], repeat: Infinity, ease: 'easeOut' } as Transition,
      }
    return { animate: { x: 0 }, transition: { duration: 0.6 } as Transition }
  }

  const glowAnim = useMemo(() => {
    if (m === 'still') return { animate: { opacity: 0.35 }, transition: { duration: 0.3 } as Transition }
    if (m === 'intro')
      return {
        animate: { opacity: [0, 0, 0.95, 0.45, 0.7, 0.4] },
        transition: { duration: INTRO, times: [0, 0.4, 0.64, 0.72, 0.8, 1] } as Transition,
      }
    if (playing && track.bpm)
      return { animate: { opacity: [0.4, 0.75, 0.4] }, transition: { duration: beat, times: [0, 0.15, 1], repeat: Infinity } as Transition }
    return { animate: { opacity: [0.22, 0.36, 0.22] }, transition: { duration: 2.8, repeat: Infinity, ease: 'easeInOut' } as Transition }
  }, [m, playing, beat, track.bpm])

  // A plain render function (not a component) so halves never remount mid-animation.
  const half = (d: string, side: 'l' | 'r') => {
    const rot = side === 'l' ? REST.leftRotate : REST.rightRotate
    const spread = side === 'l' ? -REST.spread : REST.spread
    const h = halves(side === 'l' ? -1 : 1)
    return (
      <motion.g initial={false} animate={h.animate} transition={h.transition}>
        <g transform={`translate(${spread} 0) rotate(${rot} ${TIP.x} ${TIP.y})`}>
          <path d={d} fill={COLORS.edge} transform="translate(0 7)" />
          <path d={d} fill={`url(#${id('fill')})`} />
          <path d={d} fill={`url(#${id('shade')})`} />
          {side === 'l' ? (
            <>
              <ellipse cx="150" cy="142" rx="64" ry="28" transform="rotate(-30 150 142)" fill={`url(#${id('spec')})`} opacity={0.75} />
              <path d={CRACK_LINE} fill="none" stroke={COLORS.deep} strokeWidth={3} opacity={0.7} />
            </>
          ) : (
            <>
              <ellipse cx="366" cy="138" rx="56" ry="24" transform="rotate(28 366 138)" fill={`url(#${id('spec')})`} opacity={0.42} />
              <path d={CRACK_LINE} fill="none" stroke={COLORS.hi} strokeWidth={3} opacity={0.55} />
            </>
          )}
        </g>
      </motion.g>
    )
  }

  return (
    <svg viewBox="0 0 512 512" width={size} height={size} className={className} role="img" aria-label={title} style={{ overflow: 'visible' }}>
      <title>{title}</title>
      <defs>
        <linearGradient id={id('fill')} x1="0.15" y1="0.05" x2="0.75" y2="1">
          <stop offset="0" stopColor={COLORS.hi} />
          <stop offset="0.38" stopColor={COLORS.mid} />
          <stop offset="0.74" stopColor={COLORS.low} />
          <stop offset="1" stopColor={COLORS.deep} />
        </linearGradient>
        <radialGradient id={id('shade')} cx="0.5" cy="0.95" r="0.7">
          <stop offset="0" stopColor="#000" stopOpacity={0.35} />
          <stop offset="1" stopColor="#000" stopOpacity={0} />
        </radialGradient>
        <radialGradient id={id('spec')}>
          <stop offset="0" stopColor="#fff" stopOpacity={0.85} />
          <stop offset="1" stopColor="#fff" stopOpacity={0} />
        </radialGradient>
        <radialGradient id={id('glow')}>
          <stop offset="0" stopColor={COLORS.glow} stopOpacity={0.6} />
          <stop offset="1" stopColor={COLORS.glow} stopOpacity={0} />
        </radialGradient>
      </defs>

      {glow && <motion.circle cx="256" cy="282" r="270" fill={`url(#${id('glow')})`} initial={false} animate={glowAnim.animate} transition={glowAnim.transition} />}

      <motion.g
        initial={m === 'intro' ? { opacity: 0, scale: 0.82 } : false}
        animate={wordBeat ? controls : { ...pulse.animate, opacity: 1 }}
        transition={{ ...pulse.transition, opacity: { duration: m === 'intro' ? 0.6 : 0.2 } }}
        style={{ originX: 0.5, originY: 0.58 }}
      >
        {half(LEFT_HALF, 'l')}
        {half(RIGHT_HALF, 'r')}
      </motion.g>

      {m === 'intro' && (
        <>
          {SHARDS.map((d, i) => (
            <motion.path
              key={d}
              d={d}
              fill={`url(#${id('fill')})`}
              initial={{ opacity: 0, x: 0, y: 30, rotate: 0 }}
              animate={{ opacity: [0, 1, 1, 0], y: [30, -6, -26, -44], x: [0, i ? 10 : -8, i ? 16 : -14, i ? 20 : -18], rotate: [0, i ? 18 : -14, i ? 30 : -24, i ? 40 : -30] }}
              transition={{ duration: 1.4, delay: 0.95, times: [0, 0.25, 0.7, 1], ease: 'easeOut' }}
            />
          ))}
          {EMBERS.map((e, i) => (
            <motion.circle
              key={i}
              cx={e.x}
              cy={e.y}
              r={e.r}
              fill="#ff6a70"
              initial={{ opacity: 0, x: 0, y: 0 }}
              animate={{ opacity: [0, 0.9, 0], x: [0, e.dx], y: [0, e.dy] }}
              transition={{ duration: 1.5, delay: e.d, ease: 'easeOut', times: [0, 0.3, 1] }}
            />
          ))}
        </>
      )}
    </svg>
  )
}
