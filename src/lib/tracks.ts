// Hardcoded sample tracks. All lyrics, artists and albums are original placeholder
// content written for Broken's Player's demo mode. Word timings are generated so playback
// can be simulated without any audio.

export interface Word {
  text: string
  /** Lowercased, punctuation-free form used for icon lookup. */
  key: string
  start: number
  end: number
}

export interface LineMeta {
  place: string
  payee: string
  amount: number
  app: AppKind
}

export type AppKind = 'messages' | 'calendar' | 'weather' | 'mail' | 'music' | 'photos' | 'reminders'

export interface Line {
  index: number
  text: string
  words: Word[]
  start: number
  end: number
  meta: LineMeta
}

/** 'mono' is the generated cover used when the player supplies no artwork. */
export type ArtKind = 'sun' | 'rings' | 'bars' | 'arch' | 'mono'

/** word: real word timestamps. line: line timestamps, word timing estimated. none: no timed lyrics. */
export type Timing = 'word' | 'line' | 'none'

export interface Track {
  id: string
  title: string
  artist: string
  album: string
  year: number
  /** Album colours: [deep, mid, light]. */
  palette: [string, string, string]
  accent: string
  art: ArtKind
  /** Tempo, used for the logo's heartbeat while playing (0 when unknown). */
  bpm: number
  lines: Line[]
  duration: number
  /** demo: built-in sample song. live: detected from a music app. */
  source: 'demo' | 'live'
  timing: Timing
  /** The app playing a live track, e.g. "Spotify". */
  appName?: string
}

interface RawTrack extends Omit<Track, 'lines' | 'duration' | 'source' | 'timing'> {
  lyrics: string[]
}

const RAW: RawTrack[] = [
  {
    id: 'glass-city',
    bpm: 92,
    title: 'Glass City',
    artist: 'Marlow Vey',
    album: 'Night Transit',
    year: 2025,
    palette: ['#05070d', '#1c2c47', '#6f86a8'],
    accent: '#ff5a5f',
    art: 'arch',
    lyrics: [
      'Every street light hums your name',
      'I fold the city like a paper plane',
      'Rain on the window, slow and bright',
      'We drive the coast without a light',
      'Your heart is a clock that runs too fast',
      'I keep the moon in a coffee glass',
      'Call me when the morning breaks',
      "I'll be the fire the ocean makes",
      'Stars fall soft on the avenue',
      'Every road still bends to you',
    ],
  },
  {
    id: 'copper-summer',
    bpm: 104,
    title: 'Copper Summer',
    artist: 'Ines Talvi',
    album: 'Low Sun',
    year: 2024,
    palette: ['#100607', '#4f171c', '#a8584c'],
    accent: '#ffb199',
    art: 'sun',
    lyrics: [
      'Sun on the ferry, gold on the sea',
      'You wrote a song and sent it to me',
      'Coins in the fountain, wishes in rows',
      'Follow wherever the summer wind goes',
      'Heart on a postcard, ink on my hand',
      'Footprints dissolving into the sand',
      'Hold the camera, hold the light',
      'Keep this moment burning bright',
    ],
  },
  {
    id: 'satellite-hearts',
    bpm: 118,
    title: 'Satellite Hearts',
    artist: 'The Quiet Arcade',
    album: 'Orbit Hymns',
    year: 2026,
    palette: ['#07070c', '#29233d', '#6c7a9a'],
    accent: '#c9d6ff',
    art: 'rings',
    lyrics: [
      'Satellite hearts in a midnight sky',
      'The signal is weak but we still try',
      'Music is loud on the radio',
      "Every star says don't let go",
      'Phone in my pocket, buzzing with you',
      'Lightning is cracking the evening in two',
      'Fly with me over the silver town',
      'Never look back and never come down',
    ],
  },
  {
    id: 'paper-planets',
    bpm: 84,
    title: 'Paper Planets',
    artist: 'Noor & The Lanterns',
    album: 'Small Weather',
    year: 2023,
    palette: ['#060a08', '#1e3127', '#7d9a84'],
    accent: '#f1e3b5',
    art: 'bars',
    lyrics: [
      'Paper planets on a string',
      'Watch the little lanterns swing',
      'Snow is falling on the train',
      'I can hear you through the rain',
      'Plant a garden on the moon',
      'Sing it slow and sing it soon',
      'Home is a key beneath the stone',
      'Never leave this house alone',
    ],
  },
]

