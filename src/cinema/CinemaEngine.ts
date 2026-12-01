import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import type { ResolvedLook } from '../theme/types'
import { applyLookToScene } from './look'
import { QUALITY, type Frame, type LyricState, type Quality, type ReactiveSignal, type SceneDef, type SceneInstance } from './types'

export interface EngineOptions {
  quality: Quality | 'auto'
  /** 0 = uncapped (display refresh). */
  fpsCap: number
  /** User resolution scale, 0.4..1. */
  renderScale: number
  bloom: boolean
  reduceMotion: boolean
}

export interface EngineStats {
  fps: number
  frameMs: number
  quality: Quality
  pixelRatio: number
  width: number
  height: number
  scene: string
  autoScale: number
}

type SignalFn = (dt: number) => ReactiveSignal
type LyricFn = () => LyricState

/** True when this browser can give us a WebGL2 context. */
export function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas')
    return Boolean(c.getContext('webgl2'))
  } catch {
    return false
  }
}

/**
 * Owns one WebGL renderer and draws one cinematic scene into a canvas.
 * Rendering stops while the page is hidden and is capped to `fpsCap`.
 */
export class CinemaEngine {
  readonly renderer: THREE.WebGLRenderer
  private composer: EffectComposer | null = null
  private bloomPass: UnrealBloomPass | null = null
  private instance: SceneInstance | null = null
  private def: SceneDef | null = null
  private raf = 0
  private last = 0
  private lastDraw = 0
  private time = 0
  private paused = false
  private quality: Quality
  private autoScale = 1
  private slowFrames = 0
  private fpsWindow: number[] = []
  private lastLine = -1
  private ro: ResizeObserver
  private look: ResolvedLook | null = null
  stats: EngineStats
  onContextLost?: () => void

