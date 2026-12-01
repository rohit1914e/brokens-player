import * as THREE from 'three'
import { disposeScene, feed, flatCamera, shaderLayer } from '../helpers'
import { FONT_BY_ID } from '../../lib/settings'
import type { SceneDef } from '../types'
import type { ParamDef, Slot } from '../../theme/types'

const SLOTS: Slot[] = [
  {
    "role": "background",
    "label": "Background",
    "default": "#000000ff"
  },
  {
    "role": "object",
    "label": "Stone",
    "default": "#29262aff"
  },
  {
    "role": "light",
    "label": "Light sweep",
    "default": "#f20f0dff"
  },
  {
    "role": "gradientA",
    "label": "Depth",
    "default": "#330506ff"
  },
  {
    "role": "glow",
    "label": "Edges",
    "default": "#ff4033ff"
  },
  {
    "role": "ambient",
    "label": "Floor glow",
    "default": "#0d0102ff"
  }
]

const PARAMS: ParamDef[] = [
  {
    "key": "speed",
    "label": "Light sweep speed",
    "min": 0,
    "max": 3,
    "step": 0.05,
    "default": 1,
    "unit": "\u00d7"
  },
  {
    "key": "depth",
    "label": "Depth",
    "min": 0,
    "max": 2,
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
  }
]

// The sung word, set in stone: the word is rasterised into a texture, then the
// shader extrudes it with stacked offset samples, rakes a crimson light across
// its face, and reflects it in a dark floor.
const FRAG = /* glsl */ `
uniform sampler2D uWord;
uniform float uSwap;
uniform float uAspectTex;
float glyph(vec2 uv) {
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return 0.0;
  return texture2D(uWord, uv).r;
}
vec2 toTex(vec2 p) {
  float w = 1.55;
  return vec2(p.x / w + 0.5, (p.y - 0.06) / (w / uAspectTex) + 0.5);
}
void main() {
  vec2 p = centered();
  vec3 col = vec3(0.0);
  float horizon = -0.2;
  vec2 q = p;
  bool refl = p.y < horizon;
  if (refl) q.y = 2.0 * horizon - p.y + 0.012 * sin(p.y * 120.0 + uTime);
  float appear = smoothstep(0.0, 1.0, uSwap);
  // depth: stack offset copies toward a vanishing point (extrusion)
  float depth = 0.0;
  for (int i = 1; i <= 14; i++) {
    float k = float(i) / 14.0;
    vec2 off = vec2(0.010, -0.014) * k * 1.4 * u_p_depth;
    depth = max(depth, glyph(toTex((q - off) * (1.0 + k * 0.02))) * (1.0 - k * 0.6));
  }
  float face = glyph(toTex(q));
  float sweep = exp(-pow((q.x - (fract(uTime * 0.045) * 3.0 - 1.5)) * 2.2, 2.0));
  vec3 side = u_gradientA * depth * (1.0 - face);
  vec3 faceCol = u_object + u_light * sweep * (0.9 + uBass * 0.8 + uBeat * 0.4);
  faceCol += mix(u_light, vec3(1.0), 0.75) * pow(sweep, 8.0) * 0.4;
  col = side + faceCol * face;
  col *= appear;
  // edge highlight
  float edge = clamp(face - glyph(toTex(q + vec2(0.003, -0.003))), 0.0, 1.0);
  col += u_glow * edge * 0.6 * appear;
  if (refl) col *= 0.22 * smoothstep(-0.55, horizon, p.y);
  // floor and haze
  col += u_ambient * exp(-abs(p.y - horizon) * 18.0) * (0.6 + uLevel);
  col += vec3(0.02, 0.0, 0.003) * smoothstep(0.6, -0.4, p.y);
  col *= vignette(vUv, 1.0);
  gl_FragColor = finish(col * 1.4 * u_p_brightness, 0.05);
}
`

export const monolith: SceneDef = {
  id: 'monolith',
  name: 'Monolith',
  category: 'Typography',
  description: 'Each sung word set as a monument, raked by crimson light and mirrored in a black floor.',
  slots: SLOTS,
  params: PARAMS,
  create(ctx) {
    const scene = new THREE.Scene()
    const W = 2048
    const H = 512
    const canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = H
    const g = canvas.getContext('2d')!
    const tex = new THREE.CanvasTexture(canvas)
    tex.minFilter = THREE.LinearFilter
    tex.generateMipmaps = false
    const swap = { value: 0 }
    const layer = shaderLayer(ctx, FRAG, { uWord: { value: tex }, uSwap: swap, uAspectTex: { value: W / H } })
    scene.add(layer.mesh)
    let words: string[] = []
    let shown = ''
    let fontStack = '"Bricolage Grotesque Variable", "Segoe UI", sans-serif'
    let fontWeight = 800
    const draw = (word: string) => {
      g.fillStyle = '#000'
      g.fillRect(0, 0, W, H)
      let size = 400
      const font = (s: number) => `${fontWeight} ${s}px ${fontStack}`
      g.font = font(size)
      const text = word.replace(/[,.!?;:"]+$/g, '').toUpperCase()
      while (g.measureText(text).width > W * 0.92 && size > 80) g.font = font((size -= 12))
      g.fillStyle = '#fff'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText(text, W / 2, H / 2 + size * 0.04)
      tex.needsUpdate = true
    }
    draw('')
    return {
      scene,
      camera: flatCamera(),
      lyricAnchor: 'lower',
      bloom: { strength: 0.45, radius: 0.5, threshold: 0.22 },
      onLook(look) {
        // Typography from the user's look: the monolith is set in their font.
        const f = FONT_BY_ID[look.type.font]
        const next = `${f.stack}`
        const w = Math.max(600, look.type.weight + 200)
        if (next !== fontStack || w !== fontWeight) {
          fontStack = next
          fontWeight = w
          draw(shown)
        }
      },
      setLine(text) {
        words = text.split(/\s+/).filter(Boolean)
      },
      update(f) {
        feed(layer.uniforms, f)
        const w = words[Math.max(0, f.lyric.word)] ?? ''
        const target = f.lyric.word >= 0 ? w : words[0] ?? ''
        if (target !== shown) {
          shown = target
          draw(target)
          swap.value = 0
        }
        swap.value = Math.min(1, swap.value + f.dt * (f.reduceMotion ? 10 : 4))
      },
      resize() {},
      dispose() {
        tex.dispose()
        disposeScene(scene)
      },
    }
  },
}
