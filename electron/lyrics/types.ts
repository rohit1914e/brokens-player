export interface LyricsQuery {
  title: string
  artist: string
  album: string
  durationMs: number | null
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
  /** Present only when the source has real word-level timing. */
  words?: LyricWord[]
}

/** How well the lyrics are timed. */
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

/** A lyrics source. Add providers by implementing this and registering it in LyricsEngine. */
export interface LyricsProvider {
  id: string
  name: string
  url: string
  find(query: LyricsQuery): Promise<LyricsResult | null>
}
