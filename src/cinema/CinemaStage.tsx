import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { CinemaEngine, webglAvailable } from './CinemaEngine'
import { CinemaLyrics } from './CinemaLyrics'
import { CINEMA_BY_ID, classicStyle } from './registry'
import { sampleLyric, sampleSignal } from './reactive'
import { StylePreview } from '../viz'
import { useSettings } from '../lib/settings'
import { useResolvedLook } from '../theme/store'
import { withAlpha } from '../theme/color'
import { useTrack } from '../lib/playback'
import { AlbumArt } from '../components/AlbumArt'

export interface StageHandle {
  engine: CinemaEngine | null
}

interface Props {
  entryKey: string
  /** Pause the animation clock (not the music). */
  paused?: boolean
  showChrome?: boolean
  className?: string
  onEngine?: (e: CinemaEngine | null) => void
}

/** A cinematic scene (WebGL) or a classic style, with lyrics and track info. */
export function CinemaStage({ entryKey, paused = false, showChrome = true, className = '', onEngine }: Props) {
  const s = useSettings()
  const track = useTrack()
  const look = useResolvedLook(entryKey)
  const canvas = useRef<HTMLCanvasElement>(null)
  const engine = useRef<CinemaEngine | null>(null)
  const [fallback, setFallback] = useState(false)
  const [anchor, setAnchor] = useState<'center' | 'lower' | 'upper'>('center')
  const [shownKey, setShownKey] = useState(entryKey)
  const [veil, setVeil] = useState(true)
  const classic = classicStyle(shownKey)

  // Crossfade through black when the scene changes.
  useEffect(() => {
    if (entryKey === shownKey) return
    setVeil(true)
    const t = window.setTimeout(() => setShownKey(entryKey), s.reduceMotion ? 0 : 380)
    return () => window.clearTimeout(t)
  }, [entryKey, shownKey, s.reduceMotion])

  // One engine per stage, created when a cinematic scene first needs it.
  useEffect(() => {
    if (classic || engine.current || fallback) return
    if (!canvas.current || !webglAvailable()) {
      setFallback(true)
      return
    }
    try {
      const e = new CinemaEngine(
        canvas.current,
        { quality: s.cinemaQuality, fpsCap: s.cinemaFps, renderScale: s.cinemaScale, bloom: s.cinemaBloom, reduceMotion: s.reduceMotion },
        sampleSignal,
        sampleLyric,
      )
      e.onContextLost = () => setFallback(true)
      engine.current = e
      ;(window as unknown as { __cinema?: CinemaEngine }).__cinema = e
      onEngine?.(e)
    } catch {
      setFallback(true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classic, fallback])

  useEffect(
    () => () => {
      engine.current?.dispose()
      engine.current = null
      onEngine?.(null)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  // Load the scene being shown.
  useEffect(() => {
    const e = engine.current
    const def = CINEMA_BY_ID[shownKey]
    if (classic) {
      e?.stop()
      setVeil(false)
      return
    }
    if (!def) return
    if (!e) {
      setVeil(false)
      return
    }
    e.setScene(def)
    setAnchor(e.lyricAnchor)
    e.start()
    const t = window.setTimeout(() => setVeil(false), 60)
    return () => window.clearTimeout(t)
  }, [shownKey, classic, fallback])

  useEffect(() => {
    engine.current?.setOptions({ quality: s.cinemaQuality, fpsCap: s.cinemaFps, renderScale: s.cinemaScale, bloom: s.cinemaBloom, reduceMotion: s.reduceMotion })
  }, [s.cinemaQuality, s.cinemaFps, s.cinemaScale, s.cinemaBloom, s.reduceMotion])

  useEffect(() => engine.current?.setPaused(paused), [paused])

  // Colours and settings flow straight into the running scene: no rebuild, no restart.
  useEffect(() => {
    if (!classic && CINEMA_BY_ID[shownKey]) engine.current?.applyLook(look)
  }, [look, shownKey, classic, fallback])

  return (
    <div className={`absolute inset-0 overflow-hidden ${className}`} style={{ background: look.colors.background }} data-scene={shownKey} data-testid="cinema-stage">
      <canvas ref={canvas} className={`absolute inset-0 h-full w-full ${classic || fallback ? 'hidden' : ''}`} data-testid="cinema-canvas" />
      {fallback && !classic && (
        <div className="absolute inset-0" data-testid="cinema-fallback" style={{ background: `radial-gradient(80% 60% at 50% 70%, ${withAlpha(look.colors.gradientA, 1)} 0%, ${withAlpha(look.colors.gradientB, 1)} 55%, ${withAlpha(look.colors.background, 1)} 100%)` }}>
          <div className="absolute left-1/2 top-[8vh] -translate-x-1/2 rounded-full bg-black/50 px-4 py-2 text-[1.3vmin] text-white/55">
            This PC’s graphics can’t run cinematic scenes, so a simple backdrop is shown instead.
          </div>
        </div>
      )}
      {classic ? <StylePreview styleId={classic} stageStyle={{ top: '7%', bottom: '12%', left: '6%', right: '6%' }} /> : <CinemaLyrics anchor={fallback ? 'center' : anchor} look={look} />}

      {showChrome && s.cinemaShowTrack && track.title && (
        <div className="pointer-events-none absolute bottom-[4.5vh] left-[4vw] flex items-center gap-[1.4vmin]" data-testid="cinema-track">
          <AlbumArt track={track} size={Math.round(Math.min(window.innerWidth, window.innerHeight) * 0.055)} className="opacity-90" />
          <div>
            <div className="text-[1.75vmin] font-semibold text-white/80">{track.title}</div>
            <div className="text-[1.45vmin] text-white/45">
              {track.artist}
              {track.appName ? ` · ${track.appName}` : track.source === 'demo' ? ' · Demo' : ''}
            </div>
          </div>
        </div>
      )}

      <AnimatePresence>
        {veil && (
          <motion.div
            className="pointer-events-none absolute inset-0 bg-black"
            initial={{ opacity: 1 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: s.reduceMotion ? 0.1 : 0.9, ease: 'easeOut' }}
          />
        )}
      </AnimatePresence>
    </div>
  )
}
