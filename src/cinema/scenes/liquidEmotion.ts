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
    "role": "fluid",
    "label": "Reflections",
    "default": "#ff0a08ff"
  },
  {
    "role": "object",
    "label": "Metal",
    "default": "#050405ff"
  },
  {
    "role": "light",
    "label": "Key light",
    "default": "#fff2ebff"
  },
  {
    "role": "glow",
    "label": "Rim",
    "default": "#e60d0aff"
  },
  {
    "role": "gradientA",
    "label": "Backdrop",
    "default": "#030101ff"
  }
]

const PARAMS: ParamDef[] = [
  {
    "key": "speed",
    "label": "Flow speed",
    "min": 0,
    "max": 3,
    "step": 0.05,
    "default": 1,
    "unit": "\u00d7"
  },
  {
    "key": "reflect",
    "label": "Reflectivity",
    "min": 0,
    "max": 2,
    "step": 0.05,
    "default": 1,
    "unit": "\u00d7"
  },
  {
    "key": "rim",
    "label": "Rim light",
    "min": 0,
    "max": 2,
    "step": 0.05,
    "default": 1,
    "unit": "\u00d7"
  }
]

// Sphere-traced liquid metal: a twisted torus and drifting blobs merged with a
// polynomial smooth-min, normals by finite differences, and reflections of a
// procedural dark studio lit by crimson softboxes, weighted by Fresnel.
const FRAG = /* glsl */ `
float smin(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float sdTorus(vec3 p, vec2 t) { vec2 q = vec2(length(p.xz) - t.x, p.y); return length(q) - t.y; }
float map(vec3 p) {
  float t = uTime * 0.18;
  vec3 q = p;
  q.xz *= rot(t * 0.6);
  q.xy *= rot(0.55 + 0.25 * sin(t * 0.7));
  // twist the torus along its ring so it folds like poured metal
  float ang = atan(q.z, q.x);
  q.y += 0.18 * sin(ang * 3.0 + t * 2.0);
  float d = sdTorus(q, vec2(1.05, 0.26 + 0.05 * sin(ang * 2.0 - t * 1.5)));
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    vec3 c = vec3(sin(t * (0.7 + fi * 0.13) + fi * 2.1) * 1.3, cos(t * (0.5 + fi * 0.11) + fi) * 0.8, sin(t * 0.4 + fi * 1.7) * 0.9);
    d = smin(d, length(p - c) - (0.24 + 0.05 * fi + uBass * 0.06), 0.55);
  }
  d += 0.012 * snoise(p * 3.0 + t); // surface ripple
  return d;
}
vec3 normalAt(vec3 p) {
  vec2 e = vec2(0.0015, 0.0);
  return normalize(vec3(map(p + e.xyy) - map(p - e.xyy), map(p + e.yxy) - map(p - e.yxy), map(p + e.yyx) - map(p - e.yyx)));
}
// Dark studio: black walls, crimson strip lights, one cool white key.
vec3 env(vec3 d) {
  vec3 c = vec3(0.004);
  float strip1 = smoothstep(0.92, 0.985, d.y * 0.25 + abs(sin(atan(d.z, d.x) * 2.0 + uTime * 0.05)) * 0.75);
  c += u_fluid * strip1 * (1.2 + uMid);
  c += u_fluid * 0.85 * smoothstep(0.55, 0.95, -d.y) * 0.35;
  c += u_light * pow(max(dot(d, normalize(vec3(-0.6, 0.7, -0.4))), 0.0), 60.0) * 3.0;
  c += u_fluid * 0.7 * pow(max(dot(d, normalize(vec3(0.8, 0.1, 0.5))), 0.0), 18.0) * (1.5 + uBeat);
  return c;
}
void main() {
  vec2 p = centered();
  vec3 ro = vec3(0.0, 0.0, -4.2);
  vec3 rd = normalize(vec3(p, 1.45));
  float t = 0.0;
  float hit = -1.0;
  for (int i = 0; i < 96; i++) {
    if (float(i) >= uSteps * 2.4) break;
    float d = map(ro + rd * t);
    if (d < 0.0015) { hit = t; break; }
    t += d * 0.85;
    if (t > 9.0) break;
  }
  vec3 col = vec3(0.0);
  if (hit > 0.0) {
    vec3 pos = ro + rd * hit;
    vec3 n = normalAt(pos);
    vec3 refl = reflect(rd, n);
    float fres = 0.08 + 0.92 * pow(1.0 - max(dot(-rd, n), 0.0), 4.0);
    vec3 base = u_object; // dark chrome
    col = base + env(refl) * mix(0.35, 1.0, fres) * u_p_reflect;
    col += u_glow * u_p_rim * pow(1.0 - max(dot(-rd, n), 0.0), 3.0) * 0.25; // rim
  } else {
    col = u_gradientA * smoothstep(1.2, 0.0, length(p));
  }
  col *= vignette(vUv, 1.0);
  gl_FragColor = finish(col, 0.03);
}
`

export const liquidEmotion: SceneDef = {
  id: 'liquid-emotion',
  name: 'Liquid Emotion',
  category: 'Abstract',
  description: 'Slow liquid metal folding into itself, dark chrome holding crimson reflections.',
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
      renderScale: 0.8,
      bloom: { strength: 0.4, radius: 0.45, threshold: 0.25 },
      update: (f) => feed(layer.uniforms, f),
      resize() {},
      dispose: () => disposeScene(scene),
    }
  },
}
