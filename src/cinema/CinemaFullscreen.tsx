import { AnimatePresence, motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, Heart, Info, Minimize2, Settings2, Shuffle, Type, X, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { CinemaStage } from './CinemaStage'
import { ENTRY_BY_KEY, resolveKey } from './registry'
import { closeCinema, randomScene, stepScene, toggleFavorite } from './actions'
import { CinemaSettingsPanel } from './CinemaSettings'
import { setSettings, useSettings } from '../lib/settings'
import type { CinemaEngine } from './CinemaEngine'

/**
 * The immersive full-screen experience. Controls appear on mouse movement and
 * hide after a short pause. `standalone` = its own Electron window.
 */
export function CinemaFullscreen({ standalone = false }: { standalone?: boolean }) {
  const s = useSettings()
  const key = resolveKey(s.cinemaScene)
  const entry = ENTRY_BY_KEY[key]
  const [chrome, setChrome] = useState(true)
  const [pinnedHidden, setPinnedHidden] = useState(false)
  const [paused, setPaused] = useState(false)
  const [panel, setPanel] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [nameFlash, setNameFlash] = useState(true)
  const [, setEngine] = useState<CinemaEngine | null>(null)
  const idle = useRef<number | undefined>(undefined)

  const exit = useCallback((why = 'button') => {
    console.info(`[cinema] exit requested: ${why}`)
    if (leaving) return
    setLeaving(true)
    window.setTimeout(() => void closeCinema(), s.reduceMotion ? 50 : 420)
  }, [leaving, s.reduceMotion])

  const wake = useCallback(() => {
    if (pinnedHidden) return
    setChrome(true)
    window.clearTimeout(idle.current)
    idle.current = window.setTimeout(() => setChrome(false), 2600)
  }, [pinnedHidden])

  useEffect(() => {
    wake()
    window.addEventListener('pointermove', wake)
    return () => window.removeEventListener('pointermove', wake)
  }, [wake])

  // Show the scene name briefly whenever it changes.
  useEffect(() => {
    setNameFlash(true)
    const t = window.setTimeout(() => setNameFlash(false), 2400)
    return () => window.clearTimeout(t)
  }, [key])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, select')) return
      switch (e.key) {
        case 'Escape':
          if (panel) setPanel(false)
          else exit('Escape')
          break
        case 'F11':
          e.preventDefault()
          if (e.repeat) break
          exit('F11')
          break
        case 'ArrowRight':
          stepScene(1)
          break
        case 'ArrowLeft':
          stepScene(-1)
          break
        case ' ':
          e.preventDefault()
          setPaused((p) => !p) // the visuals only; the music app keeps playing
          break
        case 'l':
        case 'L':
          setSettings({ cinemaShowLyrics: !s.cinemaShowLyrics })
          break
        case 'h':
        case 'H':
          setPinnedHidden((h) => {
            setChrome(h)
            return !h
          })
          break
        case 'r':
        case 'R':
          randomScene()
          break
        default:
          return
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [exit, panel, s.cinemaShowLyrics])

  const fav = s.cinemaFavorites.includes(key)
  const show = (chrome && !pinnedHidden) || panel

  return (
    <motion.div
      className={`${standalone ? 'fixed' : 'fixed z-[200]'} inset-0 bg-black`}
      style={{ cursor: show ? 'default' : 'none' }}
      initial={{ opacity: 0, scale: 1.015 }}
      animate={{ opacity: leaving ? 0 : 1, scale: leaving ? 1.01 : 1 }}
      transition={{ duration: s.reduceMotion ? 0.05 : leaving ? 0.4 : 0.8, ease: [0.2, 0.7, 0.2, 1] }}
      data-testid="cinema-fullscreen"
      role="dialog"
      aria-label="Full-screen visualisation"
    >
      <CinemaStage entryKey={key} paused={paused} onEngine={setEngine} />

      <AnimatePresence>
        {(nameFlash || show) && (
          <motion.div
            key="name"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5 }}
            className="pointer-events-none absolute left-[4vw] top-[4.5vh]"
            data-testid="cinema-scene-name"
          >
            <div className="text-[1.3vmin] font-medium uppercase tracking-[0.32em] text-white/40">{entry?.category}</div>
            <div className="mt-[0.4vmin] font-serif text-[3.2vmin] font-medium text-white/90">{entry?.name}</div>
          </motion.div>
        )}
      </AnimatePresence>

      {paused && <div className="pointer-events-none absolute right-[4vw] top-[4.5vh] text-[1.3vmin] tracking-[0.2em] text-white/45">VISUALS PAUSED</div>}

      <AnimatePresence>
        {show && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ duration: 0.25 }}
            className="absolute bottom-[4vh] right-[3vw] flex items-center gap-1 rounded-full bg-black/55 p-[6px] ring-1 ring-white/10 backdrop-blur-xl"
            data-testid="cinema-controls"
            onPointerMove={(e) => e.stopPropagation()}
          >
            <Ctl icon={ChevronLeft} label="Previous scene (←)" onClick={() => stepScene(-1)} />
            <Ctl icon={ChevronRight} label="Next scene (→)" onClick={() => stepScene(1)} />
            <Ctl icon={Shuffle} label="Random scene (R)" onClick={randomScene} />
            <Sep />
            <Ctl icon={Type} label="Lyrics on/off (L)" on={s.cinemaShowLyrics} onClick={() => setSettings({ cinemaShowLyrics: !s.cinemaShowLyrics })} />
            <Ctl icon={Info} label="Track info on/off" on={s.cinemaShowTrack} onClick={() => setSettings({ cinemaShowTrack: !s.cinemaShowTrack })} />
            <Ctl icon={Heart} label={fav ? 'Remove from favourites' : 'Add to favourites'} on={fav} fill={fav} onClick={() => toggleFavorite(key)} />
            <Ctl icon={Settings2} label="Scene settings" on={panel} onClick={() => setPanel((p) => !p)} />
            <Sep />
            <Ctl icon={standalone ? X : Minimize2} label="Exit full screen (Esc)" onClick={() => exit('button')} />
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {panel && (
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            transition={{ duration: 0.25 }}
            className="absolute bottom-[11vh] right-[3vw] max-h-[78vh] w-[360px] overflow-y-auto rounded-[22px] bg-[#0d0d0f]/85 ring-1 ring-white/10 backdrop-blur-2xl scroll-thin"
            onPointerMove={(e) => e.stopPropagation()}
          >
            <CinemaSettingsPanel compact />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

function Ctl({ icon: Icon, label, onClick, on, fill }: { icon: LucideIcon; label: string; onClick: () => void; on?: boolean; fill?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={on}
      onClick={onClick}
      className={`grid h-[38px] w-[38px] place-items-center rounded-full transition-colors ${on ? 'text-accent' : 'text-white/80 hover:text-white'} hover:bg-white/10`}
    >
      <Icon className="h-[18px] w-[18px]" fill={fill ? 'currentColor' : 'none'} />
    </button>
  )
}
const Sep = (): ReactNode => <span className="mx-1 h-5 w-px bg-white/15" />
