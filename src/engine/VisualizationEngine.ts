// VisualizationEngine: turns lyrics from any source into the Track shape that all
// 13 styles render, and exposes the style registry. Styles never know whether a
// song is a built-in demo or a song detected from a music app.
import type { LyricsResult, NowPlaying } from '../lib/media'
import { hash, lineMeta, wordKey, type Line, type Track, type Word } from '../lib/tracks'

export { STYLES, STYLE_BY_ID, GROUPS } from '../lib/styles'
export { StylePreview } from '../viz'

/** Moody palette from the song's identity: no artwork is available from Windows media sessions here. */
function paletteFor(seed: string): { palette: [string, string, string]; accent: string } {
  const h = hash(seed) % 360
  // Hex, not hsl(): styles append alpha suffixes to these colours.
  return { palette: [hsl(h, 0.35, 0.05), hsl(h, 0.32, 0.17), hsl(h, 0.22, 0.48)], accent: '#ff5a5f' }
}

function hsl(h: number, s: number, l: number) {
  const k = (n: number) => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))
  const hex = (x: number) => Math.round(x * 255).toString(16).padStart(2, '0')
  return `#${hex(f(0))}${hex(f(8))}${hex(f(4))}`
}

/** Spread a line's words across its duration, weighted by length. Used only for line-synced lyrics. */
function estimateWords(text: string, start: number, end: number): Word[] {
  const parts = text.split(/\s+/).filter(Boolean)
  // Singers rarely stretch a line to the next one; cap the sung span.
  const span = Math.max(0.4, Math.min(end - start, 0.55 * parts.length + 0.8))
  const weights = parts.map((p) => 1.2 + p.length)
  const total = weights.reduce((a, b) => a + b, 0)
  let t = start
  return parts.map((p, i) => {
    const d = (weights[i] / total) * span
    const w = { text: p, key: wordKey(p), start: t, end: t + d }
    t += d
    return w
  })
}

function baseTrack(np: NowPlaying): Omit<Track, 'lines' | 'timing'> {
  const id = `live:${np.app}|${np.title}|${np.artist}`
  const { palette, accent } = paletteFor(`${np.artist}|${np.album || np.title}`)
  return {
    id,
    title: np.title,
    artist: np.artist || 'Unknown artist',
    album: np.album,
    year: 0,
    palette,
    accent,
    art: 'mono',
    bpm: 0,
    duration: np.durationMs ? np.durationMs / 1000 : 0,
    source: 'live',
    appName: np.appName,
  }
}

/** A detected song before (or without) timed lyrics. Styles show a status instead of words. */
export function liveTrackWithoutLyrics(np: NowPlaying): Track {
  return { ...baseTrack(np), lines: [], timing: 'none' }
}

/** A detected song with timed lyrics, ready for every style. */
export function liveTrack(np: NowPlaying, lyrics: LyricsResult): Track {
  const base = baseTrack(np)
  if (lyrics.sync !== 'word' && lyrics.sync !== 'line') return { ...base, lines: [], timing: 'none' }
  const seed = hash(base.id) % 7
  const src = lyrics.lines.filter((l) => l.text.trim())
  const lines: Line[] = src.map((l, index) => {
    const start = l.startMs / 1000
    const end = Math.max(start + 0.3, l.endMs / 1000)
    const words: Word[] =
      lyrics.sync === 'word' && l.words?.length
        ? l.words.map((w) => ({ text: w.text, key: wordKey(w.text), start: w.startMs / 1000, end: w.endMs / 1000 }))
        : estimateWords(l.text, start, end)
    return { index, text: l.text, words, start: words[0]?.start ?? start, end: words[words.length - 1]?.end ?? end, meta: lineMeta(index, l.text, seed) }
  })
  const lastEnd = lines.length ? lines[lines.length - 1].end : 0
  return {
    ...base,
    lines,
    timing: lyrics.sync === 'word' ? 'word' : 'line',
    duration: base.duration || lastEnd + 5,
  }
}
