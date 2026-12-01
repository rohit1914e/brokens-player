// Shared shapes for music detection. The renderer keeps a mirror in src/lib/media.ts.

/** Raw session as reported by the Windows media session reader. */
export interface MediaSession {
  app: string
  title: string
  artist: string
  album: string
  status: string
  posMs: number
  startMs: number
  endMs: number
  updatedMs: number
  current: boolean
}

export type ServiceId = 'spotify' | 'apple-music' | 'any'
export type MusicSource = ServiceId | 'demo'

export interface NowPlaying {
  serviceId: ServiceId
  app: string
  appName: string
  title: string
  artist: string
  album: string
  /** Track length when the player reports it. */
  durationMs: number | null
  /** Position at `capturedAt` (epoch ms). Extrapolate while playing. */
  positionMs: number
  capturedAt: number
  status: 'playing' | 'paused' | 'stopped'
  /** False when the player gives no usable timeline, so lyrics may drift. */
  positionReliable: boolean
}

export interface SessionSummary {
  app: string
  appName: string
  title: string
  artist: string
  status: string
  /** Which services this session counts for. */
  services: ServiceId[]
}

export interface MediaState {
  /** Windows media sessions can be read on this machine. */
  supported: boolean
  source: MusicSource
  reader: 'off' | 'starting' | 'running' | 'error'
  error: string | null
  sessions: SessionSummary[]
  nowPlaying: NowPlaying | null
}
