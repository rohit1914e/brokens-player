import { createHash } from 'node:crypto'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { RateLimitedError } from './LrclibProvider'
import type { LyricsProvider, LyricsQuery, LyricsResponse, LyricsResult } from './types'

interface CacheEntry {
  v: 1
  at: number
  result: LyricsResult | null
}

const FOUND_TTL = 30 * 24 * 3600_000 // a month
const MISSING_TTL = 12 * 3600_000 // retry "not found" after half a day

/**
 * Finds lyrics for a song across providers, in order, and caches results on
 * disk (including "not found", for a shorter time). One lookup at a time.
 */
export class LyricsEngine {
  private memory = new Map<string, CacheEntry>()
  private inflight = new Map<string, Promise<LyricsResponse>>()
  private blockedUntil = 0

  constructor(
    private providers: LyricsProvider[],
    private cacheDir: string,
  ) {}

  private key(q: LyricsQuery) {
    const k = [q.title, q.artist, q.durationMs ? Math.round(q.durationMs / 2000) : ''].join('|').toLowerCase()
    return createHash('sha1').update(k).digest('hex')
  }

  private async readCache(key: string): Promise<CacheEntry | null> {
    const mem = this.memory.get(key)
    if (mem) return mem
    try {
      const e = JSON.parse(await readFile(path.join(this.cacheDir, `${key}.json`), 'utf8')) as CacheEntry
      if (e?.v === 1) {
        this.memory.set(key, e)
        return e
      }
    } catch {
      /* no cache yet */
    }
    return null
  }

  private async writeCache(key: string, e: CacheEntry) {
    this.memory.set(key, e)
    try {
      await mkdir(this.cacheDir, { recursive: true })
      await writeFile(path.join(this.cacheDir, `${key}.json`), JSON.stringify(e))
    } catch {
      /* cache is best-effort */
    }
  }

  async clearCache() {
    this.memory.clear()
    await rm(this.cacheDir, { recursive: true, force: true })
  }

  get(q: LyricsQuery): Promise<LyricsResponse> {
    const key = this.key(q)
    const running = this.inflight.get(key)
    if (running) return running
    const p = this.lookup(q, key).finally(() => this.inflight.delete(key))
    this.inflight.set(key, p)
    return p
  }

  private async lookup(q: LyricsQuery, key: string): Promise<LyricsResponse> {
    const cached = await this.readCache(key)
    if (cached) {
      const age = Date.now() - cached.at
      if (cached.result && age < FOUND_TTL) return { ok: true, result: cached.result, cached: true }
      if (!cached.result && age < MISSING_TTL) return { ok: false, reason: 'not-found', message: 'No lyrics were found for this song.' }
    }
    if (Date.now() < this.blockedUntil) {
      return { ok: false, reason: 'rate-limited', message: 'The lyrics service asked us to slow down. Trying again shortly.' }
    }
    try {
      for (const p of this.providers) {
        const result = await p.find(q)
        if (result) {
          await this.writeCache(key, { v: 1, at: Date.now(), result })
          return { ok: true, result, cached: false }
        }
      }
      await this.writeCache(key, { v: 1, at: Date.now(), result: null })
      return { ok: false, reason: 'not-found', message: 'No lyrics were found for this song.' }
    } catch (err) {
      if (err instanceof RateLimitedError) {
        this.blockedUntil = Date.now() + err.retryAfterS * 1000
        return { ok: false, reason: 'rate-limited', message: err.message }
      }
      const msg = err instanceof Error ? err.message : String(err)
      const offline = /ENOTFOUND|ECONNREFUSED|ETIMEDOUT|ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|fetch failed/i.test(msg)
      return offline
        ? { ok: false, reason: 'offline', message: 'Could not reach the lyrics service. Check your connection.' }
        : { ok: false, reason: 'error', message: msg }
    }
  }
}
