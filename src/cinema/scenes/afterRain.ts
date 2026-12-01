import * as THREE from 'three'
import { disposeScene, feed, flatCamera, rand, shaderLayer } from '../helpers'
import type { SceneDef } from '../types'
import type { ParamDef, Slot } from '../../theme/types'

const SLOTS: Slot[] = [
  {
    "role": "background",
    "label": "Background",
    "default": "#000000ff"
  },
  {
    "role": "cloud",
    "label": "Clouds",
    "default": "#333437ff"
  },
  {
    "role": "glow",
    "label": "Lightning",
    "default": "#ff0f0dff"
  },
  {
    "role": "smoke",
    "label": "Rain",
    "default": "#8c8f99ff"
  },
  {
    "role": "ambient",
    "label": "Underglow",
    "default": "#0d0102ff"
  }
]

const PARAMS: ParamDef[] = [
  {
    "key": "speed",
    "label": "Cloud movement",
    "min": 0,
    "max": 3,
    "step": 0.05,
    "default": 1,
    "unit": "\u00d7"
  },
  {
    "key": "rain",
    "label": "Rain",
    "min": 0,
    "max": 2,
    "step": 0.05,
    "default": 1,
    "unit": "\u00d7"
  },
  {
    "key": "lightning",
    "label": "Lightning frequency",
    "min": 0,
    "max": 3,
    "step": 0.05,
    "default": 1,
    "unit": "\u00d7"
  },
  {
    "key": "clouds",
    "label": "Cloud brightness",
    "min": 0,
    "max": 2,
    "step": 0.05,
    "default": 1,
    "unit": "\u00d7"
  }
]

// Storm: two layers of shaded cloud, three parallax layers of slanted rain, and
// a jagged crimson bolt (with a branch) that lights the clouds from inside.
const FRAG = /* glsl */ `
uniform float uFlash;
uniform float uBoltX;
uniform float uBoltSeed;
float cloudLayer(vec2 p, float t, float sc) {
  vec2 q = p * sc + vec2(t, t * 0.2);
  vec2 w = vec2(fbm2(q * 0.6 + 3.1, 3), fbm2(q * 0.6 - 1.7, 3));
  return fbm2(q + w * 0.7, 5);
}
float boltPath(float y, float seed) {
  float x = 0.0, a = 0.18;
  for (int i = 0; i < 5; i++) {
    x += (vnoise(vec2(y * 7.0 * pow(2.0, float(i)), seed + float(i) * 3.7)) - 0.5) * a;
    a *= 0.55;
  }
  return x;
}
float rain(vec2 uv, float scale, float speed, float seed) {
  uv.x += uv.y * 0.18; // slant
  vec2 g = uv * vec2(scale, scale * 0.12);
  vec2 id = floor(g);
  float h = hash12(id + seed);
  g.y += uTime * speed * (0.8 + h * 0.4) + h * 10.0;
  vec2 f = fract(g);
  float streak = smoothstep(0.08, 0.0, abs(f.x - 0.5 - (h - 0.5) * 0.6)) * smoothstep(0.0, 0.55, f.y) * smoothstep(1.0, 0.75, f.y);
  return streak * step(0.55, h);
}
void main() {
  vec2 p = centered();
  float t = uTime * 0.012;
  float c1 = cloudLayer(p + vec2(0.0, -0.15), t, 1.1);
  float c2 = cloudLayer(p * 1.3 + vec2(4.0, 0.0), t * 1.6, 1.6);
  float dens = smoothstep(0.2, 0.75, c1 * 0.7 + c2 * 0.45) * smoothstep(-0.7, 0.35, p.y);
  // fake top lighting: brighter where density falls off upward
  float lit = clamp((cloudLayer(p + vec2(0.0, -0.11), t, 1.1) - c1) * 7.0 + 0.35, 0.0, 1.0);
  vec3 cloud = mix(u_cloud * 0.1, u_cloud, lit) * (0.15 + dens * 0.95) * u_p_clouds;
  cloud += u_ambient * dens * smoothstep(0.2, -0.4, p.y); // a distant red city glow under the base
  // lightning
  float y = p.y;
  float bx = uBoltX + boltPath(y, uBoltSeed);
  float endY = -0.18;
  float onBolt = step(endY, y) * step(y, 0.55);
  float d = abs(p.x - bx);
  float branchY = 0.12;
  float bb = uBoltX + boltPath(branchY, uBoltSeed) + (branchY - y) * 0.45 + boltPath(y, uBoltSeed + 9.0) * 0.6;
  float db = abs(p.x - bb) + step(branchY, y) * 9.0 + step(y, -0.05) * 9.0;
  float bolt = (exp(-d * 900.0) * 1.6 + exp(-d * 90.0) * 0.35) * onBolt + (exp(-db * 1100.0) + exp(-db * 120.0) * 0.2) * 0.8;
  float flash = uFlash;
  vec3 col = cloud * (1.0 + uLevel * 0.25);
  col += u_glow * bolt * flash * 1.8;
  col += mix(u_glow, vec3(1.0), 0.75) * exp(-d * 2500.0) * onBolt * flash;
  // clouds glow red around the strike
  float near = exp(-length(vec2(p.x - uBoltX, (p.y - 0.25) * 1.3)) * 2.6);
  col += u_glow * 0.7 * dens * near * flash * 1.6;
  col += u_glow * 0.25 * flash * 0.12 * smoothstep(0.5, -0.2, abs(p.x - uBoltX));
  // rain
  float r = rain(vUv * vec2(uRes.x / uRes.y, 1.0), 90.0, 2.6, 1.0) * 0.5 + rain(vUv * vec2(uRes.x / uRes.y, 1.0), 160.0, 3.4, 7.0) * 0.32 + rain(vUv * vec2(uRes.x / uRes.y, 1.0), 260.0, 4.2, 13.0) * 0.2;
  col += u_smoke * r * u_p_rain * (0.3 + flash * 0.6 + uTreble * 0.15);
  // wet ground sheen
  col += u_smoke * 0.11 * smoothstep(-0.32, -0.5, p.y) * (0.3 + flash * 2.0) * (0.6 + 0.4 * vnoise(vec2(p.x * 40.0, uTime * 3.0)));
  col *= vignette(vUv, 1.05);
  gl_FragColor = finish(col * 1.3, 0.05);
}
`

