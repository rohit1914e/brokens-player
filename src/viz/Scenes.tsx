import { AnimatePresence, motion } from 'framer-motion'
import { useMemo } from 'react'
import { iconFor } from '../lib/icons'
import { hash, rng } from '../lib/tracks'
import { H, W, enterFrom, enterTo, useLook, wordState, type VizProps } from './common'

const MONO = '"JetBrains Mono Variable", Consolas, monospace'
const steps = (n: number) => (t: number) => Math.min(1, Math.ceil(t * n) / n)

/* -------------------------------------------------------------- Codestyle */

export function Codestyle({ track, cursor, s, icons = false }: VizProps & { icons?: boolean }) {
  const { colors, scale, dur } = useLook(track, s)
  const first = Math.max(0, cursor.line - 3)
  const lines = track.lines.slice(first, cursor.line + 1)
  const fs = 30 * scale
  const punct = { color: colors.secondary, opacity: 0.42 }
  const kw = { color: colors.secondary, opacity: 0.6 }
  const fn = { color: colors.secondary, opacity: 0.92 }
  const rowBase = { minHeight: fs * 1.7 }
  return (
    <div className="absolute inset-0 flex flex-col justify-center" style={{ fontFamily: MONO, fontSize: fs, padding: '0 40px', lineHeight: 1.5 }}>
      <div className="flex" style={{ ...rowBase, opacity: 0.38, color: colors.secondary }}>
        <span className="w-[2.6em] shrink-0 text-right pr-[1.1em] opacity-50">1</span>
        <span>// {track.title} — {track.artist}</span>
      </div>
      <AnimatePresence initial={false}>
        {lines.map((line) => {
          const isCur = line.index === cursor.line
          const age = cursor.line - line.index
          const typed = isCur ? cursor.word : line.words.length - 1
          return (
            <motion.div
              key={`${track.id}-${line.index}`}
              layout={!s.reduceMotion}
              initial={{ opacity: 0 }}
              animate={{ opacity: isCur ? 1 : Math.max(0.16, 0.6 - age * 0.12) }}
              exit={{ opacity: 0 }}
              transition={{ duration: dur }}
              className="flex"
              style={rowBase}
            >
              <span className="w-[2.6em] shrink-0 text-right pr-[1.1em]" style={{ color: colors.secondary, opacity: isCur ? 0.7 : 0.3 }}>
                {line.index + 2}
              </span>
              <span className="flex flex-wrap items-baseline">
                <span style={kw}>await&nbsp;</span>
                <span style={fn}>sing</span>
                <span style={punct}>("</span>
                {line.words.map((w, i) => {
                  if (i > typed) return null
                  const st = isCur ? wordState(i, cursor.word) : 'past'
                  const Icon = icons ? iconFor(w.key) : undefined
                  const typing = isCur && i === cursor.word && !s.reduceMotion
                  const text = (i > 0 ? ' ' : '') + w.text
                  return (
                    <span key={i} className="inline-flex items-baseline whitespace-pre">
                      <motion.span
                        className="inline-block overflow-hidden whitespace-pre align-bottom"
                        initial={typing ? { width: 0 } : false}
                        animate={{ width: `${text.length}ch` }}
                        transition={{ duration: Math.max(0.12, w.end - w.start), ease: steps(text.length) }}
                        style={{ color: st === 'current' ? colors.highlight : colors.text }}
                      >
                        {text}
                      </motion.span>
                      {Icon && (
                        <motion.span
                          initial={typing ? { opacity: 0, scale: 0.4 } : false}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={{ delay: typing ? w.end - w.start : 0, duration: 0.2 }}
                          className="inline-flex self-center"
                          style={{ marginLeft: '0.35ch', color: st === 'current' ? colors.highlight : colors.text }}
                        >
                          <Icon strokeWidth={2.2} style={{ width: '0.95em', height: '0.95em' }} />
                        </motion.span>
                      )}
                    </span>
                  )
                })}
                {isCur && <Caret />}
                {!isCur && <span style={punct}>")</span>}
              </span>
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}

function Caret() {
  return <span className="caret-blink ml-[1px] inline-block self-center" style={{ width: '0.6em', height: '1.15em', background: '#ff3b47' }} />
}

/* --------------------------------------------------------------- Branches */

function linePoints(n: number, seed: number) {
  const r = rng(seed)
  const pad = 120
  return Array.from({ length: n }, (_, i) => ({
    x: n === 1 ? W / 2 : pad + (i * (W - pad * 2)) / (n - 1),
    y: H / 2 + Math.sin(i * 1.15 + seed * 0.7) * 92 + (r() - 0.5) * 30,
    up: i % 2 === 0,
  }))
}

function seg(a: { x: number; y: number }, b: { x: number; y: number }) {
  const mx = (a.x + b.x) / 2
  return `M${a.x},${a.y} C${mx},${a.y} ${mx},${b.y} ${b.x},${b.y}`
}

export function Branches({ track, cursor, s }: VizProps) {
  const { font, colors, dur, scale } = useLook(track, s)
  const line = track.lines[cursor.line]
  const pts = useMemo(() => linePoints(line.words.length, hash(track.id) % 97 + line.index), [track.id, line])
  const fs = 30 * scale
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.svg
        key={`${track.id}-${line.index}`}
        viewBox={`0 0 ${W} ${H}`}
        className="absolute inset-0 h-full w-full"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0, x: -80 }}
        transition={{ duration: dur * 1.3 }}
        style={{ fontFamily: font.stack, overflow: 'visible' }}
      >
        {/* trunk coming in from the previous line */}
        <motion.path
          d={seg({ x: -20, y: H / 2 }, pts[0])}
          fill="none"
          stroke={colors.text}
          strokeOpacity={0.5}
          strokeWidth={3}
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: dur * 2 }}
        />
        {/* the unlit route, faint */}
        {pts.slice(1).map((p, i) => (
          <path key={`g${i}`} d={seg(pts[i], p)} fill="none" stroke={colors.text} strokeOpacity={0.08} strokeWidth={3} />
        ))}
        {pts.slice(1).map((p, i) => (
          <motion.path
            key={`s${i}`}
            d={seg(pts[i], p)}
            fill="none"
            stroke={colors.text}
            strokeWidth={3}
            strokeLinecap="round"
            initial={false}
            animate={{ pathLength: cursor.word >= i + 1 ? 1 : 0, opacity: cursor.word >= i + 1 ? 0.85 : 0 }}
            transition={{ duration: dur }}
          />
        ))}
        {pts.map((p, i) => {
          const st = wordState(i, cursor.word)
          const on = st !== 'future'
          const twigY = p.y + (p.up ? -70 : 70)
          return (
            <g key={i}>
              <motion.path
                d={`M${p.x},${p.y} Q${p.x + 18},${(p.y + twigY) / 2} ${p.x + 8},${twigY + (p.up ? 14 : -14)}`}
                fill="none"
                stroke={st === 'current' ? colors.highlight : colors.text}
                strokeWidth={2}
                strokeLinecap="round"
                initial={false}
                animate={{ pathLength: on ? 1 : 0, opacity: on ? 0.6 : 0 }}
                transition={{ duration: dur }}
              />
              {st === 'current' && s.glow && (
                <motion.circle cx={p.x} cy={p.y} r={22} fill={colors.highlight} initial={{ opacity: 0.5, scale: 0.4 }} animate={{ opacity: 0, scale: 1.6 }} transition={{ duration: 0.9 }} />
              )}
              <circle cx={p.x} cy={p.y} r={on ? 9 : 6} fill={on ? (st === 'current' ? colors.highlight : colors.text) : 'transparent'} stroke={colors.text} strokeOpacity={on ? 0 : 0.35} strokeWidth={2} />
              <motion.text
                x={p.x + 8}
                y={p.up ? twigY - 4 : twigY + fs * 0.62}
                textAnchor="middle"
                fontSize={fs}
                fontWeight={font.weight}
                fill={st === 'current' ? colors.highlight : colors.text}
                initial={false}
                animate={on ? { opacity: 1, y: 0 } : { opacity: 0.18, y: p.up ? 8 : -8 }}
                transition={{ duration: dur }}
              >
                {w(line.words[i].text)}
              </motion.text>
            </g>
          )
        })}
      </motion.svg>
    </AnimatePresence>
  )
}

const w = (t: string) => t.replace(/[,.]$/, '')

/* -------------------------------------------------------------------- Web */

export function Web({ track, cursor, s }: VizProps) {
  const { font, colors, dur, scale } = useLook(track, s)
  const line = track.lines[cursor.line]
  const n = line.words.length
  const cx = W / 2
  const cy = H / 2 + 6
  const R = 196
  const geo = useMemo(() => {
    const r = rng(hash(track.id + line.index))
    const angles = Array.from({ length: n }, (_, i) => -Math.PI / 2 + (i * Math.PI * 2) / n + (r() - 0.5) * 0.25)
    const lens = angles.map(() => R * (0.86 + r() * 0.2))
    // spiral capture thread
    const pts: string[] = []
    const turns = 6
    for (let k = 0; k < turns; k++) {
      for (let j = 0; j < n; j++) {
        const rad = 34 + (k + j / n) * ((R - 44) / turns)
        pts.push(`${cx + Math.cos(angles[j]) * rad},${cy + Math.sin(angles[j]) * rad}`)
      }
    }
    return { angles, lens, spiral: `M${pts.join(' L')}` }
  }, [track.id, line.index, n, cx, cy])
  const progress = cursor.word < 0 ? 0 : (cursor.word + 1) / n
  const fs = 28 * scale

  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.svg
        key={`${track.id}-${line.index}`}
        viewBox={`0 0 ${W} ${H}`}
        className="absolute inset-0 h-full w-full"
        style={{ fontFamily: font.stack, overflow: 'visible' }}
        initial={{ opacity: 0, scale: 0.92, rotate: -6 }}
        animate={{ opacity: 1, scale: 1, rotate: 0 }}
        exit={{ opacity: 0, scale: 1.1 }}
        transition={{ duration: dur * 1.4 }}
      >
        {geo.angles.map((a, i) => {
          const on = i <= cursor.word
          return (
            <g key={i}>
              <line x1={cx} y1={cy} x2={cx + Math.cos(a) * geo.lens[i]} y2={cy + Math.sin(a) * geo.lens[i]} stroke={colors.text} strokeOpacity={0.07} strokeWidth={1.4} />
              <motion.line
                x1={cx}
                y1={cy}
                x2={cx + Math.cos(a) * geo.lens[i]}
                y2={cy + Math.sin(a) * geo.lens[i]}
                stroke={i === cursor.word ? colors.highlight : colors.text}
                strokeWidth={1.6}
                initial={false}
                animate={{ pathLength: on ? 1 : 0, opacity: on ? 0.75 : 0 }}
                transition={{ duration: dur }}
              />
            </g>
          )
        })}
        <motion.path
          d={geo.spiral}
          fill="none"
          stroke={colors.text}
          strokeWidth={1.1}
          strokeLinejoin="round"
          initial={false}
          animate={{ pathLength: progress, opacity: progress ? 0.55 : 0 }}
          transition={{ duration: dur * 1.2, ease: 'easeOut' }}
        />
        <circle cx={cx} cy={cy} r={4} fill={colors.text} opacity={0.7} />
        {line.words.map((wd, i) => {
          const st = wordState(i, cursor.word)
          const a = geo.angles[i]
          const L = geo.lens[i] + 26
          const x = cx + Math.cos(a) * L
          const y = cy + Math.sin(a) * L
          const anchor = Math.abs(Math.cos(a)) < 0.3 ? 'middle' : Math.cos(a) > 0 ? 'start' : 'end'
          return (
            <motion.text
              key={i}
              x={x}
              y={y + fs * 0.35}
              textAnchor={anchor}
              fontSize={fs}
              fontWeight={font.weight}
              fill={st === 'current' ? colors.highlight : colors.text}
              initial={false}
              animate={{ opacity: st === 'future' ? 0.16 : 1 }}
              transition={{ duration: dur }}
            >
              {w(wd.text)}
            </motion.text>
          )
        })}
      </motion.svg>
    </AnimatePresence>
  )
}

/* ---------------------------------------------------------- Constellation */

export function Constellation({ track, cursor, s, mini }: VizProps) {
  const { font, colors, dur, scale } = useLook(track, s)
  const line = track.lines[cursor.line]
  const field = useMemo(() => {
    const r = rng(hash(track.id))
    return Array.from({ length: 110 }, () => ({ x: r() * W, y: r() * H, r: r() * 1.3 + 0.3, o: r() * 0.5 + 0.1, d: r() * 4 }))
  }, [track.id])
  const stars = useMemo(() => {
    const r = rng(hash(track.id) + line.index * 131)
    const n = line.words.length
    return line.words.map((_, i) => ({
      x: 130 + (i * (W - 260)) / Math.max(1, n - 1) + (r() - 0.5) * 50,
      y: 120 + r() * (H - 250),
    }))
  }, [track.id, line])
  const fs = 26 * scale
  // SVG ids must be plain; live track ids contain spaces and quotes.
  const haloId = `halo-${hash(track.id).toString(36)}`

  return (
    <div className="absolute inset-0" style={{ fontFamily: font.stack }}>
      <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full">
        {field.map((p, i) => (
          <circle
            key={i}
            cx={p.x}
            cy={p.y}
            r={p.r}
            fill="#fff"
            opacity={p.o}
            className={mini || s.reduceMotion ? undefined : 'twinkle'}
            style={{ animationDelay: `${p.d}s` }}
          />
        ))}
      </svg>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.svg
          key={`${track.id}-${line.index}`}
          viewBox={`0 0 ${W} ${H}`}
          className="absolute inset-0 h-full w-full"
          style={{ overflow: 'visible' }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, filter: 'blur(6px)' }}
          transition={{ duration: dur * 1.3 }}
        >
          <defs>
            <radialGradient id={haloId}>
              <stop offset="0%" stopColor={colors.highlight} stopOpacity={0.9} />
              <stop offset="100%" stopColor={colors.highlight} stopOpacity={0} />
            </radialGradient>
          </defs>
          {stars.slice(1).map((p, i) => (
            <motion.line
              key={`l${i}`}
              x1={stars[i].x}
              y1={stars[i].y}
              x2={p.x}
              y2={p.y}
              stroke={colors.text}
              strokeWidth={1.4}
              strokeDasharray="1 0"
              initial={false}
              animate={{ pathLength: cursor.word >= i + 1 ? 1 : 0, opacity: cursor.word >= i + 1 ? 0.5 : 0 }}
              transition={{ duration: dur }}
            />
          ))}
          {stars.map((p, i) => {
            const st = wordState(i, cursor.word)
            const on = st !== 'future'
            const below = i % 2 === 1
            return (
              <g key={i}>
                {st === 'current' && s.glow && <circle cx={p.x} cy={p.y} r={34} fill={`url(#${haloId})`} opacity={0.55} />}
                <motion.circle
                  cx={p.x}
                  cy={p.y}
                  initial={false}
                  animate={{ r: on ? (st === 'current' ? 7 : 5) : 2.5, opacity: on ? 1 : 0.4 }}
                  transition={{ duration: dur }}
                  fill={st === 'current' ? colors.highlight : colors.text}
                />
                <motion.text
                  x={p.x}
                  y={below ? p.y + 40 : p.y - 22}
                  textAnchor="middle"
                  fontSize={fs}
                  fontWeight={font.weight}
                  fill={st === 'current' ? colors.highlight : colors.text}
                  initial={false}
                  animate={on ? { ...enterTo, opacity: 1 } : { ...enterFrom(s.entrance), opacity: 0.12 }}
                  transition={{ duration: dur }}
                >
                  {w(line.words[i].text)}
                </motion.text>
              </g>
            )
          })}
        </motion.svg>
      </AnimatePresence>
    </div>
  )
}
