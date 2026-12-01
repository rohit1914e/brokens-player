// Reactive signal for the cinematic scenes.
//
// Two sources, never confused with each other:
//  - 'audio':  real frequency analysis of what Windows is playing (system audio
//              loopback, opt-in). Nothing is recorded, stored or sent anywhere.
//  - 'lyrics': no audio at all. Pulses come from sung-word timing and the
//              "energy" from how densely words arrive. Labelled as such in the UI.
import { createStore, useStore } from '../lib/store'
import { desktop } from '../lib/desktop'
import { playback } from '../lib/playback'
import { cursorAt, decodeCursor } from '../lib/tracks'
import { settingsStore } from '../lib/settings'
import type { LyricState, ReactiveSignal } from './types'

export type AudioStatus = 'off' | 'starting' | 'live' | 'unavailable' | 'denied'

export const audioState = createStore<{ status: AudioStatus; message: string }>({ status: 'off', message: '' })
export const useAudioStatus = () => useStore(audioState, (s) => s.status)
export const useAudioMessage = () => useStore(audioState, (s) => s.message)

let ctx: AudioContext | null = null
let analyser: AnalyserNode | null = null
let stream: MediaStream | null = null
let bins: Uint8Array<ArrayBuffer> | null = null

/** Start analysing system audio. Electron only: the main process answers with a loopback stream. */
export async function startAudio() {
  if (audioState.get().status === 'live' || audioState.get().status === 'starting') return
  if (!desktop) {
    audioState.set({ status: 'unavailable', message: 'Reacting to real audio needs the Windows app.' })
    return
  }
  audioState.set({ status: 'starting', message: '' })
  try {
    await desktop.audio.arm()
    const s = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
    // We only want sound. Drop the screen video immediately.
    s.getVideoTracks().forEach((t) => t.stop())
    if (!s.getAudioTracks().length) throw new Error('Windows returned no audio track.')
    stream = s
    ctx = new AudioContext()
    const src = ctx.createMediaStreamSource(s)
    analyser = ctx.createAnalyser()
    analyser.fftSize = 2048
    analyser.smoothingTimeConstant = 0.72
    src.connect(analyser) // analysed only; never connected to the speakers
    bins = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount))
    audioState.set({ status: 'live', message: '' })
  } catch (err) {
    stopAudio()
    const msg = err instanceof Error ? err.message : String(err)
    audioState.set({ status: /denied|permission|NotAllowed/i.test(msg) ? 'denied' : 'unavailable', message: msg })
  }
}

export function stopAudio() {
  stream?.getTracks().forEach((t) => t.stop())
  void ctx?.close()
  stream = null
  ctx = null
  analyser = null
  bins = null
  if (audioState.get().status !== 'unavailable' && audioState.get().status !== 'denied') audioState.set({ status: 'off', message: '' })
}

/** Average magnitude (0..1) of the bins covering [lo, hi) Hz. */
function band(lo: number, hi: number) {
  if (!analyser || !bins || !ctx) return 0
  const hz = ctx.sampleRate / analyser.fftSize
  const a = Math.max(1, Math.round(lo / hz))
  const b = Math.min(bins.length, Math.round(hi / hz))
  let s = 0
  for (let i = a; i < b; i++) s += bins[i]
  return b > a ? s / ((b - a) * 255) : 0
}

// Analysis approach adapted from Resonance (MIT, (c) erikkieu, github.com/erikkieu/resonance-visualizer):
// attack/release followers, decaying peak normalisers, and spectral-flux onsets
// against an adaptive mean + k*std threshold. Re-implemented here; see THIRD_PARTY_NOTICES.md.
const follow = (cur: number, target: number, attack: number, release: number, dt: number) =>
  cur + (target - cur) * (1 - Math.exp(-dt / (target > cur ? attack : release)))

class PeakNorm {
  peak: number
  constructor(private decay: number, private floor: number) {
    this.peak = floor
  }
  apply(v: number, dt: number) {
    this.peak = Math.max(v, this.peak * Math.exp(-dt / this.decay), this.floor)
    return Math.min(1, v / this.peak)
  }
}

class Onset {
  private hist: number[] = []
  private last = -1
  constructor(private k: number, private floor: number, private refractory: number) {}
  detect(flux: number, t: number) {
    this.hist.push(flux)
    if (this.hist.length > 48) this.hist.shift()
    const n = this.hist.length
    const mean = this.hist.reduce((a, b) => a + b, 0) / n
    const std = Math.sqrt(this.hist.reduce((a, b) => a + (b - mean) ** 2, 0) / n)
    if (n > 8 && flux > mean + this.k * std + this.floor && t - this.last > this.refractory) {
      this.last = t
      return true
    }
    return false
  }
}

