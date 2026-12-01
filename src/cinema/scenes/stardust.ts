import * as THREE from 'three'
import { disposeScene, feed, gpuPoints, particleCount, rand } from '../helpers'
import { hex6 } from '../../theme/color'
import type { SceneDef } from '../types'
import type { ParamDef, Slot } from '../../theme/types'

const SLOTS: Slot[] = [
  {
    "role": "background",
    "label": "Background",
    "default": "#000000ff"
  },
  {
    "role": "particle",
    "label": "Dust",
    "default": "#e61f1aff"
  },
  {
    "role": "star",
    "label": "Bright motes",
    "default": "#ffd9d1ff"
  },
  {
    "role": "text",
    "label": "Formed lyrics",
    "default": "#ffebe6ff"
  }
]

const PARAMS: ParamDef[] = [
  {
    "key": "speed",
    "label": "Drift speed",
    "min": 0,
    "max": 3,
    "step": 0.05,
    "default": 1,
    "unit": "\u00d7"
  },
  {
    "key": "size",
    "label": "Particle size",
    "min": 0.4,
    "max": 2.5,
    "step": 0.05,
    "default": 1,
    "unit": "\u00d7"
  },
  {
    "key": "brightness",
    "label": "Brightness",
    "min": 0,
    "max": 2,
    "step": 0.05,
    "default": 1,
    "unit": "\u00d7"
  },
  {
    "key": "particles",
    "label": "Particle density",
    "min": 0.1,
    "max": 2,
    "step": 0.05,
    "default": 1,
    "unit": "\u00d7"
  }
]

// Thousands of motes drift on a noise flow field. When a line starts, a share of
// them gather into the lyric itself (targets sampled from the rasterised text),
// hold, then dissolve back into dust as the line ends.
const VERT = /* glsl */ `
attribute vec4 aSeed;
attribute vec3 aTarget;
uniform float uForm;
vec3 drift(vec4 s, float t) {
  vec3 base = (s.xyz - 0.5) * vec3(9.0, 5.2, 4.0);
  float ph = s.w * 6.2832;
  base.x += sin(t * 0.07 + ph) * 0.6 + sin(t * 0.031 + s.y * 9.0) * 0.4;
  base.y += cos(t * 0.05 + ph * 1.3) * 0.35 + mod(t * (0.015 + s.w * 0.02), 5.2);
  base.y = mod(base.y + 2.6, 5.2) - 2.6;
  base.z += sin(t * 0.04 + ph * 0.7) * 0.5;
  return base;
}
void main() {
  vec3 p0 = drift(aSeed, uTime);
  float isText = step(0.5, aTarget.z + 1.0) * step(aTarget.z, 0.5); // aTarget.z = 0 for text motes, 9 for free ones
  // stagger: each mote arrives at its own moment
  float stag = clamp(uForm * 1.6 - aSeed.w * 0.6, 0.0, 1.0);
  float k = isText * stag * stag * (3.0 - 2.0 * stag);
  vec3 jitter = vec3(sin(uTime * 2.0 + aSeed.x * 40.0), cos(uTime * 1.7 + aSeed.y * 40.0), 0.0) * 0.006;
  vec3 p = mix(p0, vec3(aTarget.xy, 0.0) + jitter, k);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float sz = mix(0.7 + aSeed.w * 1.8, 1.25, k);
  gl_PointSize = psize(sz * 2.4 * u_p_size, mv.z) * (1.0 + uTreble * 0.5 + uBeat * 0.25 * k);
  float tw = 0.55 + 0.45 * sin(uTime * (1.0 + aSeed.y * 3.0) + aSeed.x * 50.0);
  vAlpha = mix(0.22 + 0.5 * tw * aSeed.w, 1.0, k) * smoothstep(-9.0, -3.0, mv.z);
  vColor = mix(mix(u_particle, u_star, step(0.9, aSeed.w)), u_text, k * 0.6) * u_p_brightness;
}
`

/** Rasterise a line and return points inside the glyphs, in scene units. */
function textTargets(text: string, n: number, r: () => number): Float32Array {
  const out = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) out[i * 3 + 2] = 9 // free mote
  if (!text.trim()) return out
  const W = 1400
  const H = 240
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')!
  let size = 150
  g.font = `700 ${size}px "Instrument Sans Variable", "Segoe UI", sans-serif`
  while (g.measureText(text).width > W * 0.94 && size > 40) {
    size -= 6
    g.font = `700 ${size}px "Instrument Sans Variable", "Segoe UI", sans-serif`
  }
  g.fillStyle = '#fff'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(text, W / 2, H / 2)
  const data = g.getImageData(0, 0, W, H).data
  const pts: number[] = []
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (data[(y * W + x) * 4 + 3] > 128) pts.push(x, y)
  if (!pts.length) return out
  const count = pts.length / 2
  const width = 6.6 // scene units across
  for (let i = 0; i < n; i++) {
    const j = Math.floor(r() * count)
    out[i * 3] = (pts[j * 2] / W - 0.5) * width
    out[i * 3 + 1] = -(pts[j * 2 + 1] / H - 0.5) * width * (H / W) + 0.05
    out[i * 3 + 2] = 0
  }
  return out
}

export const stardust: SceneDef = {
  id: 'stardust',
  name: 'Stardust',
  category: 'Cosmic',
  description: 'Thousands of drifting motes. Each line gathers out of the dust, then dissolves back into it.',
  slots: SLOTS,
  params: PARAMS,
  create(ctx) {
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.05, 50)
    camera.position.set(0, 0, 6)
    const n = particleCount(ctx, 26000)
    const textShare = Math.round(n * 0.45)
    const r = rand(21)
    const form = { value: 0 }
    const pts = gpuPoints(ctx, n, VERT, {
      aSeed: { size: 4, fill: (_i, o) => o.push(r(), r(), r(), r()) },
      aTarget: { size: 3, fill: (_i, o) => o.push(0, 0, 9) },
    }, { uForm: form })
    scene.add(pts.points)
    const targetAttr = pts.geometry.getAttribute('aTarget') as THREE.BufferAttribute
    let lineText = ''
    let formTarget = 0
    return {
      scene,
      camera,
      lyricAnchor: 'lower',
      bloom: { strength: 0.6, radius: 0.5, threshold: 0.12 },
      onLook(look) {
        scene.background = new THREE.Color(hex6(look.colors.background))
      },
      setLine(text) {
        lineText = text
        const t = textTargets(text, textShare, r)
        const arr = targetAttr.array as Float32Array
        arr.fill(0)
        for (let i = 0; i < arr.length / 3; i++) arr[i * 3 + 2] = 9
        // the first `textShare` motes form the text
        arr.set(t.subarray(0, textShare * 3), 0)
        targetAttr.needsUpdate = true
        form.value = 0
      },
      update(f) {
        feed(pts.uniforms, f)
        pts.uniforms.uPixelRatio.value = ctx.renderer.getPixelRatio()
        // gather during the line, dissolve near its end
        const p = f.lyric.lineProgress
        formTarget = lineText && f.lyric.word >= 0 ? (p < 0.85 ? 1 : Math.max(0, 1 - (p - 0.85) / 0.15)) : 0
        const rate = formTarget > form.value ? 1.1 : 2.5
        form.value += (formTarget - form.value) * (1 - Math.exp(-f.dt * rate))
        camera.position.x = Math.sin(f.time * 0.03) * 0.25
        camera.lookAt(0, 0, 0)
      },
      resize(w, h) {
        camera.aspect = w / h
        camera.updateProjectionMatrix()
      },
      dispose: () => disposeScene(scene),
    }
  },
}