  constructor(
    private canvas: HTMLCanvasElement,
    private opts: EngineOptions,
    private signal: SignalFn,
    private lyric: LyricFn,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false })
    this.renderer.setClearColor(0x000000, 1)
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.quality = opts.quality === 'auto' ? 'high' : opts.quality
    this.stats = { fps: 0, frameMs: 0, quality: this.quality, pixelRatio: 1, width: 0, height: 0, scene: '', autoScale: 1 }
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault()
      this.stop()
      this.onContextLost?.()
    })
    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(canvas)
    document.addEventListener('visibilitychange', this.onVisibility)
  }

  private onVisibility = () => {
    if (document.hidden) this.stop()
    else this.start()
  }

  private useBloom() {
    return this.opts.bloom && QUALITY[this.quality].bloom
  }

  /** Increments whenever a scene is (re)built; tests use it to prove looks don't rebuild. */
  sceneSerial = 0

  /** Test hook: current value of a uniform in the running scene. */
  debugUniform(name: string): number | number[] | null {
    let out: number | number[] | null = null
    this.instance?.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.ShaderMaterial | undefined
      const u = m && 'uniforms' in m ? m.uniforms?.[name] : undefined
      if (u && out === null) out = typeof u.value === 'number' ? u.value : (u.value as THREE.Vector3).toArray()
    })
    return out
  }

  setScene(def: SceneDef) {
    this.sceneSerial++
    this.instance?.dispose()
    this.def = def
    this.lastLine = -1
    this.slowFrames = 0
    const linear = this.useBloom()
    this.instance = def.create({ quality: this.quality, renderer: this.renderer, linearOutput: linear, params: def.params })
    this.renderer.toneMapping = THREE.NoToneMapping
    this.buildComposer()
    this.resize()
    this.stats.scene = def.id
    if (this.look) this.applyLook(this.look)
  }

  private buildComposer() {
    this.composer?.dispose()
    this.composer = null
    this.bloomPass = null
    if (!this.instance || !this.useBloom()) return
    const size = this.renderer.getSize(new THREE.Vector2())
    const composer = new EffectComposer(this.renderer)
    composer.addPass(new RenderPass(this.instance.scene, this.instance.camera))
    const b = this.instance.bloom ?? { strength: 0.4, radius: 0.5, threshold: 0.2 }
    // Bloom at half resolution: soft glow doesn't need full detail.
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), b.strength, b.radius, b.threshold)
    composer.addPass(this.bloomPass)
    composer.addPass(new OutputPass())
    this.composer = composer
  }

  /**
   * Push the user's colours and settings into the running scene: shader
   * uniforms, bloom, particle draw range. Nothing is rebuilt.
   */
  applyLook(look: ResolvedLook) {
    this.look = look
    const inst = this.instance
    if (!inst) return
    applyLookToScene(inst.scene, look)
    if (this.bloomPass && inst.bloom) {
      this.bloomPass.strength = inst.bloom.strength * look.anim.glow
      this.bloomPass.radius = Math.min(1, inst.bloom.radius * (0.5 + look.anim.blur * 0.5))
    }
    this.canvas.style.opacity = String(look.anim.bgOpacity)
    inst.onLook?.(look)
  }

  /** Where this scene wants its lyrics. */
  get lyricAnchor() {
    return this.instance?.lyricAnchor ?? 'center'
  }

  setOptions(next: Partial<EngineOptions>) {
    const prevQuality = this.quality
    const prevBloom = this.useBloom()
    this.opts = { ...this.opts, ...next }
    if (next.quality) {
      this.quality = next.quality === 'auto' ? prevQuality : next.quality
      this.autoScale = 1
    }
    if (this.def && (this.quality !== prevQuality || this.useBloom() !== prevBloom)) this.setScene(this.def)
    else this.resize()
  }

  setPaused(p: boolean) {
    this.paused = p
  }
  isPaused() {
    return this.paused
  }

  private pixelRatio() {
    const s = this.instance?.renderScale ?? 1
    return Math.min(window.devicePixelRatio || 1, 2) * this.opts.renderScale * QUALITY[this.quality].scale * s * this.autoScale
  }

  resize() {
    const w = Math.max(1, this.canvas.clientWidth)
    const h = Math.max(1, this.canvas.clientHeight)
    const pr = Math.max(0.2, this.pixelRatio())
    this.renderer.setPixelRatio(pr)
    this.renderer.setSize(w, h, false)
    this.composer?.setPixelRatio(pr)
    this.composer?.setSize(w, h)
    this.instance?.resize(w * pr, h * pr)
    this.stats.pixelRatio = pr
    this.stats.width = Math.round(w * pr)
    this.stats.height = Math.round(h * pr)
  }

  start() {
    if (this.raf || document.hidden) return
    this.last = performance.now()
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop)
      const cap = this.opts.fpsCap
      if (cap > 0 && now - this.lastDraw < 1000 / cap - 1.5) return
      this.lastDraw = now
      this.frame(now)
    }
    this.raf = requestAnimationFrame(loop)
  }

  stop() {
    cancelAnimationFrame(this.raf)
    this.raf = 0
  }

  private frame(now: number) {
    if (!this.instance) return
    const dt = Math.min(0.1, (now - this.last) / 1000)
    this.last = now
    const lookSpeed = (this.look?.anim.speed ?? 1) * (this.look?.params.speed ?? 1)
    const speed = this.paused ? 0 : (this.opts.reduceMotion ? 0.35 : 1) * lookSpeed
    this.time += dt * speed
    const lyric = this.lyric()
    if (lyric.lineIndex !== this.lastLine) {
      this.lastLine = lyric.lineIndex
      this.instance.setLine?.(lyric.line)
    }
    const raw = this.signal(dt)
    const k = this.look?.anim.audio ?? 1
    const sig = { ...raw, bass: raw.bass * k, mid: raw.mid * k, treble: raw.treble * k, level: raw.level * k, beat: this.paused ? 0 : Math.min(1, raw.beat * k) }
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2())
    const f: Frame = {
      time: this.time,
      dt: dt * speed,
      signal: sig,
      lyric,
      width: size.x,
      height: size.y,
      reduceMotion: this.opts.reduceMotion,
      motion: this.look?.anim.motion ?? 1,
      params: this.look?.params ?? {},
    }
    this.instance.update(f)
    const t0 = performance.now()
    if (this.composer) this.composer.render(dt)
    else this.renderer.render(this.instance.scene, this.instance.camera)
    this.track(now, performance.now() - t0)
  }

  /** FPS stats, plus automatic resolution drop when frames run long. */
  private track(now: number, cpuMs: number) {
    this.fpsWindow.push(now)
    while (this.fpsWindow.length && now - this.fpsWindow[0] > 1000) this.fpsWindow.shift()
    this.stats.fps = this.fpsWindow.length
    this.stats.frameMs = this.stats.frameMs * 0.9 + cpuMs * 0.1
    this.stats.quality = this.quality
    this.stats.autoScale = this.autoScale
    if (this.opts.quality !== 'auto' || this.fpsWindow.length < 10) return
    const target = this.opts.fpsCap > 0 ? this.opts.fpsCap : 60
    if (this.stats.fps < target * 0.75) this.slowFrames++
    else this.slowFrames = Math.max(0, this.slowFrames - 1)
    if (this.slowFrames > 90) {
      this.slowFrames = 0
      if (this.autoScale > 0.55) {
        this.autoScale = Math.round((this.autoScale - 0.15) * 100) / 100
        this.resize()
      } else if (this.quality !== 'low') {
        const order: Quality[] = ['low', 'medium', 'high', 'ultra']
        this.quality = order[Math.max(0, order.indexOf(this.quality) - 1)]
        this.autoScale = 1
        if (this.def) this.setScene(this.def)
      }
    }
  }

  dispose() {
    this.stop()
    document.removeEventListener('visibilitychange', this.onVisibility)
    this.ro.disconnect()
    this.instance?.dispose()
    this.composer?.dispose()
    this.renderer.dispose()
  }
}
