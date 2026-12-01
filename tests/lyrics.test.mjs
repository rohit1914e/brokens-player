// Offline unit tests for the lyrics engine (runs against the compiled main-process code).
// Run: npm test   (builds dist-electron first)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { parseLrc, parseLyricsfile } = require('../dist-electron/lyrics/parse.js')
const { LrclibProvider, cleanTitle, primaryArtist } = require('../dist-electron/lyrics/LrclibProvider.js')
const { LyricsEngine } = require('../dist-electron/lyrics/LyricsEngine.js')

test('parseLrc reads line timestamps, skips blank breaks, sorts', () => {
  const lines = parseLrc('[00:12.50] Second\n[00:05.00] First\n[00:20.00]\n[00:25.1] Third', 40_000)
  assert.deepEqual(
    lines.map((l) => [l.text, l.startMs]),
    [
      ['First', 5000],
      ['Second', 12500],
      ['Third', 25100],
    ],
  )
  assert.equal(lines[1].endMs, 20000, 'a blank stamp ends the previous line')
})

test('parseLrc strips enhanced-LRC word tags and honours [offset]', () => {
  const lines = parseLrc('[offset:500]\n[00:10.00] <00:10.00>Hello <00:10.50>world', null)
  assert.equal(lines[0].text, 'Hello world')
  assert.equal(lines[0].startMs, 9500)
})

test('parseLyricsfile keeps real word timing', () => {
  const yaml = `version: '1.0'
lines:
- text: I been tryna call
  start_ms: 29470
  end_ms: 32330
  words:
  - text: 'I '
    start_ms: 29470
  - text: 'been '
    start_ms: 29843
  - text: call
    start_ms: 30414
`
  const { lines, hasWords } = parseLyricsfile(yaml)
  assert.equal(hasWords, true)
  assert.equal(lines[0].words.length, 3)
  assert.deepEqual(lines[0].words.map((w) => w.text), ['I', 'been', 'call'])
  assert.equal(lines[0].words[1].endMs, 30414, 'a word ends where the next starts')
  assert.equal(lines[0].words[2].endMs, 32330, 'the last word ends with the line')
})

test('title and artist clean-up matches how players and databases differ', () => {
  assert.equal(cleanTitle('Singari - From "Dude"'), 'Singari')
  assert.equal(cleanTitle('Mutta Kalakki (From "Youth")'), 'Mutta Kalakki')
  assert.equal(cleanTitle('Song (feat. Someone)'), 'Song')
  assert.equal(primaryArtist('G. V. Prakash, Ken Karunaas'), 'G. V. Prakash')
  assert.equal(primaryArtist('A & B'), 'A')
})

/** Fake LRCLIB that answers from a fixed table, and counts calls. */
function fakeLrclib(records) {
  let calls = 0
  const fetchFn = async (url) => {
    calls++
    const u = new URL(url)
    const json = (body, status = 200) => ({ status, headers: { get: () => null }, json: async () => body })
    if (u.pathname === '/api/get') {
      const hit = records.find((r) => r.trackName === u.searchParams.get('track_name') && r.artistName === u.searchParams.get('artist_name'))
      return hit ? json(hit) : json({ message: 'not found' }, 404)
    }
    if (u.pathname === '/api/search') return json(records)
    return json({}, 404)
  }
  return { fetchFn, calls: () => calls }
}

const rec = (o) => ({ id: 1, albumName: '', duration: 200, instrumental: false, hasWordSync: false, plainLyrics: 'x', syncedLyrics: null, ...o })

test('engine prefers a synced record over a plain-only exact match', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'bp-lyrics-'))
  try {
    const { fetchFn } = fakeLrclib([
      rec({ id: 10, trackName: 'Song', artistName: 'Artist', syncedLyrics: null }),
      rec({ id: 11, trackName: 'Song', artistName: 'Artist', syncedLyrics: '[00:01.00] Hello\n[00:03.00] There' }),
    ])
    const eng = new LyricsEngine([new LrclibProvider(fetchFn, 'test')], dir)
    const r = await eng.get({ title: 'Song', artist: 'Artist', album: '', durationMs: 200_000 })
    assert.equal(r.ok, true)
    assert.equal(r.result.sourceId, '11')
    assert.equal(r.result.sync, 'line')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('engine rejects candidates whose duration is far off', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'bp-lyrics-'))
  try {
    const { fetchFn } = fakeLrclib([rec({ trackName: 'Song', artistName: 'Artist', duration: 260, syncedLyrics: '[00:01.00] Hi' })])
    const eng = new LyricsEngine([new LrclibProvider(fetchFn, 'test')], dir)
    const r = await eng.get({ title: 'Song', artist: 'Artist', album: '', durationMs: 200_000 })
    assert.equal(r.ok, false)
    assert.equal(r.reason, 'not-found')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('engine caches results on disk, including "not found"', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'bp-lyrics-'))
  try {
    const fake = fakeLrclib([rec({ trackName: 'Song', artistName: 'Artist', syncedLyrics: '[00:01.00] Hi' })])
    const q = { title: 'Song', artist: 'Artist', album: '', durationMs: 200_000 }
    const first = await new LyricsEngine([new LrclibProvider(fake.fetchFn, 'test')], dir).get(q)
    const callsAfterFirst = fake.calls()
    const second = await new LyricsEngine([new LrclibProvider(fake.fetchFn, 'test')], dir).get(q)
    assert.equal(first.ok && first.cached, false)
    assert.equal(second.ok && second.cached, true, 'a fresh engine reads the disk cache')
    assert.equal(fake.calls(), callsAfterFirst, 'no network on a cache hit')

    const missQ = { title: 'Nope', artist: 'Nobody', album: '', durationMs: 100_000 }
    await new LyricsEngine([new LrclibProvider(fake.fetchFn, 'test')], dir).get(missQ)
    const before = fake.calls()
    const miss2 = await new LyricsEngine([new LrclibProvider(fake.fetchFn, 'test')], dir).get(missQ)
    assert.equal(miss2.ok, false)
    assert.equal(fake.calls(), before, 'a recent miss is cached too')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('engine reports rate limiting instead of hammering the service', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'bp-lyrics-'))
  try {
    const fetchFn = async () => ({ status: 429, headers: { get: (k) => (k === 'retry-after' ? '60' : null) }, json: async () => ({}) })
    const eng = new LyricsEngine([new LrclibProvider(fetchFn, 'test')], dir)
    const r = await eng.get({ title: 'A', artist: 'B', album: '', durationMs: 100_000 })
    assert.equal(r.ok, false)
    assert.equal(r.reason, 'rate-limited')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