const norms = { bass: new PeakNorm(20, 0.05), mid: new PeakNorm(20, 0.04), treble: new PeakNorm(20, 0.02), level: new PeakNorm(40, 0.04) }
const beatDetector = new Onset(1.6, 0.012, 0.26)
let prevBins: Uint8Array | null = null

/** Positive spectral change (flux) in [lo, hi) Hz since the previous frame. */
function flux(lo: number, hi: number) {
  if (!analyser || !bins || !ctx) return 0
  if (!prevBins || prevBins.length !== bins.length) {
    prevBins = new Uint8Array(bins)
    return 0
  }
  const hz = ctx.sampleRate / analyser.fftSize
  const a = Math.max(1, Math.round(lo / hz))
  const b = Math.min(bins.length, Math.round(hi / hz))
  let f = 0
  for (let i = a; i < b; i++) {
    const d = bins[i] - prevBins[i]
    if (d > 0) f += d
  }
  prevBins.set(bins)
  return b > a ? f / ((b - a) * 255) : 0
}

const state = { bass: 0, mid: 0, treble: 0, level: 0, beat: 0, lastCode: -1, words: [] as number[] }

function decay(v: number, target: number, rate: number, dt: number) {
  return v + (target - v) * (1 - Math.exp(-rate * dt))
}

/** One sample per rendered frame. */
export function sampleSignal(dt: number): ReactiveSignal {
  const now = performance.now() / 1000
  state.beat *= Math.exp(-dt * 5.5)
  dt = Math.max(dt, 1 / 240)

  if (analyser && bins && audioState.get().status === 'live') {
    analyser.getByteFrequencyData(bins)
    const bass = Math.pow(norms.bass.apply(band(20, 150), dt), 1.8)
    const mid = Math.pow(norms.mid.apply(band(150, 2000), dt), 1.6)
    const treble = Math.pow(norms.treble.apply(band(2000, 12000), dt), 1.5)
    const level = Math.pow(norms.level.apply((band(20, 150) + band(150, 2000) + band(2000, 12000)) / 3, dt), 1.25)
    state.bass = follow(state.bass, bass, 0.035, 0.32, dt)
    state.mid = follow(state.mid, mid, 0.05, 0.4, dt)
    state.treble = follow(state.treble, treble, 0.02, 0.22, dt)
    state.level = follow(state.level, level, 0.08, 0.7, dt)
    if (beatDetector.detect(flux(30, 260), now)) state.beat = 1
    return { source: 'audio', bass: state.bass, mid: state.mid, treble: state.treble, level: state.level, beat: state.beat }
  }

  // Lyric-timing fallback. Honest about having no audio.
  const pb = playback.get()
  if (!pb.playing || !pb.track.lines.length) {
    state.bass = decay(state.bass, 0, 2, dt)
    state.mid = decay(state.mid, 0, 2, dt)
    state.level = decay(state.level, 0, 2, dt)
    return { source: 'none', bass: state.bass, mid: state.mid, treble: 0, level: state.level, beat: state.beat }
  }
  const code = cursorAt(pb.track, pb.position + settingsStore.get().lyricOffset)
  if (code !== state.lastCode) {
    const c = decodeCursor(code)
    if (state.lastCode !== -1 && c.word >= 0) {
      state.beat = 0.75
      state.words.push(now)
    }
    state.lastCode = code
  }
  state.words = state.words.filter((t) => now - t < 4)
  const density = Math.min(1, state.words.length / 12)
  state.bass = decay(state.bass, state.beat * 0.6, 12, dt)
  state.mid = decay(state.mid, density * 0.55, 1.5, dt)
  state.treble = decay(state.treble, 0.12, 1, dt)
  state.level = decay(state.level, 0.2 + density * 0.4, 1.2, dt)
  return { source: 'lyrics', bass: state.bass, mid: state.mid, treble: state.treble, level: state.level, beat: state.beat }
}

/** Lyric position for scenes, read straight from the playback store each frame. */
export function sampleLyric(): LyricState {
  const pb = playback.get()
  const track = pb.track
  if (!track.lines.length) return { line: '', lineIndex: -1, word: -1, lineProgress: 0 }
  const t = pb.position + settingsStore.get().lyricOffset
  const c = decodeCursor(cursorAt(track, t))
  const l = track.lines[c.line]
  const prog = Math.max(0, Math.min(1, (t - l.start) / Math.max(0.3, l.end - l.start)))
  return { line: l.text, lineIndex: c.line, word: c.word, lineProgress: prog }
}
