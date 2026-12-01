import { EventEmitter } from 'node:events'
import { CONNECTORS, connectorFor, friendlyAppName } from './connectors'
import type { MediaSession, MediaState, MusicSource, NowPlaying, ServiceId } from './types'
import { WindowsMediaSessionConnector } from './WindowsMediaSessionConnector'

const STATUS: Record<string, NowPlaying['status']> = { Playing: 'playing', Paused: 'paused' }

/**
 * Chooses which Windows media session to follow for the selected service and
 * turns it into a NowPlaying snapshot. Emits 'state' (MediaState).
 */
export class MusicServiceManager extends EventEmitter {
  private source: MusicSource = 'demo'
  private sessions: MediaSession[] = []
  private nowPlaying: NowPlaying | null = null
  /** When we first saw the current track, for players with no usable timeline. */
  private trackSeenAt = new Map<string, number>()

  constructor(private reader: WindowsMediaSessionConnector) {
    super()
    reader.on('sessions', (s: MediaSession[], at: number) => {
      this.sessions = s
      this.update(at)
    })
    reader.on('status', () => this.emitState())
  }

  setSource(source: MusicSource) {
    if (source === this.source) return this.emitState()
    this.source = source
    this.nowPlaying = null
    if (source === 'demo') this.reader.stop()
    else this.reader.start()
    this.update(Date.now())
  }

  command(cmd: 'toggle' | 'next' | 'prev') {
    if (this.nowPlaying) this.reader.command(cmd, this.nowPlaying.app)
  }

  stop() {
    this.reader.stop()
  }

  state(): MediaState {
    return {
      supported: this.reader.supported,
      source: this.source,
      reader: this.reader.status,
      error: this.reader.error,
      sessions: this.sessions
        .filter((s) => s.title)
        .map((s) => ({
          app: s.app,
          appName: friendlyAppName(s.app),
          title: s.title,
          artist: s.artist,
          status: s.status,
          services: CONNECTORS.filter((c) => c.id !== 'any' && c.matches(s.app)).map((c) => c.id),
        })),
      nowPlaying: this.nowPlaying,
    }
  }

  private pick(service: ServiceId): MediaSession | null {
    const c = connectorFor(service)
    const mine = this.sessions.filter((s) => s.title && c.matches(s.app))
    if (!mine.length) return null
    if (service === 'any') return mine.find((s) => s.current) ?? mine.find((s) => s.status === 'Playing') ?? mine[0]
    return mine.find((s) => s.status === 'Playing') ?? mine.find((s) => s.current) ?? mine[0]
  }

  private update(at: number) {
    if (this.source === 'demo') {
      this.nowPlaying = null
      return this.emitState()
    }
    const s = this.pick(this.source)
    if (!s) {
      this.nowPlaying = null
      return this.emitState()
    }
    const key = `${s.app}|${s.title}|${s.artist}`
    if (!this.trackSeenAt.has(key)) {
      this.trackSeenAt.clear()
      this.trackSeenAt.set(key, at)
    }
    const durationMs = s.endMs > s.startMs ? s.endMs - s.startMs : null
    const status = STATUS[s.status] ?? 'stopped'
    let positionMs = Math.max(0, s.posMs - s.startMs)
    let capturedAt = s.updatedMs
    let reliable = Boolean(durationMs) && s.updatedMs > 0
    // Sanity-check the timeline: an update time in the future, or one that
    // extrapolates far past the end, means the app does not report it usefully.
    const now = Date.now()
    if (reliable && (capturedAt > now + 2000 || (status === 'playing' && durationMs && positionMs + (now - capturedAt) > durationMs + 3000))) {
      reliable = false
    }
    if (!reliable) {
      positionMs = status === 'playing' ? 0 : positionMs
      capturedAt = this.trackSeenAt.get(key) ?? at
    }
    this.nowPlaying = {
      serviceId: this.source,
      app: s.app,
      appName: friendlyAppName(s.app),
      title: s.title,
      artist: s.artist,
      album: s.album,
      durationMs,
      positionMs,
      capturedAt,
      status,
      positionReliable: reliable,
    }
    this.emitState()
  }

  private emitState() {
    this.emit('state', this.state())
  }
}