export const afterRain: SceneDef = {
  id: 'after-rain',
  name: 'After the Rain',
  category: 'Atmospheric',
  description: 'Storm clouds and falling rain. Now and then, far off, red lightning.',
  slots: SLOTS,
  params: PARAMS,
  create(ctx) {
    const scene = new THREE.Scene()
    const flash = { value: 0 }
    const boltX = { value: 0.2 }
    const seed = { value: 1 }
    const layer = shaderLayer(ctx, FRAG, { uFlash: flash, uBoltX: boltX, uBoltSeed: seed })
    scene.add(layer.mesh)
    const r = rand(9)
    let next = 4
    let strikeAt = -10
    return {
      scene,
      camera: flatCamera(),
      lyricAnchor: 'lower',
      renderScale: 0.85,
      bloom: { strength: 0.5, radius: 0.5, threshold: 0.2 },
      update(f) {
        feed(layer.uniforms, f)
        // Rare, distant strikes. A strong detected beat can bring the next one forward a little.
        if (!f.reduceMotion && (f.params.lightning ?? 1) > 0.02 && (f.time > next || (f.signal.source === 'audio' && f.signal.beat > 0.95 && f.time > next - 4))) {
          strikeAt = f.time
          next = f.time + (7 + r() * 9) / Math.max(0.05, f.params.lightning ?? 1)
          boltX.value = (r() - 0.5) * 1.3
          seed.value = r() * 100
        }
        const e = f.time - strikeAt
        // double flicker, then a slow fade
        flash.value = e < 0 ? 0 : e < 0.08 ? 1 : e < 0.16 ? 0.25 : e < 0.24 ? 0.85 : Math.exp(-(e - 0.24) * 6) * 0.85
      },
      resize() {},
      dispose: () => disposeScene(scene),
    }
  },
}
