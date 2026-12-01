import { AnimatePresence, animate, motion, useMotionValue, useTransform } from 'framer-motion'
import { useEffect, useMemo, type ReactNode } from "react"
import {
  Battery,
  Calendar,
  CloudSun,
  Image,
  ListChecks,
  Mail,
  MapPin,
  MessageCircle,
  Music,
  Navigation,
  type LucideIcon,
} from 'lucide-react'
import type { AppKind, Line } from '../lib/tracks'
import { hash, rng } from '../lib/tracks'
import { H, W, LookContext, useLook, type VizProps } from './common'
import { useContext } from 'react'
import { withAlpha } from '../theme/color'

// Phone-screen styles keep their own system colours and type.
const SYS = '"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif'
const BLUE = '#0a84ff'
const GREY = '#2c2c2e'
const CARD = 'rgba(28,28,30,0.92)'

/** Phone-screen colours: their own iOS-like palette unless overridden for this style. */
function useNative() {
  const look = useContext(LookContext)
  return {
    blue: look?.colors.accent ?? BLUE,
    grey: look?.colors.object ?? GREY,
    card: look ? withAlpha(look.colors.object, 0.92) : CARD,
  }
}

/** Phone screens are designed at phone scale, then enlarged to fill the canvas. */
function Zoom({ z, children }: { z: number; children: ReactNode }) {
  return (
    <div className="absolute left-0 top-0" style={{ width: W / z, height: H / z, transform: `scale(${z})`, transformOrigin: '0 0' }}>
      {children}
    </div>
  )
}

/** A line whose words light up as they are sung. */
function LitLine({ line, word, active, dim = 0.42 }: { line: Line; word: number; active: boolean; dim?: number }) {
  return (
    <>
      {line.words.map((w, i) => (
        <span key={i} style={{ opacity: !active || i <= word ? 1 : dim, transition: 'opacity 160ms ease' }}>
          {w.text}
          {i < line.words.length - 1 ? ' ' : ''}
        </span>
      ))}
    </>
  )
}

/* -------------------------------------------------------------- Messages */