const PLACES = [
  'Harbour Steps, Lisbon',
  'Shibuya Crossing, Tokyo',
  'Marina Bay, Singapore',
  'Ferry Building, San Francisco',
  'Nyhavn, Copenhagen',
  'Bandra Bandstand, Mumbai',
  'Bondi Beach, Sydney',
  'Canal Saint-Martin, Paris',
  'Brick Lane, London',
  'Gamla Stan, Stockholm',
]
const PAYEES = ['Ava Lindqvist', 'Rohan Mehta', 'Juno Park', 'Theo Marsh', 'Lena Okafor', 'Sam Ríos', 'Mira Chen', 'Kai Novak']
const APPS: AppKind[] = ['messages', 'calendar', 'weather', 'mail', 'music', 'photos', 'reminders']

/** Decorative per-line details used by the phone-screen styles (places, payees, apps). */
export function lineMeta(index: number, text: string, seed: number): LineMeta {
  return {
    place: PLACES[(index + seed * 3) % PLACES.length],
    payee: PAYEES[(index + seed) % PAYEES.length],
    amount: 4 + (hash(text) % 9600) / 100,
    app: APPS[(index + seed) % APPS.length],
  }
}

/** Lowercased, punctuation-free form of a word, for icon lookup. */
export const wordKey = (w: string) => w.toLowerCase().replace(/[^a-z']/g, '')

const INTRO = 1.4
const LINE_GAP = 1.05
const OUTRO = 2.2

function wordDuration(w: string) {
  const len = w.replace(/[^\p{L}]/gu, '').length
  return Math.min(0.78, Math.max(0.24, 0.17 + len * 0.058))
}

export function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

function build(raw: RawTrack, seed: number): Track {
  let t = INTRO
  const lines: Line[] = raw.lyrics.map((text, index) => {
    const parts = text.split(/\s+/)
    const words: Word[] = parts.map((p) => {
      const d = wordDuration(p)
      const w: Word = { text: p, key: wordKey(p), start: t, end: t + d }
      t += d + 0.04
      // Little breath after commas.
      if (/[,]$/.test(p)) t += 0.22
      return w
    })
    const line: Line = {
      index,
      text,
      words,
      start: words[0].start,
      end: words[words.length - 1].end,
      meta: lineMeta(index, text, seed),
    }
    t += LINE_GAP
    return line
  })
  const { lyrics: _lyrics, ...rest } = raw
  return { ...rest, lines, duration: Math.ceil(t + OUTRO), source: 'demo', timing: 'word' }
}

export const TRACKS: Track[] = RAW.map(build)

export interface Cursor {
  /** Current line index (0-based; 0 while waiting for the first line). */
  line: number
  /** Index of the word being sung in that line, or -1 before the line starts. */
  word: number
}

/** Encode a cursor as one number so React stores can compare it cheaply. */
export function cursorAt(track: Track, t: number): number {
  const lines = track.lines
  if (!lines.length) return 0
  let li = 0
  for (let i = 0; i < lines.length; i++) {
    // Switch to the next line slightly before it starts so it can enter.
    if (t >= lines[i].start - 0.35) li = i
    else break
  }
  const words = lines[li].words
  let wi = -1
  for (let i = 0; i < words.length; i++) {
    if (t >= words[i].start) wi = i
    else break
  }
  return li * 1000 + (wi + 1)
}

export function decodeCursor(code: number): Cursor {
  return { line: Math.floor(code / 1000), word: (code % 1000) - 1 }
}

export function formatTime(s: number) {
  const m = Math.floor(s / 60)
  const sec = Math.floor(s % 60)
  return `${m}:${sec.toString().padStart(2, '0')}`
}

/** Deterministic pseudo-random generator for layouts (stars, web strands, map). */
export function rng(seed: number) {
  let a = seed >>> 0 || 1
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let r = Math.imul(a ^ (a >>> 15), 1 | a)
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

