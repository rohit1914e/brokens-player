import { useLive, type LyricsStatus, type MediaState } from '../lib/media'
import { useMode, useTrack } from '../lib/playback'
import { useSetting } from '../lib/settings'
import { isDesktop } from '../lib/desktop'

export type Phase =
  | { kind: 'demo' }
  | { kind: 'unsupported' }
  | { kind: 'starting' }
  | { kind: 'error'; message: string }
  | { kind: 'waiting'; service: string }
  | { kind: 'song'; lyrics: LyricsStatus }

const SERVICE_NAME: Record<string, string> = { spotify: 'Spotify', 'apple-music': 'Apple Music', any: 'a music app' }

/** One honest description of what the app is doing right now. */
export function usePhase(): Phase {
  const mode = useMode()
  const source = useSetting('musicSource')
  const media = useLive((l) => l.media)
  const lyrics = useLive((l) => l.lyrics)
  if (source === 'demo' || mode === 'demo') return { kind: 'demo' }
  if (!isDesktop || (media && !media.supported)) return { kind: 'unsupported' }
  if (!media || media.reader === 'starting' || media.reader === 'off') return { kind: 'starting' }
  if (media.reader === 'error') return { kind: 'error', message: media.error ?? 'Music detection stopped.' }
  if (!media.nowPlaying) return { kind: 'waiting', service: SERVICE_NAME[source] ?? 'a music app' }
  return { kind: 'song', lyrics }
}

/** Short, plain description of the lyric timing in use. */
export function lyricsLabel(l: LyricsStatus): string {
  switch (l.kind) {
    case 'idle':
      return ''
    case 'loading':
      return 'Finding lyrics…'
    case 'missing':
      return l.reason === 'not-found' ? 'No lyrics found for this song' : l.message
    case 'ready':
      switch (l.result.sync) {
        case 'word':
          return `Word-by-word timing · ${l.result.provider}`
        case 'line':
          return `Line timing · word timing estimated · ${l.result.provider}`
        case 'unsynced':
          return `Only unsynchronised lyrics are available · ${l.result.provider}`
        case 'instrumental':
          return 'Instrumental'
      }
  }
}

/** Message shown in place of a visualisation when there are no timed words to show. */
export function EmptyStage({ compact = false }: { compact?: boolean }) {
  const phase = usePhase()
  const track = useTrack()
  let title = ''
  let body = ''
  if (phase.kind === 'waiting') {
    title = `Waiting for ${phase.service}`
    body = `Play a song in ${phase.service === 'a music app' ? 'any music app' : phase.service} and it will appear here.`
  } else if (phase.kind === 'starting') {
    title = 'Starting music detection…'
  } else if (phase.kind === 'error') {
    title = 'Music detection stopped'
    body = phase.message
  } else if (phase.kind === 'unsupported') {
    title = 'Music detection needs the Windows app'
    body = 'The browser preview can only play the demo songs.'
  } else if (phase.kind === 'song') {
    title = track.title
    body = lyricsLabel(phase.lyrics) || ' '
    if (phase.lyrics.kind === 'ready' && phase.lyrics.result.sync === 'unsynced') body = 'Only unsynchronised lyrics are available, so the words can’t follow the song.'
  }
  return (
    <div className="absolute inset-0 grid place-items-center px-6 text-center" data-testid="empty-stage">
      <div className={compact ? 'max-w-[90%]' : 'max-w-[520px]'}>
        <div className={`${compact ? 'text-[13px]' : 'text-[24px]'} font-semibold text-white/85`}>{title}</div>
        {body && <div className={`${compact ? 'mt-1 text-[11px]' : 'mt-2 text-[15px]'} leading-[1.45] text-white/50`}>{body}</div>}
      </div>
    </div>
  )
}

export function mediaSummary(m: MediaState | null) {
  return m?.nowPlaying ? `${m.nowPlaying.title} — ${m.nowPlaying.artist}` : ''
}
