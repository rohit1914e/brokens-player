import * as THREE from 'three'
import { disposeScene, feed, flatCamera, rand, shaderLayer } from '../helpers'
import { FluidSim } from '../fluid'
import type { SceneDef } from '../types'
import type { ParamDef, Slot } from '../../theme/types'

const SLOTS: Slot[] = [
  {
    "role": "background",
    "label": "Background",
    "default": "#000000ff"
  },
  {
    "role": "smoke",
    "label": "Smoke",
    "default": "#f2ede6ff"
  },
  {
    "role": "light",
    "label": "Lighting",
    "default": "#d9d4ccff"
  },
  {
    "role": "glow",
    "label": "Backlight",
    "default": "#bf0a08ff"
  }
]

const PARAMS: ParamDef[] = [
  {
    "key": "speed",
    "label": "Movement speed",
    "min": 0.2,
    "max": 3,
    "step": 0.05,
    "default": 1,
    "unit": "\u00d7"
  },
  {
    "key": "opacity",
    "label": "Smoke opacity",
    "min": 0,
    "max": 2,
    "step": 0.05,
    "default": 1,
    "unit": "\u00d7"
  },
  {
    "key": "fog",
    "label": "Fog density",
    "min": 0,
    "max": 3,
    "step": 0.05,
    "default": 1,
    "unit": "\u00d7"
  },
  {
    "key": "beam",
    "label": "Light intensity",
    "min": 0,
    "max": 3,
    "step": 0.05,
    "default": 1,
    "unit": "\u00d7"
  }
]

// Real smoke: a GPU fluid simulation fed from vents along the floor, then lit
// by a hard spotlight falling from the upper left. Light scatters in the haze,
// pools on the floor, and a faint crimson backlight rims the plume.
const FRAG = /* glsl */ `
uniform sampler2D uDye;
uniform vec2 uLightPos;
uniform vec2 uLightDir;
float cone(vec2 p) {
  vec2 d = p - uLightPos;
  float along = dot(d, uLightDir);
  float across = abs(dot(d, vec2(-uLightDir.y, uLightDir.x)));
  float width = 0.05 + along * 0.32;
  return smoothstep(width, width * 0.55, across) * smoothstep(0.0, 0.15, along) * exp(-along * 0.55);
}
void main() {
  vec2 p = centered();
  float smoke = texture2D(uDye, vUv).r;
  smoke = 1.0 - exp(-smoke * 1.6 * u_p_opacity);
  float c = cone(p);
  float floorY = -0.43;
  // smoke: dark where unlit, bright where the cone cuts through it
  vec3 col = vec3(0.0);
  col += u_smoke * (u_light / 0.85) * smoke * (c * 2.4 * u_p_beam + 0.05);
  col += u_glow * smoke * smoothstep(0.1, 0.9, vUv.x) * smoothstep(0.65, 0.0, vUv.y) * 0.22; // crimson backlight
  // the beam itself, visible in the air
  col += u_light * c * 0.075 * u_p_fog * u_p_beam * (0.7 + uMid * 0.6);
  // light pooling on the floor
  float pool = exp(-pow((p.x - 0.12) * 1.7, 2.0) * 3.0) * smoothstep(floorY + 0.06, floorY - 0.01, p.y);
  col += u_light * 0.94 * pool * 0.35 * u_p_beam;
  col += mix(u_light, vec3(1.0), 0.6) * exp(-length((p - uLightPos) * vec2(1.0, 2.0)) * 18.0) * 0.9; // the lamp
  col *= vignette(vUv, 1.05);
  gl_FragColor = finish(col, 0.08);
}
`

export const smokeSilence: SceneDef = {
  id: 'smoke-silence',
  name: 'Smoke & Silence',
  category: 'Atmospheric',
  description: 'Real simulated smoke rising through a single hard spotlight. Film grain, quiet type.',
  slots: SLOTS,
  params: PARAMS,
  create(ctx) {
    const scene = new THREE.Scene()
    const q = ctx.quality
    const simH = q === 'low' ? 96 : q === 'medium' ? 128 : q === 'high' ? 160 : 224
    const dyeH = q === 'low' ? 320 : q === 'medium' ? 480 : q === 'high' ? 640 : 900
    let sim = new FluidSim(ctx.renderer, simH, dyeH, 16 / 9)
    let aspect = 16 / 9
    const dye = { value: sim.dye.read.texture as THREE.Texture }
    const layer = shaderLayer(ctx, FRAG, {
      uDye: dye,
      uLightPos: { value: new THREE.Vector2(-0.62, 0.52) },
      uLightDir: { value: new THREE.Vector2(0.62, -0.78).normalize() },
    })
    scene.add(layer.mesh)
    const r = rand(3)
    let acc = 0
    let gust = 0
    return {
      scene,
      camera: flatCamera(),
      lyricAnchor: 'center',
      bloom: { strength: 0.35, radius: 0.5, threshold: 0.35 },
      update(f) {
        feed(layer.uniforms, f)
        const dt = Math.min(f.dt, 1 / 30)
        if (dt <= 0) return
        acc += dt
        // vents along the floor; more smoke when the music swells
        const emit = 0.45 + f.signal.level * 0.6 + f.signal.bass * 0.5
        if (f.signal.beat > 0.9) gust = (r() - 0.5) * 2
        gust *= Math.exp(-dt * 1.5)
        while (acc > 1 / 30) {
          acc -= 1 / 30
          for (let i = 0; i < 3; i++) {
            const x = 0.15 + r() * 0.7
            sim.splat({
              x,
              y: 0.04 + r() * 0.04,
              dx: (r() - 0.5) * 140 + gust * 260,
              dy: 180 + r() * 220 * emit,
              color: [0.06 * emit, 0, 0],
              radius: 0.0009 + r() * 0.0012,
            })
          }
        }
        sim.step(dt)
        dye.value = sim.dye.read.texture
      },
      resize(w, h) {
        const a = w / h
        if (Math.abs(a - aspect) > 0.05) {
          aspect = a
          sim.dispose()
          sim = new FluidSim(ctx.renderer, simH, dyeH, a)
        }
      },
      dispose() {
        sim.dispose()
        disposeScene(scene)
      },
    }
  },
}
