import { createStore, useStore } from './store'
import { TRACKS, cursorAt, decodeCursor, type Track } from './tracks'
import { settingsStore } from './settings'
import { desktop } from './desktop'

export interface PlaybackState {
  /** demo: built-in songs, simulated clock. live: follows a real music app. */
  mode: 'demo' | 'live'
  track: Track
  /** Which demo song is loaded (demo mode only). */
  demoIndex: number
  position: number
  playing: boolean
  shuffle: boolean
  repeat: boolean
}

export const playback = createStore<PlaybackState>({
  mode: 'demo',
  track: TRACKS[0],
  demoIndex: 0,
  position: 0,
  playing: true,
  shuffle: false,
  repeat: false,
})

/** Live clock source, set by the PlaybackSynchronizer: returns the player's current position. */
let liveClock: (() => { position: number; playing: boolean }) | null = null
export function setLiveClock(fn: typeof liveClock) {
  liveClock = fn
}

let last = 0
let raf = 0
/** When true this window follows another window's clock and never auto-advances. */
let follower = false

function frame(now: number) {
  const dt = last ? Math.min(0.1, (now - last) / 1000) : 0
  last = now
  const s = playback.get()
  if (s.mode === 'live' && liveClock && !follower) {
    const { position, playing } = liveClock()
    if (Math.abs(position - s.position) > 0.01 || playing !== s.playing) playback.set({ position, playing })
  } else if (s.playing) {
    const pos = s.position + dt
    if (s.mode === 'demo' && pos >= s.track.duration && !follower) {
      if (s.repeat) playback.set({ position: 0 })
      else nextTrack()
    } else {
      playback.set({ position: s.track.duration ? Math.min(pos, s.track.duration) : pos })
    }
  }
  raf = requestAnimationFrame(frame)
}

export function startClock(opts: { follower?: boolean } = {}) {
  follower = Boolean(opts.follower)
  if (!raf) raf = requestAnimationFrame(frame)
}

const isLive = () => playback.get().mode === 'live'

/** In live mode the controls go to the music app itself. */
export function togglePlay() {
  if (isLive()) return desktop?.media.command('toggle')
  playback.set((s) => ({ playing: !s.playing }))
}
export function seek(position: number) {
  if (isLive()) return // the music app owns the timeline
  const t = playback.get().track
  playback.set({ position: Math.max(0, Math.min(t.duration, position)) })
}
export function playDemo(index: number) {
  const i = ((index % TRACKS.length) + TRACKS.length) % TRACKS.length
  playback.set({ mode: 'demo', demoIndex: i, track: TRACKS[i], position: 0, playing: true })
}
export function nextTrack() {
  if (isLive()) return desktop?.media.command('next')
  const s = playback.get()
  if (s.shuffle && TRACKS.length > 1) {
    let n = s.demoIndex
    while (n === s.demoIndex) n = Math.floor(Math.random() * TRACKS.length)
    return playDemo(n)
  }
  playDemo(s.demoIndex + 1)
}
export function prevTrack() {
  if (isLive()) return desktop?.media.command('prev')
  const s = playback.get()
  if (s.position > 3) return seek(0)
  playDemo(s.demoIndex - 1)
}

export const useTrack = (): Track => useStore(playback, (s) => s.track)
export const usePlaying = () => useStore(playback, (s) => s.playing)
export const useMode = () => useStore(playback, (s) => s.mode)

/** Current line/word, re-rendering only when the lit word changes. */
export function useCursor() {
  const code = useStore(playback, (s) => cursorAt(s.track, s.position + settingsStore.get().lyricOffset))
  return decodeCursor(code)
}

/** Position rounded to a quarter second, for progress bars. */
export const useCoarsePosition = () => useStore(playback, (s) => Math.floor(s.position * 4) / 4)
