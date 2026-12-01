import { parseLrc, parseLyricsfile } from './parse'
import type { LyricsProvider, LyricsQuery, LyricsResult } from './types'

const BASE = 'https://lrclib.net'

interface LrclibRecord {
  id: number
  trackName: string
  artistName: string
  albumName: string
  duration: number
  instrumental: boolean
  hasWordSync?: boolean
  plainLyrics: string | null
  syncedLyrics: string | null
  lyricsfile?: string | null
}

export class RateLimitedError extends Error {
  constructor(public retryAfterS: number) {
    super(`LRCLIB asked us to wait ${retryAfterS}s`)
  }
}

type Fetch = (url: string, init?: { headers?: Record<string, string> }) => Promise<{ status: number; headers: { get(k: string): string | null }; json(): Promise<unknown> }>

/** Strip decorations that differ between players and lyric databases. */
export function cleanTitle(t: string) {
  return t
    .replace(/\s*[([](?:from|feat\.?|ft\.?|with)\b[^)\]]*[)\]]/gi, '')
    .replace(/\s+-\s+(?:from\s+".*"|.*remaster(?:ed)?.*|.*version.*|live.*|radio edit|single)$/i, '')
    .replace(/\s+(?:feat\.?|ft\.?)\s+.*$/i, '')
    .trim()
}
export function primaryArtist(a: string) {
  return a.split(/\s*(?:,|&|;|\bfeat\.?|\bft\.?|\bx\b|\band\b)\s*/i)[0].trim()
}
const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

function tokens(s: string) {
  return new Set(norm(s).split(' ').filter((x) => x.length > 1))
}
function overlap(a: string, b: string) {
  const A = tokens(a)
  const B = tokens(b)
  if (!A.size || !B.size) return 0
  let n = 0
  A.forEach((t) => B.has(t) && n++)
  return n / Math.min(A.size, B.size)
}

/** LRCLIB: a free, open, community lyrics database (https://lrclib.net). */
export class LrclibProvider implements LyricsProvider {
  id = 'lrclib'
  name = 'LRCLIB'
  url = 'https://lrclib.net'

  constructor(
    private fetchFn: Fetch,
    private userAgent: string,
  ) {}

  private async get(path: string, params: Record<string, string>): Promise<unknown | null> {
    const url = `${BASE}${path}?${new URLSearchParams(params)}`
    const res = await this.fetchFn(url, { headers: { 'User-Agent': this.userAgent, Accept: 'application/json' } })
    if (res.status === 404) return null
    if (res.status === 429) throw new RateLimitedError(Number(res.headers.get('retry-after')) || 30)
    if (res.status >= 400) throw new Error(`LRCLIB responded ${res.status}`)
    return res.json()
  }

  async find(q: LyricsQuery): Promise<LyricsResult | null> {
    const durS = q.durationMs ? Math.round(q.durationMs / 1000) : null
    const title = cleanTitle(q.title) || q.title
    const artist = primaryArtist(q.artist) || q.artist

    // 1) Exact signature lookups (cheap, precise).
    const exacts: Record<string, string>[] = [{ track_name: q.title, artist_name: q.artist, album_name: q.album }]
    if (title !== q.title || artist !== q.artist) exacts.push({ track_name: title, artist_name: artist })
    // An exact match with only plain lyrics is kept as a fallback while we look for a timed version.
    let plainOnly: LrclibRecord | null = null
    for (const p of exacts) {
      if (durS) p.duration = String(durS)
      if (!p.album_name) delete p.album_name
      const rec = (await this.get('/api/get', p)) as LrclibRecord | null
      if (rec && this.acceptable(rec, q)) {
        if (rec.instrumental || rec.syncedLyrics || rec.hasWordSync) return this.toResult(rec)
        plainOnly ??= rec
      }
      await pause()
    }

    // 2) Search, then score candidates ourselves.
    const searches: Record<string, string>[] = [{ track_name: title, artist_name: artist }, { q: `${title} ${artist}` }]
    let best: { rec: LrclibRecord; score: number } | null = null
    for (const p of searches) {
      const list = ((await this.get('/api/search', p)) as LrclibRecord[] | null) ?? []
      for (const rec of list.slice(0, 20)) {
        const s = this.score(rec, q, title)
        if (s > (best?.score ?? 0)) best = { rec, score: s }
      }
      if (best && best.score >= 3) break
      await pause()
    }
    if (best && best.score >= 2 && (best.rec.syncedLyrics || best.rec.hasWordSync || !plainOnly)) return this.toResult(best.rec)
    return plainOnly ? this.toResult(plainOnly) : best && best.score >= 2 ? this.toResult(best.rec) : null
  }

  private acceptable(rec: LrclibRecord, q: LyricsQuery) {
    if (!q.durationMs) return true
    return Math.abs(rec.duration - q.durationMs / 1000) <= 3
  }

  /** Higher is better: title + artist match, duration agreement, then richer timing. */
  private score(rec: LrclibRecord, q: LyricsQuery, cleanT: string) {
    const t = Math.max(overlap(rec.trackName, cleanT), overlap(rec.trackName, q.title))
    const a = overlap(rec.artistName, q.artist)
    if (t < 0.6 || a < 0.3) return 0
    let s = t + a
    if (q.durationMs) {
      const d = Math.abs(rec.duration - q.durationMs / 1000)
      if (d > 4) return 0
      s += d <= 1 ? 1 : 0.5
    }
    if (rec.hasWordSync) s += 0.6
    else if (rec.syncedLyrics) s += 0.4
    else if (rec.plainLyrics) s += 0.1
    if (q.album && overlap(rec.albumName, q.album) > 0.5) s += 0.2
    return s
  }

  private toResult(rec: LrclibRecord): LyricsResult {
    const durationMs = rec.duration ? Math.round(rec.duration * 1000) : null
    const base = {
      provider: this.name,
      providerUrl: this.url,
      sourceId: String(rec.id),
      plain: rec.plainLyrics ?? null,
      matched: { title: rec.trackName, artist: rec.artistName, album: rec.albumName, durationMs },
    }
    if (rec.instrumental) return { ...base, sync: 'instrumental', lines: [] }
    if (rec.hasWordSync && rec.lyricsfile) {
      try {
        const lf = parseLyricsfile(rec.lyricsfile)
        if (lf.hasWords && lf.lines.length) return { ...base, sync: 'word', lines: lf.lines }
      } catch {
        /* fall through to line sync */
      }
    }
    if (rec.syncedLyrics) {
      const lines = parseLrc(rec.syncedLyrics, durationMs)
      if (lines.length) return { ...base, sync: 'line', lines }
    }
    return { ...base, sync: 'unsynced', lines: [] }
  }
}

/** LRCLIB asks clients to space requests out. */
const pause = () => new Promise((r) => setTimeout(r, 250))
