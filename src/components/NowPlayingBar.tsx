import { Maximize2, Pause, Play, Repeat, Shuffle, SkipBack, SkipForward, Volume1, Volume2, VolumeX } from 'lucide-react'
import { useRef, type ReactNode } from 'react'
import { AlbumArt } from './AlbumArt'
import { Slider } from './controls'
import { nextTrack, playback, prevTrack, seek, togglePlay, useCoarsePosition, useCursor, useMode, usePlaying, useTrack } from '../lib/playback'
import { lyricsLabel, usePhase } from './LiveStatus'
import { useLive } from '../lib/media'
import { setSettings, useSetting } from '../lib/settings'
import { useStore } from '../lib/store'
import { formatTime } from '../lib/tracks'
import { openCinema } from '../cinema/actions'

function IconButton({ label, onClick, active, children }: { label: string; onClick: () => void; active?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      title={label}
      onClick={onClick}
      className={`grid h-[34px] w-[34px] place-items-center rounded-full transition-colors hover:bg-white/[0.07] ${active ? 'text-accent' : 'text-white/70 hover:text-white'}`}
    >
      {children}
    </button>
  )
}

function Progress() {
  const track = useTrack()
  const pos = useCoarsePosition()
  const live = useMode() === 'live'
  const ref = useRef<HTMLDivElement>(null)
  const pct = track.duration ? Math.min(100, (pos / track.duration) * 100) : 0
  if (live) {
    // The music app owns the timeline: show it, but don't pretend we can seek.
    return (
      <div className="flex w-full items-center gap-3 text-[11px] tabular-nums text-white/45" data-testid="live-progress">
        <span className="w-[32px] text-right">{track.title ? formatTime(pos) : ''}</span>
        <div className="relative h-[14px] flex-1" role="progressbar" aria-label="Song position" aria-valuemin={0} aria-valuemax={Math.round(track.duration)} aria-valuenow={Math.round(pos)}>
          <div className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-white/12" />
          <div className="absolute left-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-white/80 transition-[width] duration-250 ease-linear" style={{ width: `${pct}%` }} />
        </div>
        <span className="w-[32px]">{track.duration ? formatTime(track.duration) : track.title ? '–:––' : ''}</span>
      </div>
    )
  }
  const scrub = (clientX: number) => {
    const r = ref.current?.getBoundingClientRect()
    if (!r) return
    seek(((clientX - r.left) / r.width) * track.duration)
  }
  return (
    <div className="flex w-full items-center gap-3 text-[11px] tabular-nums text-white/45">
      <span className="w-[32px] text-right">{formatTime(pos)}</span>
      <div
        ref={ref}
        role="slider"
        tabIndex={0}
        aria-label="Seek"
        aria-valuemin={0}
        aria-valuemax={track.duration}
        aria-valuenow={Math.round(pos)}
        aria-valuetext={formatTime(pos)}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          scrub(e.clientX)
        }}
        onPointerMove={(e) => e.buttons === 1 && scrub(e.clientX)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') seek(pos + 2)
          if (e.key === 'ArrowLeft') seek(pos - 2)
        }}
        className="group relative h-[14px] flex-1"
      >
        <div className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-white/12" />
        <div className="absolute left-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-white transition-[width] duration-250 ease-linear group-hover:bg-accent" style={{ width: `${pct}%` }} />
        <div
          className="absolute top-1/2 h-[11px] w-[11px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white opacity-0 shadow transition-[left,opacity] duration-250 ease-linear group-hover:opacity-100"
          style={{ left: `${pct}%` }}
        />
      </div>
      <span className="w-[32px]">{formatTime(track.duration)}</span>
    </div>
  )
}

function LyricTicker() {
  const track = useTrack()
  const { line, word } = useCursor()
  const l = track.lines[line]
  if (!l) return null
  return (
    <p className="truncate text-[12.5px] text-white/40" aria-live="off">
      {l.words.map((w, i) => (
        <span key={i} className={i <= word ? 'text-white/85' : undefined}>
          {w.text}{' '}
        </span>
      ))}
    </p>
  )
}

