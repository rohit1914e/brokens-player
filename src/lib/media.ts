// Renderer mirror of electron/media/types.ts and electron/lyrics/types.ts,
// plus a store for what the music detection and lyrics engine report.
import { createStore, useStore } from './store'

export type ServiceId = 'spotify' | 'apple-music' | 'any'
export type MusicSource = ServiceId | 'demo'

export interface NowPlaying {
  serviceId: ServiceId
  app: string
  appName: string
  title: string
  artist: string
  album: string
  durationMs: number | null
  positionMs: number
  capturedAt: number
  status: 'playing' | 'paused' | 'stopped'
  positionReliable: boolean
}

export interface SessionSummary {
  app: string
  appName: string
  title: string
  artist: string
  status: string
  services: ServiceId[]
}

export interface MediaState {
  supported: boolean
  source: MusicSource
  reader: 'off' | 'starting' | 'running' | 'error'
  error: string | null
  sessions: SessionSummary[]
  nowPlaying: NowPlaying | null
}

export interface LyricWord {
  text: string
  startMs: number
  endMs: number
}
export interface LyricLine {
  text: string
  startMs: number
  endMs: number
  words?: LyricWord[]
}
export type SyncLevel = 'word' | 'line' | 'unsynced' | 'instrumental'
export interface LyricsResult {
  provider: string
  providerUrl: string
  sourceId: string
  sync: SyncLevel
  lines: LyricLine[]
  plain: string | null
  matched: { title: string; artist: string; album: string; durationMs: number | null }
}
export type LyricsResponse =
  | { ok: true; result: LyricsResult; cached: boolean }
  | { ok: false; reason: 'not-found' | 'offline' | 'rate-limited' | 'error'; message: string }

export type LyricsStatus =
  | { kind: 'idle' }
  | { kind: 'loading'; title: string }
  | { kind: 'ready'; result: LyricsResult; cached: boolean }
  | { kind: 'missing'; reason: 'not-found' | 'offline' | 'rate-limited' | 'error'; message: string }

export interface LiveState {
  media: MediaState | null
  lyrics: LyricsStatus
}

export const live = createStore<LiveState>({ media: null, lyrics: { kind: 'idle' } })
export const useLive = <U>(sel: (s: LiveState) => U) => useStore(live, sel)

export const SERVICES: { id: ServiceId; name: string; blurb: string }[] = [
  { id: 'spotify', name: 'Spotify', blurb: 'Follows the Spotify app for Windows.' },
  { id: 'apple-music', name: 'Apple Music', blurb: 'Follows the Apple Music app for Windows (or iTunes).' },
  { id: 'any', name: 'Any app', blurb: 'Follows whatever Windows shows as now playing: browsers, other players and services.' },
]
