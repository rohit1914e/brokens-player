import * as THREE from 'three'
import { disposeScene, feed, flatCamera, shaderLayer } from '../helpers'
import type { SceneDef } from '../types'
import type { ParamDef, Slot } from '../../theme/types'

const SLOTS: Slot[] = [
  {
    "role": "background",
    "label": "Background",
    "default": "#000000ff"
  },
  {
    "role": "wave",
    "label": "Waves",
    "default": "#d90810ff"
  },
  {
    "role": "gradientA",
    "label": "Deep waves",
    "default": "#73030aff"
  },
  {
    "role": "light",
    "label": "Crests",
    "default": "#ffbfb3ff"
  },
  {
    "role": "glow",
    "label": "Haze",
    "default": "#400305ff"
  }
]

const PARAMS: ParamDef[] = [
  {
    "key": "speed",
    "label": "Wave speed",
    "min": 0,
    "max": 3,
    "step": 0.05,
    "default": 1,
    "unit": "\u00d7"
  },
  {
    "key": "height",
    "label": "Wave height",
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
  },
  {
    "key": "reflection",
    "label": "Reflection",
    "min": 0,
    "max": 1.5,
    "step": 0.05,
    "default": 1,
    "unit": "\u00d7"
  }
]

// Bands of red light rolling like slow tides above a black sea, with a
// rippled mirror reflection below the horizon.
const FRAG = /* glsl */ `
float tide(vec2 p, float i) {
  float t = uTime * (0.05 + i * 0.012);
  float y = 0.05 + i * 0.075
          + u_p_height * 0.06 * sin(p.x * (1.3 + i * 0.35) + t * 3.0 + i * 1.7)
          + u_p_height * 0.035 * sin(p.x * (3.1 - i * 0.2) - t * 4.0 + i)
          + 0.05 * (fbm2(vec2(p.x * 0.9 + t, i * 3.3), 3) - 0.5);
  float d = abs(p.y - y);
  float thick = 0.006 + 0.004 * i;
  return exp(-d / thick) * 0.9 + exp(-d * 9.0) * 0.12;
}
vec3 sky(vec2 p) {
  vec3 col = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float w = tide(p, fi);
    float shimmer = 0.75 + 0.25 * sin(p.x * 18.0 + uTime * (0.6 + fi * 0.2) + fi * 4.0);
    vec3 c = mix(u_wave, u_gradientA, fi / 5.0) * u_p_brightness;
    col += c * w * shimmer * (1.0 - fi * 0.11) * (0.9 + uMid * 0.7 + uBeat * 0.25 * step(fi, 1.0));
    col += u_light * pow(w, 6.0) * 0.5 * step(fi, 1.5);
  }
  // glow hanging over the water
  col += u_glow * exp(-abs(p.y - 0.1) * 4.0) * (0.25 + uBass * 0.4);
  return col;
}
void main() {
  vec2 p = centered();
  float horizon = -0.06;
  vec3 col;
  if (p.y > horizon) {
    col = sky(p);
  } else {
    float depth = horizon - p.y;
    vec2 rp = vec2(p.x + 0.012 * sin(p.y * 90.0 + uTime * 1.3) * (0.3 + depth * 3.0), horizon + depth * 1.15);
    rp.x += (vnoise(vec2(p.x * 6.0, p.y * 60.0 - uTime * 0.6)) - 0.5) * depth * 0.25;
    col = sky(rp) * (0.42 - depth * 0.55) * u_p_reflection;
    col *= 0.75 + 0.25 * vnoise(vec2(p.x * 90.0, p.y * 300.0 + uTime));
  }
  col += u_wave * 0.7 * exp(-abs(p.y - horizon) * 140.0) * 0.18;
  col *= vignette(vUv, 0.95);
  gl_FragColor = finish(max(col, 0.0), 0.035);
}
`

export const redTides: SceneDef = {
  id: 'red-tides',
  name: 'Red Tides',
  category: 'Abstract',
  description: 'Slow waves of red light over black water, mirrored where they meet it.',
  slots: SLOTS,
  params: PARAMS,
  create(ctx) {
    const scene = new THREE.Scene()
    const layer = shaderLayer(ctx, FRAG)
    scene.add(layer.mesh)
    return {
      scene,
      camera: flatCamera(),
      lyricAnchor: 'lower',
      bloom: { strength: 0.55, radius: 0.5, threshold: 0.18 },
      update: (f) => feed(layer.uniforms, f),
      resize() {},
      dispose: () => disposeScene(scene),
    }
  },
}
