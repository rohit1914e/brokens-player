import { AnimatePresence, motion } from 'framer-motion'
import { useMemo } from 'react'
import { iconFor } from '../lib/icons'
import { H, W, enterFrom, enterTo, useLook, wordState, wordStyle, type VizProps } from './common'

/* ------------------------------------------------------------------ Ship */

/** Words land one by one on a wall that drifts in 3D. */
export function Ship({ track, cursor, s }: VizProps) {
  const { font, colors, dur, scale } = useLook(track, s)
  const first = Math.max(0, cursor.line - 2)
  const rows = track.lines.slice(first, cursor.line + 1)
  const fs = 80 * scale
  return (
    <div className="absolute inset-0" style={{ perspective: 1100 }}>
      <motion.div
        className="absolute inset-0 flex flex-col justify-center"
        style={{ paddingLeft: 40, paddingRight: 40, transformStyle: 'preserve-3d', fontFamily: font.stack }}
        animate={
          s.reduceMotion ? { rotateY: -10, rotateX: 6 } : { rotateY: [-16, 8, -16], rotateX: [9, -3, 9], z: [0, 40, 0] }
        }
        transition={{ duration: 16, repeat: Infinity, ease: 'easeInOut' }}
      >
        <AnimatePresence initial={false}>
          {rows.map((line) => {
            const isCur = line.index === cursor.line
            const age = cursor.line - line.index
            return (
              <motion.div
                key={`${track.id}-${line.index}`}
                layout={!s.reduceMotion}
                initial={{ opacity: 0 }}
                animate={{ opacity: isCur ? 1 : 0.5 - age * 0.14, z: -age * 70 }}
                exit={{ opacity: 0, y: -40 }}
                transition={{ duration: dur * 1.4 }}
                className="flex flex-wrap"
                style={{
                  fontSize: isCur ? fs : fs * 0.58,
                  fontWeight: font.weight,
                  lineHeight: 1.04,
                  letterSpacing: '-0.02em',
                  columnGap: '0.24em',
                  marginBottom: 14,
                }}
              >
                {line.words.map((w, i) => {
                  const st = isCur ? wordState(i, cursor.word) : 'past'
                  const shown = st !== 'future'
                  return (
                    <motion.span
                      key={i}
                      initial={false}
                      animate={
                        shown
                          ? { opacity: 1, z: 0, rotateX: 0, y: 0 }
                          : { opacity: 0, z: 260, rotateX: -50, y: -30 }
                      }
                      transition={{ type: 'spring', stiffness: 260, damping: 22, duration: dur }}
                      style={{ display: 'inline-block', ...wordStyle(st, colors, s.glow && isCur) }}
                    >
                      {w.text}
                    </motion.span>
                  )
                })}
              </motion.div>
            )
          })}
        </AnimatePresence>
      </motion.div>
    </div>
  )
}

/* --------------------------------------------------------------- Fisheye */

const SLOTS: Record<number, { y: number; scale: number; opacity: number; scaleX: number; blur: number }> = {
  [-2]: { y: -190, scale: 0.34, opacity: 0, scaleX: 1, blur: 6 },
  [-1]: { y: -118, scale: 0.52, opacity: 0.5, scaleX: 0.9, blur: 1.2 },
  [0]: { y: 0, scale: 1, opacity: 1, scaleX: 1.12, blur: 0 },
  [1]: { y: 118, scale: 0.52, opacity: 0.32, scaleX: 0.9, blur: 1.2 },
  [2]: { y: 190, scale: 0.34, opacity: 0, scaleX: 1, blur: 6 },
}