export function NowPlayingBar() {
  const track = useTrack()
  const playing = usePlaying()
  const shuffle = useStore(playback, (s) => s.shuffle)
  const repeat = useStore(playback, (s) => s.repeat)
  const volume = useSetting('volume')
  const mode = useMode()
  const live = mode === 'live'
  const phase = usePhase()
  const lyrics = useLive((l) => l.lyrics)
  const waiting = live && !track.title
  const VolIcon = volume === 0 ? VolumeX : volume < 50 ? Volume1 : Volume2

  return (
    <footer className="relative z-30 grid h-[84px] shrink-0 grid-cols-[minmax(240px,1fr)_minmax(360px,1.4fr)_minmax(240px,1fr)] items-center gap-6 border-t border-white/[0.06] bg-black px-5">
      <div className="flex min-w-0 items-center gap-3">
        {waiting ? (
          <div className="min-w-0" data-testid="now-playing-waiting">
            <div className="truncate text-[14px] font-semibold text-white/80">
              {phase.kind === 'waiting' ? `Waiting for ${phase.service}` : phase.kind === 'error' ? 'Music detection stopped' : 'Starting music detection…'}
            </div>
            <div className="truncate text-[12.5px] text-white/45">{phase.kind === 'error' ? phase.message : 'Play a song and it will appear here.'}</div>
          </div>
        ) : (
          <>
            <AlbumArt track={track} size={52} />
            <div className="min-w-0" data-testid="now-playing">
              <div className="flex items-center gap-2">
                <span className="truncate text-[14px] font-semibold text-white">{track.title}</span>
                {mode === 'demo' && <span className="shrink-0 rounded-full border border-white/15 px-[7px] py-[1px] text-[10px] font-semibold text-white/50">DEMO</span>}
              </div>
              <div className="truncate text-[12.5px] text-white/50">
                {live ? `${track.artist} · ${track.appName}` : `${track.artist} — ${track.album}`}
              </div>
            </div>
          </>
        )}
      </div>

      <div className="flex min-w-0 flex-col items-center gap-[2px]">
        <div className="flex items-center gap-2">
          {!live && (
            <IconButton label="Shuffle" active={shuffle} onClick={() => playback.set((s) => ({ shuffle: !s.shuffle }))}>
              <Shuffle className="h-[16px] w-[16px]" />
            </IconButton>
          )}
          <IconButton label={live ? `Previous (in ${track.appName || 'the app'})` : 'Previous'} onClick={prevTrack}>
            <SkipBack className="h-[18px] w-[18px]" fill="currentColor" />
          </IconButton>
          <button
            type="button"
            aria-label={playing ? 'Pause' : 'Play'}
            title={playing ? 'Pause (Space)' : 'Play (Space)'}
            onClick={togglePlay}
            className="mx-1 grid h-[38px] w-[38px] place-items-center rounded-full bg-white text-black transition-transform hover:scale-[1.06] active:scale-95"
          >
            {playing ? <Pause className="h-[17px] w-[17px]" fill="currentColor" /> : <Play className="ml-[2px] h-[17px] w-[17px]" fill="currentColor" />}
          </button>
          <IconButton label="Next" onClick={nextTrack}>
            <SkipForward className="h-[18px] w-[18px]" fill="currentColor" />
          </IconButton>
          {!live && (
            <IconButton label="Repeat" active={repeat} onClick={() => playback.set((s) => ({ repeat: !s.repeat }))}>
              <Repeat className="h-[16px] w-[16px]" />
            </IconButton>
          )}
        </div>
        <Progress />
      </div>

      <div className="flex min-w-0 items-center justify-end gap-3">
        <div className="hidden min-w-0 flex-1 xl:block">
          {live && track.title && !track.lines.length ? <p className="truncate text-[12.5px] text-white/40">{lyricsLabel(lyrics)}</p> : <LyricTicker />}
        </div>
        {/* Volume belongs to the music app in live mode. */}
        {!live && (
          <>
            <button type="button" aria-label="Mute" title="Mute" onClick={() => setSettings({ volume: volume ? 0 : 72 })} className="text-white/60 hover:text-white">
              <VolIcon className="h-[17px] w-[17px]" />
            </button>
            <div className="w-[96px]">
              <Slider label="Volume" value={volume} min={0} max={100} onChange={(v) => setSettings({ volume: v })} />
            </div>
          </>
        )}
        <IconButton label="Full screen (F11)" onClick={() => void openCinema()}>
          <Maximize2 className="h-[16px] w-[16px]" />
        </IconButton>
      </div>
    </footer>
  )
}
