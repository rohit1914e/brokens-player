import { parse as parseYaml } from 'yaml'
import type { LyricLine } from './types'

const TIME = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g

function toMs(m: string, s: string, frac?: string) {
  const f = frac ? Number(frac.padEnd(3, '0').slice(0, 3)) : 0
  return Number(m) * 60_000 + Number(s) * 1000 + f
}

/** Parse line-synced LRC ("[mm:ss.xx] text"). Lines with several stamps repeat. */
export function parseLrc(lrc: string, durationMs: number | null): LyricLine[] {
  const stamped: { t: number; text: string }[] = []
  let offset = 0
  for (const raw of lrc.split(/\r?\n/)) {
    const off = raw.match(/^\[offset:\s*([+-]?\d+)\]/i)
    if (off) offset = Number(off[1])
    const times: number[] = []
    let m: RegExpExecArray | null
    TIME.lastIndex = 0
    let last = 0
    while ((m = TIME.exec(raw))) {
      times.push(toMs(m[1], m[2], m[3]))
      last = TIME.lastIndex
    }
    if (!times.length) continue
    // Strip enhanced-LRC word tags "<mm:ss.xx>" if present.
    const text = raw.slice(last).replace(/<\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?>/g, '').trim()
    for (const t of times) stamped.push({ t: Math.max(0, t - offset), text })
  }
  stamped.sort((a, b) => a.t - b.t)
  const lines: LyricLine[] = []
  for (let i = 0; i < stamped.length; i++) {
    const { t, text } = stamped[i]
    if (!text) continue // blank stamps mark breaks; they only end the previous line
    const next = stamped[i + 1]?.t ?? (durationMs ?? t + 5000)
    lines.push({ text, startMs: t, endMs: Math.max(t + 400, Math.min(next, t + 12_000)) })
  }
  return lines
}

interface LfWord {
  text?: unknown
  start_ms?: unknown
  end_ms?: unknown
}
interface LfLine {
  text?: unknown
  start_ms?: unknown
  end_ms?: unknown
  words?: LfWord[]
}

/** Parse LRCLIB's Lyricsfile YAML. Returns lines with real word timing when present. */
export function parseLyricsfile(yaml: string): { lines: LyricLine[]; hasWords: boolean } {
  const doc = parseYaml(yaml, { maxAliasCount: 50 }) as { lines?: LfLine[] } | null
  const out: LyricLine[] = []
  let hasWords = false
  for (const l of doc?.lines ?? []) {
    const text = typeof l.text === 'string' ? l.text.trim() : ''
    const start = Number(l.start_ms)
    if (!text || !Number.isFinite(start)) continue
    const end = Number.isFinite(Number(l.end_ms)) ? Number(l.end_ms) : start + 4000
    const line: LyricLine = { text, startMs: start, endMs: Math.max(end, start + 300) }
    const ws = (l.words ?? []).filter((w) => typeof w.text === 'string' && String(w.text).trim() && Number.isFinite(Number(w.start_ms)))
    if (ws.length) {
      hasWords = true
      line.words = ws.map((w, i) => {
        const s = Number(w.start_ms)
        const nextStart = i + 1 < ws.length ? Number(ws[i + 1].start_ms) : line.endMs
        const e = Number.isFinite(Number(w.end_ms)) ? Number(w.end_ms) : nextStart
        return { text: String(w.text).trim(), startMs: s, endMs: Math.max(s + 80, e) }
      })
    }
    out.push(line)
  }
  out.sort((a, b) => a.startMs - b.startMs)
  return { lines: out, hasWords }
}
