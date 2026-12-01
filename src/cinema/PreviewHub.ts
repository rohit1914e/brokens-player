import * as THREE from 'three'
import { CINEMA_BY_ID } from './registry'
import { sampleLyric } from './reactive'
import type { Frame, SceneInstance } from './types'
import { webglAvailable } from './CinemaEngine'
import { applyLookToScene } from './look'
import { appearanceVersion, resolve } from '../theme/store'

/**
 * Thumbnails for the scene browser. One small WebGL renderer draws every visible
 * card in turn and copies the result into that card's 2D canvas, so a grid of
 * live previews costs one GL context and a few low-resolution draws per frame.
 */
const W = 384
const H = 216

interface Card {
  id: string
  canvas: HTMLCanvasElement
  ctx2d: CanvasRenderingContext2D
  inst: SceneInstance | null
  visible: boolean
  hot: boolean
  lastLine: number
  lookVersion: number
}

class Hub {
  private renderer: THREE.WebGLRenderer | null = null
  private cards = new Set<Card>()
  private raf = 0
  private last = 0
  private time = 0
  private cursor = 0
  private io: IntersectionObserver | null = null
  private byEl = new Map<Element, Card>()

  private ensure() {
    if (this.renderer || !webglAvailable()) return Boolean(this.renderer)
    const canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = H
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true })
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(W, H, false)
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        const c = this.byEl.get(e.target)
        if (c) c.visible = e.isIntersecting
      }
    })
    return true
  }

  attach(id: string, canvas: HTMLCanvasElement) {
    if (!this.ensure() || !this.renderer) return () => {}
    const def = CINEMA_BY_ID[id]
    if (!def) return () => {}
    canvas.width = W
    canvas.height = H
    const card: Card = { id, canvas, ctx2d: canvas.getContext('2d')!, inst: null, visible: false, hot: false, lastLine: -1, lookVersion: -1 }
    card.inst = def.create({ quality: 'low', renderer: this.renderer, linearOutput: false, params: def.params })
    card.inst.resize(W, H)
    this.cards.add(card)
    this.byEl.set(canvas, card)
    this.io?.observe(canvas)
    this.start()
    return () => {
      this.io?.unobserve(canvas)
      this.byEl.delete(canvas)
      card.inst?.dispose()
      this.cards.delete(card)
      if (!this.cards.size) this.stop()
    }
  }

  setHot(canvas: HTMLCanvasElement, hot: boolean) {
    const c = this.byEl.get(canvas)
    if (c) c.hot = hot
  }

  private start() {
    if (this.raf) return
    this.last = performance.now()
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop)
      if (now - this.last < 1000 / 15) return // previews at ~15 fps
      const dt = Math.min(0.1, (now - this.last) / 1000)
      this.last = now
      this.time += dt
      this.tick(dt)
    }
    this.raf = requestAnimationFrame(loop)
  }

  private stop() {
    cancelAnimationFrame(this.raf)
    this.raf = 0
  }

  private tick(dt: number) {
    if (!this.renderer || document.hidden) return
    const visible = [...this.cards].filter((c) => c.visible)
    if (!visible.length) return
    // the hovered card every tick, plus two others in rotation
    const pick = new Set(visible.filter((c) => c.hot))
    for (let i = 0; i < 2 && pick.size < visible.length; i++) pick.add(visible[this.cursor++ % visible.length])
    const lyric = sampleLyric()
    for (const c of pick) {
      if (!c.inst) continue
      const look = resolve(c.id)
      if (c.lookVersion !== appearanceVersion()) {
        c.lookVersion = appearanceVersion()
        applyLookToScene(c.inst.scene, look)
        c.inst.onLook?.(look)
      }
      if (lyric.lineIndex !== c.lastLine) {
        c.lastLine = lyric.lineIndex
        c.inst.setLine?.(lyric.line)
      }
      const f: Frame = {
        time: this.time,
        dt: dt * (c.hot ? 1 : 0.5) * look.anim.speed * (look.params.speed ?? 1),
        signal: { source: 'none', bass: 0.1, mid: 0.2, treble: 0.1, level: 0.25, beat: 0 },
        lyric,
        width: W,
        height: H,
        reduceMotion: false,
        motion: look.anim.motion,
        params: look.params,
      }
      c.inst.update(f)
      this.renderer.setRenderTarget(null)
      this.renderer.render(c.inst.scene, c.inst.camera)
      c.ctx2d.drawImage(this.renderer.domElement, 0, 0)
    }
  }
}

export const previewHub = new Hub()