export function NativeMessages({ track, cursor, s }: VizProps) {
  const nc = useNative()
  const { dur } = useLook(track, s)
  const first = Math.max(0, cursor.line - 3)
  const rows = track.lines.slice(first, cursor.line + 1)
  const scale = s.size / 100
  return (
    <Zoom z={1.5}>
    <div className="absolute inset-0 flex flex-col items-center justify-end pb-6" style={{ fontFamily: SYS }}>
      <div className="mb-3 text-[12px] font-medium" style={{ color: 'rgba(235,235,245,0.5)' }}>
        {track.artist} · Today 21:41
      </div>
      <div className="flex w-[520px] flex-col gap-[8px]">
        <AnimatePresence initial={false}>
          {rows.map((line) => {
            const mine = line.index % 2 === 0
            const isCur = line.index === cursor.line
            const waiting = isCur && cursor.word < 0
            return (
              <motion.div
                key={`${track.id}-${line.index}`}
                layout={!s.reduceMotion}
                initial={{ opacity: 0, y: 30, scale: 0.9 }}
                animate={{ opacity: isCur ? 1 : 0.85, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -20 }}
                transition={{ type: 'spring', stiffness: 380, damping: 32, duration: dur }}
                className={`flex ${mine ? 'justify-end' : 'justify-start'}`}
                style={{ transformOrigin: mine ? 'right bottom' : 'left bottom' }}
              >
                <div
                  className="relative max-w-[380px] rounded-[20px] px-[14px] py-[8px] leading-[1.28]"
                  style={{
                    fontSize: 19 * scale,
                    background: mine ? nc.blue : nc.grey,
                    color: '#fff',
                    borderBottomRightRadius: mine ? 6 : 22,
                    borderBottomLeftRadius: mine ? 22 : 6,
                  }}
                >
                  {waiting ? <Typing /> : <LitLine line={line} word={cursor.word} active={isCur} />}
                </div>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>
    </div>
    </Zoom>
  )
}

function Typing() {
  return (
    <span className="flex h-[1.28em] items-center gap-[5px] px-1">
      {[0, 1, 2].map((i) => (
        <span key={i} className="typing-dot h-[8px] w-[8px] rounded-full bg-white/60" style={{ animationDelay: `${i * 0.15}s` }} />
      ))}
    </span>
  )
}

/* ----------------------------------------------------------------- Money */

function Amount({ value }: { value: number }) {
  const mv = useMotionValue(value)
  const text = useTransform(mv, (v) => v.toLocaleString('en-US', { style: 'currency', currency: 'USD' }))
  useEffect(() => {
    const c = animate(mv, value, { duration: 0.8, ease: 'easeOut' })
    return () => c.stop()
  }, [mv, value])
  return <motion.span>{text}</motion.span>
}

export function NativeMoney({ track, cursor, s }: VizProps) {
  const nc = useNative()
  const { dur } = useLook(track, s)
  const scale = s.size / 100
  const spent = track.lines.slice(0, cursor.line + (cursor.word >= 0 ? 1 : 0)).reduce((n, l) => n + (l.index % 3 === 2 ? -l.meta.amount : l.meta.amount), 0)
  const rows = track.lines.slice(Math.max(0, cursor.line - 2), cursor.line + 1).reverse()
  return (
    <Zoom z={1.3}>
    <div className="absolute inset-0 flex justify-center pt-[26px]" style={{ fontFamily: SYS, color: '#fff' }}>
      <div className="w-[560px]">
        <div className="text-[15px] font-medium text-white/50">Balance</div>
        <div className="mb-4 text-[46px] font-semibold tracking-[-0.02em] tabular-nums">
          <Amount value={2481.07 - spent} />
        </div>
        <div className="mb-3 text-[15px] font-semibold text-white/80">Activity</div>
        <div className="flex flex-col gap-[10px]">
          <AnimatePresence initial={false}>
            {rows.map((line) => {
              const isCur = line.index === cursor.line
              const received = line.index % 3 === 2
              const initials = line.meta.payee.split(' ').map((p) => p[0]).join('')
              const hue = hash(line.meta.payee) % 360
              return (
                <motion.div
                  key={`${track.id}-${line.index}`}
                  layout={!s.reduceMotion}
                  initial={{ opacity: 0, y: -24, scale: 0.97 }}
                  animate={{ opacity: isCur ? 1 : 0.6, y: 0, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: dur }}
                  className="flex items-center gap-4 rounded-[18px] px-4 py-[13px]"
                  style={{ background: nc.card }}
                >
                  <div
                    className="grid h-[44px] w-[44px] shrink-0 place-items-center rounded-full text-[16px] font-semibold"
                    style={{ background: `hsl(${hue} 45% 32%)`, color: `hsl(${hue} 80% 86%)` }}
                  >
                    {initials}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-[16px] font-semibold">{received ? `${line.meta.payee} paid you` : `You paid ${line.meta.payee}`}</span>
                      <span className="text-[13px] text-white/40">{isCur ? 'Now' : `${cursor.line - line.index}m ago`}</span>
                    </div>
                    <div className="truncate leading-[1.3]" style={{ fontSize: 17 * scale }}>
                      <LitLine line={line} word={cursor.word} active={isCur} dim={0.3} />
                    </div>
                  </div>
                  <div className="shrink-0 text-[18px] font-semibold tabular-nums" style={{ color: received ? '#30d158' : '#fff' }}>
                    {received ? '+' : '−'}${line.meta.amount.toFixed(2)}
                  </div>
                </motion.div>
              )
            })}
          </AnimatePresence>
        </div>
      </div>
    </div>
    </Zoom>
  )
}

/* ------------------------------------------------------------------- Map */

const WORLD_W = 2600
const WORLD_H = 1800

function useCity(seed: number, count: number) {
  return useMemo(() => {
    const r = rng(seed)
    const streets: string[] = []
    for (let x = -200; x < WORLD_W + 200; x += 90 + r() * 70) streets.push(`M${x},-100 L${x + 260},${WORLD_H + 100}`)
    for (let y = -100; y < WORLD_H + 100; y += 80 + r() * 60) streets.push(`M-100,${y} L${WORLD_W + 100},${y - 180}`)
    const parks = Array.from({ length: 9 }, () => ({ x: r() * WORLD_W, y: r() * WORLD_H, w: 120 + r() * 220, h: 90 + r() * 160 }))
    const coast = `M0,${WORLD_H * 0.72} C${WORLD_W * 0.25},${WORLD_H * 0.62} ${WORLD_W * 0.35},${WORLD_H * 0.95} ${WORLD_W * 0.6},${WORLD_H * 0.84} S${WORLD_W * 0.9},${WORLD_H * 0.7} ${WORLD_W},${WORLD_H * 0.78} L${WORLD_W},${WORLD_H} L0,${WORLD_H} Z`
    // Walk east, then wrap back west, so long songs stay on the map.
    const pins = Array.from({ length: Math.max(14, count) }, (_, i) => ({ x: 700 + (i % 14) * 120 + (r() - 0.5) * 120, y: 360 + Math.sin(i * 0.9) * 260 + (r() - 0.5) * 120 + Math.floor(i / 14) * 90 }))
    return { streets, parks, coast, pins }
  }, [seed, count])
}

export function NativeMap({ track, cursor, s }: VizProps) {
  const nc = useNative()
  const { dur } = useLook(track, s)
  const city = useCity(hash(track.id), track.lines.length)
  const line = track.lines[cursor.line]
  const pins = city.pins.slice(0, track.lines.length)
  const cur = pins[cursor.line]
  const prev = pins[Math.max(0, cursor.line - 1)]
  // The map window inside the card, in card units.
  const MW = 560
  const MH = 250
  const camX = MW / 2 - cur.x
  const camY = MH / 2 + 30 - cur.y
  const frac = cursor.word < 0 ? 0 : (cursor.word + 1) / line.words.length
  const scale = s.size / 100
  const routeDone = pins.slice(0, cursor.line).map((p) => `${p.x},${p.y}`)

  return (
    <Zoom z={1.25}>
      <div className="absolute inset-0 flex items-center justify-center" style={{ fontFamily: SYS, color: '#fff' }}>
        <div className="w-[560px] overflow-hidden rounded-[26px] shadow-[0_24px_70px_rgba(0,0,0,0.55)]" style={{ background: nc.card }}>
          <div className="relative overflow-hidden" style={{ height: MH }}>
            <motion.svg
              width={WORLD_W}
              height={WORLD_H}
              className="absolute left-0 top-0"
              initial={false}
              animate={{ x: camX, y: camY }}
              transition={{ duration: s.reduceMotion ? 0 : 1.6, ease: [0.4, 0, 0.2, 1] }}
            >
              <rect width={WORLD_W} height={WORLD_H} fill="#2a3036" />
              {city.parks.map((p, i) => (
                <rect key={i} x={p.x} y={p.y} width={p.w} height={p.h} rx={30} fill="#24452f" />
              ))}
              {city.streets.map((d, i) => (
                <path key={i} d={d} stroke="#3c444e" strokeWidth={i % 5 === 0 ? 9 : 4} fill="none" />
              ))}
              <path d={city.coast} fill="#173a5a" />
              {routeDone.length > 1 && (
                <polyline points={routeDone.join(' ')} fill="none" stroke={nc.blue} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" opacity={0.9} />
              )}
              {cursor.line > 0 && (
                <motion.line
                  key={`seg-${track.id}-${cursor.line}`}
                  x1={prev.x}
                  y1={prev.y}
                  x2={cur.x}
                  y2={cur.y}
                  stroke={nc.blue}
                  strokeWidth={8}
                  strokeLinecap="round"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: Math.max(0.05, frac) }}
                  transition={{ duration: dur }}
                />
              )}
              {pins.slice(0, cursor.line).map((p, i) => (
                <circle key={i} cx={p.x} cy={p.y} r={8} fill="#fff" stroke={nc.blue} strokeWidth={4} />
              ))}
            </motion.svg>
            <motion.div
              key={`pin-${track.id}-${cursor.line}`}
              className="absolute"
              style={{ left: MW / 2, top: MH / 2 + 30 }}
              initial={{ y: -36, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 300, damping: 18, delay: s.reduceMotion ? 0 : 1 }}
            >
              <div className="-translate-x-1/2 -translate-y-full">
                <div className="grid h-[40px] w-[40px] place-items-center rounded-full border-[3px] border-white shadow-[0_6px_18px_rgba(0,0,0,0.5)]" style={{ background: '#5e5ce6' }}>
                  <Navigation className="h-[18px] w-[18px] text-white" fill="white" />
                </div>
                <div className="mx-auto h-[8px] w-[3px] bg-white" />
              </div>
            </motion.div>
            <div className="absolute bottom-3 left-3 flex items-center gap-[5px] rounded-full bg-black/50 px-[10px] py-[4px] text-[12px] font-semibold text-white/85 backdrop-blur-md">
              <MapPin className="h-[12px] w-[12px]" /> Maps
            </div>
          </div>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`card-${track.id}-${cursor.line}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: dur }}
              className="px-5 pb-[18px] pt-[14px]"
            >
              <div className="font-semibold leading-[1.22]" style={{ fontSize: 24 * scale }}>
                <LitLine line={line} word={cursor.word} active dim={0.35} />
              </div>
              <div className="mt-[6px] flex items-center gap-[6px] text-[15px] text-white/55">
                <MapPin className="h-[15px] w-[15px]" />
                {line.meta.place}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </Zoom>
  )
}

/* --------------------------------------------------------- Notifications */

const APP: Record<AppKind, { name: string; icon: LucideIcon; bg: string }> = {
  messages: { name: 'Messages', icon: MessageCircle, bg: '#30d158' },
  calendar: { name: 'Calendar', icon: Calendar, bg: '#ff453a' },
  weather: { name: 'Weather', icon: CloudSun, bg: '#0a84ff' },
  mail: { name: 'Mail', icon: Mail, bg: '#409cff' },
  music: { name: 'Music', icon: Music, bg: '#ff375f' },
  photos: { name: 'Photos', icon: Image, bg: '#ff9f0a' },
  reminders: { name: 'Reminders', icon: ListChecks, bg: '#5e5ce6' },
}

export function NativeNotifications({ track, cursor, s }: VizProps) {
  const { dur } = useLook(track, s)
  const scale = s.size / 100
  const recent = track.lines.slice(Math.max(0, cursor.line - 1), cursor.line + 1).reverse()
  const older = Math.max(0, cursor.line - 1)
  const r = rng(hash(track.id))
  const temp = 12 + Math.floor(r() * 14)
  const titleFor = (l: Line) =>
    ({ messages: track.artist, calendar: 'Up next', weather: l.meta.place.split(',')[1]?.trim() ?? 'Now', mail: track.album, music: track.title, photos: 'On this day', reminders: 'Today' })[l.meta.app]

  return (
    <Zoom z={1.3}>
    <div className="absolute inset-0 flex flex-col items-center pt-[10px]" style={{ fontFamily: SYS, color: '#fff' }}>
      <div className="text-[19px] font-semibold text-white/80">Monday 16 November</div>
      <div className="-mt-1 text-[88px] font-semibold leading-none tracking-[-0.03em] text-white/95">21:41</div>
      <div className="mt-3 flex gap-3">
        <Widget>
          <CloudSun className="h-5 w-5" />
          <span>{temp}°</span>
        </Widget>
        <Widget>
          <Battery className="h-5 w-5" />
          <span>82%</span>
        </Widget>
        <Widget>
          <Music className="h-5 w-5" />
          <span className="max-w-[180px] truncate">{track.title}</span>
        </Widget>
      </div>
      <div className="relative mt-4 w-[560px]">
        <AnimatePresence initial={false}>
          {recent.map((line, i) => {
            const app = APP[line.meta.app]
            const Icon = app.icon
            const isCur = line.index === cursor.line
            return (
              <motion.div
                key={`${track.id}-${line.index}`}
                layout={!s.reduceMotion}
                initial={{ opacity: 0, y: -50, scale: 0.92 }}
                animate={{ opacity: 1 - i * 0.22, y: 0, scale: 1 - i * 0.025 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ type: 'spring', stiffness: 320, damping: 30, duration: dur }}
                className="mb-[8px] flex gap-3 rounded-[22px] px-[14px] py-[12px] backdrop-blur-xl"
                style={{ background: 'rgba(48,48,52,0.62)', border: '1px solid rgba(255,255,255,0.06)' }}
              >
                <div className="grid h-[40px] w-[40px] shrink-0 place-items-center rounded-[10px]" style={{ background: app.bg }}>
                  <Icon className="h-[22px] w-[22px] text-white" strokeWidth={2.2} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between">
                    <span className="text-[15px] font-semibold">{titleFor(line)}</span>
                    <span className="text-[13px] text-white/45">{isCur ? 'now' : `${cursor.line - line.index}m ago`}</span>
                  </div>
                  <div className="leading-[1.3] text-white/90" style={{ fontSize: 17 * scale }}>
                    <LitLine line={line} word={cursor.word} active={isCur} dim={0.3} />
                  </div>
                </div>
              </motion.div>
            )
          })}
        </AnimatePresence>
        {older > 0 && (
          <div className="mx-auto -mt-[2px] h-[12px] w-[92%] rounded-b-[18px]" style={{ background: 'rgba(48,48,52,0.4)' }} aria-label={`${older} older notifications`} />
        )}
      </div>
    </div>
    </Zoom>
  )
}

function Widget({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-2 rounded-full px-4 py-[7px] text-[15px] font-semibold text-white/85 backdrop-blur-xl" style={{ background: 'rgba(255,255,255,0.12)' }}>
      {children}
    </div>
  )
}
