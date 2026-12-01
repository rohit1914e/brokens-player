// PlaybackSynchronizer: connects what the music app is doing (via the Windows
// media session) to the lyrics engine and the visualisations.
//   detected song -> fetch lyrics -> build Track -> position follows the player
import { desktop } from '../lib/desktop'
import { live, type LyricsResponse, type MediaState, type MusicSource, type NowPlaying } from '../lib/media'
import { playback, playDemo, setLiveClock } from '../lib/playback'
import { settingsStore } from '../lib/settings'
import { liveTrack, liveTrackWithoutLyrics } from './VisualizationEngine'

const songKey = (np: NowPlaying) => `${np.app}|${np.title}|${np.artist}`

let current: NowPlaying | null = null
let currentKey = ''
let lyricsFor = ''

/** The player's position right now, extrapolated from its last report. */
function positionNow(): { position: number; playing: boolean } {
  if (!current) return { position: 0, playing: false }
  const playing = current.status === 'playing'
  let ms = current.positionMs + (playing ? Date.now() - current.capturedAt : 0)
  if (current.durationMs) ms = Math.min(ms, current.durationMs)
  return { position: Math.max(0, ms / 1000), playing }
}

async function loadLyrics(np: NowPlaying) {
  const key = songKey(np)
  lyricsFor = key
  live.set({ lyrics: { kind: 'loading', title: np.title } })
  let res: LyricsResponse
  try {
    res = (await desktop!.lyrics.get({ title: np.title, artist: np.artist, album: np.album, durationMs: np.durationMs })) as LyricsResponse
  } catch (err) {
    res = { ok: false, reason: 'error', message: err instanceof Error ? err.message : String(err) }
  }
  if (lyricsFor !== key || !current) return // the song changed while we waited
  if (res.ok) {
    live.set({ lyrics: { kind: 'ready', result: res.result, cached: res.cached } })
    playback.set({ track: liveTrack(current, res.result) })
  } else {
    live.set({ lyrics: { kind: 'missing', reason: res.reason, message: res.message } })
    // Retry rate limits and connection problems once things settle.
    if (res.reason === 'rate-limited' || res.reason === 'offline') {
      window.setTimeout(() => lyricsFor === key && current && songKey(current) === key && void loadLyrics(current), 30_000)
    }
  }
}

function onState(st: MediaState) {
  live.set({ media: st })
  if (st.source === 'demo') return
  const np = st.nowPlaying
  if (!np) {
    current = null
    currentKey = ''
    lyricsFor = ''
    live.set({ lyrics: { kind: 'idle' } })
    playback.set({ mode: 'live', track: WAITING, position: 0, playing: false })
    return
  }
  current = np
  const key = songKey(np)
  if (key !== currentKey) {
    currentKey = key
    playback.set({ mode: 'live', track: liveTrackWithoutLyrics(np), ...positionNow() })
    void loadLyrics(np)
  }
}

/** Placeholder while no music app is playing. */
const WAITING = liveTrackWithoutLyrics({
  serviceId: 'any',
  app: '',
  appName: '',
  title: '',
  artist: '',
  album: '',
  durationMs: null,
  positionMs: 0,
  capturedAt: 0,
  status: 'stopped',
  positionReliable: false,
})

function applySource(source: MusicSource) {
  if (!desktop) return
  desktop.media.setSource(source)
  if (source === 'demo') {
    current = null
    currentKey = ''
    lyricsFor = ''
    live.set({ lyrics: { kind: 'idle' } })
    if (playback.get().mode !== 'demo') playDemo(playback.get().demoIndex)
  } else {
    playback.set({ mode: 'live', track: WAITING, position: 0, playing: false })
  }
}

/** Main window only. Browsers (no desktop bridge) stay on the demo songs. */
export function startPlaybackSynchronizer() {
  if (!desktop) return
  setLiveClock(positionNow)
  desktop.media.onState((st) => onState(st as MediaState))
  let source = settingsStore.get().musicSource
  applySource(source)
  settingsStore.subscribe(() => {
    const next = settingsStore.get().musicSource
    if (next !== source) {
      source = next
      applySource(next)
    }
  })
}