/** A tight stack of three words bulging through a lens; `icons` adds symbols. */
export function Fisheye({ track, cursor, s, mini, icons = false }: VizProps & { icons?: boolean }) {
  const { font, colors, dur, scale } = useLook(track, s)
  const flat = useMemo(() => track.lines.flatMap((l) => l.words.map((w, i) => ({ ...w, line: l.index, i }))), [track])
  const lineStart = track.lines.slice(0, cursor.line).reduce((n, l) => n + l.words.length, 0)
  const lit = cursor.word >= 0
  const center = lineStart + Math.max(0, cursor.word)
  const fs = 104 * scale

  const items = []
  for (let off = -2; off <= 2; off++) {
    const idx = center + off
    if (idx < 0 || idx >= flat.length) continue
    items.push({ off, w: flat[idx], idx })
  }

  return (
    <div className="absolute inset-0" style={{ fontFamily: font.stack }}>
      {/* the lens */}
      <div
        className="absolute rounded-full"
        style={{
          left: W / 2 - 300,
          top: H / 2 - 170,
          width: 600,
          height: 340,
          background: 'radial-gradient(closest-side, rgba(255,255,255,0.10), rgba(255,255,255,0.03) 70%, transparent)',
          filter: mini ? undefined : 'blur(2px)',
        }}
      />
      {items.map(({ off, w, idx }) => {
        const slot = SLOTS[off]
        const Icon = icons ? iconFor(w.key) : undefined
        const st = off < 0 ? 'past' : off === 0 ? (lit ? 'current' : 'future') : 'future'
        return (
          <motion.div
            key={`${track.id}-${idx}`}
            className="absolute left-0 right-0 flex items-center justify-center whitespace-nowrap"
            style={{ top: H / 2 - fs * 0.62, height: fs * 1.24, fontSize: fs, fontWeight: font.weight, letterSpacing: '-0.03em' }}
            initial={{ ...SLOTS[2], filter: 'blur(6px)' }}
            animate={{
              y: slot.y,
              scale: slot.scale,
              scaleX: slot.scaleX * slot.scale,
              opacity: slot.opacity,
              filter: mini ? 'none' : `blur(${slot.blur}px)`,
            }}
            transition={{ type: 'spring', stiffness: s.reduceMotion ? 1000 : 210, damping: 26, duration: dur }}
          >
            {Icon && (
              <Icon
                strokeWidth={2.2}
                style={{ width: fs * 0.62, height: fs * 0.62, marginRight: fs * 0.22, color: st === 'current' ? colors.highlight : colors.text }}
              />
            )}
            <span style={wordStyle(st === 'future' ? 'past' : st, colors, s.glow)}>{w.text}</span>
          </motion.div>
        )
      })}
    </div>
  )
}

/* ---------------------------------------------------------------- Visual */

/** A centred stack, one word per row, with a symbol for words that have one. */
export function Visual({ track, cursor, s }: VizProps) {
  const { font, colors, dur, scale } = useLook(track, s)
  const line = track.lines[cursor.line]
  const n = line.words.length
  const fs = Math.min(64, 430 / n) * scale * 1.05
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.div
        key={`${track.id}-${line.index}`}
        className="absolute inset-0 flex flex-col items-center justify-center"
        style={{ fontFamily: font.stack, fontSize: fs, fontWeight: font.weight, lineHeight: 1.02, letterSpacing: '-0.025em' }}
        initial={enterFrom(s.entrance)}
        animate={enterTo}
        exit={{ opacity: 0, y: -30, filter: 'blur(8px)' }}
        transition={{ duration: dur * 1.2 }}
      >
        {line.words.map((w, i) => {
          const st = wordState(i, cursor.word)
          const Icon = iconFor(w.key)
          return (
            <motion.div
              key={i}
              className="flex items-center gap-[0.28em]"
              initial={false}
              animate={st === 'future' ? { opacity: 0.22, scale: 0.94 } : { opacity: 1, scale: st === 'current' ? 1.06 : 1 }}
              transition={{ duration: dur }}
            >
              {Icon && (
                <motion.span
                  initial={false}
                  animate={st === 'future' ? { opacity: 0, x: 10 } : { opacity: 1, x: 0 }}
                  transition={{ duration: dur }}
                  style={{ display: 'inline-flex', color: st === 'current' ? colors.highlight : colors.text }}
                >
                  <Icon strokeWidth={2.4} style={{ width: '0.78em', height: '0.78em' }} />
                </motion.span>
              )}
              <span style={wordStyle(st === 'future' ? 'past' : st, colors, s.glow)}>{w.text}</span>
            </motion.div>
          )
        })}
      </motion.div>
    </AnimatePresence>
  )
}

/** Shared by stylised entrance demos (e.g. the font preview). */
export function EntranceWord({ text, s }: { text: string; s: VizProps['s'] }) {
  return (
    <motion.span initial={enterFrom(s.entrance)} animate={enterTo} transition={{ duration: 0.4 }} style={{ display: 'inline-block' }}>
      {text}
    </motion.span>
  )
}
