import { motion } from 'framer-motion'
import { Pause, Play } from 'lucide-react'
import { AlbumArt } from '../components/AlbumArt'
import { lyricsLabel, usePhase } from '../components/LiveStatus'
import { playDemo, playback, togglePlay, useCursor, useMode, usePlaying, useTrack } from '../lib/playback'
import { setSettings, useSetting } from '../lib/settings'
import { useLive } from '../lib/media'
import { useStore } from '../lib/store'
import { TRACKS, formatTime } from '../lib/tracks'
import { isDesktop } from '../lib/desktop'
import { ui } from '../lib/ui'

function Eq() {
  return (
    <span className="flex h-[14px] items-end gap-[2px]" aria-label="Playing">
      {[0, 0.25, 0.5].map((d) => (
        <span key={d} className="eq-bar h-full w-[3px] rounded-full bg-accent" style={{ animationDelay: `${d}s` }} />
      ))}
    </span>
  )
}

function LyricsSheet() {
  const track = useTrack()
  const { line, word } = useCursor()
  const lyrics = useLive((l) => l.lyrics)
  // Unsynchronised lyrics: show them as plain text, clearly not following the song.
  if (!track.lines.length) {
    const plain = lyrics.kind === 'ready' ? lyrics.result.plain : null
    if (!plain) return null
    return <div className="mt-8 whitespace-pre-line text-[17px] font-medium leading-[1.55] text-white/60">{plain}</div>
  }
  return (
    <div className="mt-8 space-y-[6px] text-[19px] font-semibold leading-[1.35]">
      {track.lines.map((l) => (
        <p key={l.index} className={`transition-colors duration-300 ${l.index < line ? 'text-white/55' : l.index === line ? 'text-white' : 'text-white/22'}`}>
          {l.words.map((w, i) => (
            <span key={i} className={l.index === line && i > word ? 'text-white/30' : undefined}>
              {w.text}{' '}
            </span>
          ))}
        </p>
      ))}
    </div>
  )
}

function Attribution() {
  const lyrics = useLive((l) => l.lyrics)
  if (lyrics.kind !== 'ready') return null
  return (
    <p className="mt-6 text-[12px] text-white/35">
      Lyrics: {lyrics.result.provider} (community database, record {lyrics.result.sourceId}). Shown for personal use on this PC.
    </p>
  )
}

export function LibraryView() {
  const track = useTrack()
  const playing = usePlaying()
  const mode = useMode()
  const phase = usePhase()
  const lyrics = useLive((l) => l.lyrics)
  const source = useSetting('musicSource')
  const current = useStore(playback, (s) => s.demoIndex)
  const liveNoSong = mode === 'live' && !track.title

  return (
    <div className="scroll-thin relative h-full overflow-y-auto">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[420px] opacity-60 transition-[background] duration-700"
        style={{ background: `radial-gradient(70% 100% at 20% 0%, ${track.palette[1]}, transparent 70%)` }}
      />
      <div className="relative grid grid-cols-[minmax(300px,380px)_1fr] gap-14 px-[56px] pb-16 pt-12">
        <div>
          {liveNoSong ? (
            <div className="rounded-[18px] bg-white/[0.04] p-6" data-testid="library-waiting">
              <div className="text-[18px] font-semibold">{phase.kind === 'waiting' ? `Waiting for ${phase.service}` : 'Music detection'}</div>
              <p className="mt-2 text-[14px] leading-[1.5] text-white/50">Play a song in your music app. Broken’s Player will pick it up, find its lyrics and start the visualisation.</p>
            </div>
          ) : (
            <>
              <motion.div key={track.id} initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.35 }}>
                <AlbumArt track={track} size={300} className="rounded-[14px] shadow-[0_30px_80px_rgba(0,0,0,0.6)]" />
              </motion.div>
              {mode === 'live' && <div className="mt-6 text-[13px] font-medium text-accent">Playing in {track.appName}</div>}
              <h1 className={`${mode === 'live' ? 'mt-1' : 'mt-7'} font-display text-[40px] font-extrabold leading-[1.02] tracking-[-0.035em]`} data-testid="library-title">
                {track.title}
              </h1>
              <p className="mt-2 text-[16px] text-white/70">{track.artist}</p>
              <p className="text-[14px] text-white/45">{[track.album, track.year || null].filter(Boolean).join(', ')}</p>
              <button
                type="button"
                onClick={togglePlay}
                title={mode === 'live' ? `Play or pause in ${track.appName}` : undefined}
                className="mt-6 flex h-[48px] items-center gap-2 rounded-full bg-white px-6 text-[15px] font-semibold text-black transition hover:bg-white/90"
              >
                {playing ? <Pause className="h-4 w-4" fill="currentColor" /> : <Play className="h-4 w-4" fill="currentColor" />}
                {playing ? 'Pause' : 'Play'}
              </button>
              {mode === 'live' && (
                <p className="mt-5 text-[13px] text-white/50" data-testid="lyrics-status">
                  {lyricsLabel(lyrics)}
                </p>
              )}
              <LyricsSheet />
              <Attribution />
            </>
          )}
        </div>

        <div>
          {isDesktop && source === 'demo' && (
            <button
              type="button"
              onClick={() => ui.set({ view: 'settings' })}
              className="mb-8 w-full rounded-[18px] bg-white/[0.05] p-5 text-left transition hover:bg-white/[0.08]"
            >
              <div className="text-[15px] font-semibold">Follow your own music</div>
              <div className="mt-1 text-[13px] text-white/50">Choose Spotify, Apple Music or any app in Settings › Music services.</div>
            </button>
          )}
          <h2 className="text-[26px] font-bold tracking-[-0.01em]">Demo songs</h2>
          <p className="mt-1 text-[14px] text-white/45">
            Short built-in songs with word-level timing, so every style can play with no music on.
            {source !== 'demo' && ' Playing one switches off music detection.'}
          </p>
          <ol className="mt-6">
            {TRACKS.map((t, i) => {
              const on = mode === 'demo' && i === current
              return (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => {
                      if (source !== 'demo') setSettings({ musicSource: 'demo' })
                      if (on) togglePlay()
                      else playDemo(i)
                    }}
                    aria-current={on ? 'true' : undefined}
                    className={`grid w-full grid-cols-[28px_52px_1fr_auto] items-center gap-4 rounded-[14px] px-3 py-[10px] text-left transition-colors ${on ? 'bg-white/[0.07]' : 'hover:bg-white/[0.04]'}`}
                  >
                    <span className="text-center text-[14px] tabular-nums text-white/40">{on && playing ? <Eq /> : i + 1}</span>
                    <AlbumArt track={t} size={52} />
                    <span className="min-w-0">
                      <span className={`block truncate text-[15.5px] font-semibold ${on ? 'text-accent' : 'text-white'}`}>{t.title}</span>
                      <span className="block truncate text-[13px] text-white/50">
                        {t.artist} — {t.album}
                      </span>
                    </span>
                    <span className="text-[13px] tabular-nums text-white/45">{formatTime(t.duration)}</span>
                  </button>
                </li>
              )
            })}
          </ol>
        </div>
      </div>
    </div>
  )
}
