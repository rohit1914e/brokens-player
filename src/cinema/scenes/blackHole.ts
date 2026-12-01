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
    "role": "glow",
    "label": "Accretion disk",
    "default": "#8c0505ff"
  },
  {
    "role": "light",
    "label": "Hot inner disk",
    "default": "#ff591aff"
  },
  {
    "role": "star",
    "label": "Stars",
    "default": "#ffe6d9ff"
  },
  {
    "role": "nebula",
    "label": "Space dust",
    "default": "#140103ff"
  }
]

const PARAMS: ParamDef[] = [
  {
    "key": "speed",
    "label": "Spin speed",
    "min": 0,
    "max": 3,
    "step": 0.05,
    "default": 1,
    "unit": "\u00d7"
  },
  {
    "key": "brightness",
    "label": "Disk brightness",
    "min": 0,
    "max": 2.5,
    "step": 0.05,
    "default": 1,
    "unit": "\u00d7"
  },
  {
    "key": "stars",
    "label": "Stars",
    "min": 0,
    "max": 2,
    "step": 0.05,
    "default": 1,
    "unit": "\u00d7"
  }
]

// Each pixel's ray is marched and bent toward the hole with an acceleration of
// 1.5*h^2/r^5 (the usual Schwarzschild photon approximation). Crossings of the
// disk plane sample a rotating, turbulent accretion disk with Doppler beaming,
// so the far side of the disk is lensed up over the shadow.
const FRAG = /* glsl */ `
vec3 starfield(vec3 d) {
  vec3 col = vec3(0.0);
  for (int i = 0; i < 2; i++) {
    float sc = i == 0 ? 120.0 : 260.0;
    vec3 g = d * sc;
    vec3 id = floor(g);
    vec3 f = fract(g) - 0.5;
    float h = hash12(id.xy + id.z * 13.7);
    float s = step(0.965, h) * smoothstep(0.12, 0.0, length(f)) * (h - 0.965) * 30.0;
    col += u_star * u_p_stars * s * (i == 0 ? 1.0 : 0.5);
  }
  float neb = fbm3(d * 2.5, 3);
  col += u_nebula * smoothstep(0.1, 0.8, neb);
  return col;
}
vec3 disk(vec3 p, float r) {
  float a = atan(p.z, p.x);
  float speed = 1.2 / pow(r, 1.5);
  float swirl = a + uTime * speed * 0.35;
  float n = fbm3(vec3(cos(swirl) * r * 2.2, sin(swirl) * r * 2.2, r * 3.0 - uTime * 0.05), 4);
  float rings = 0.6 + 0.4 * sin(r * 26.0 + n * 6.0);
  float inner = 1.6, outer = 5.5;
  float body = smoothstep(inner, inner + 0.25, r) * smoothstep(outer, outer - 2.2, r);
  float heat = pow(inner / r, 1.6);
  float dens = body * (0.45 + 0.75 * n) * rings;
  // Doppler beaming: the side moving toward the camera is brighter.
  float dop = 1.0 + 0.65 * sin(a + 1.2);
  vec3 c = mix(u_glow, u_light, clamp(heat * 1.2, 0.0, 1.0));
  c = mix(c, mix(u_light, vec3(1.0), 0.75), pow(clamp(heat, 0.0, 1.0), 4.0));
  return c * dens * heat * dop * (1.4 + uBass * 1.2 + uBeat * 0.5) * u_p_brightness;
}
void main() {
  vec2 p = centered();
  float tilt = 0.12 + 0.02 * sin(uTime * 0.03);
  vec3 ro = vec3(0.0, 1.6 + tilt * 6.0, -15.0);
  vec3 fw = normalize(-ro);
  vec3 rt = normalize(cross(vec3(0.0, 1.0, 0.0), fw));
  vec3 up = cross(fw, rt);
  vec3 rd = normalize(fw * 1.6 + rt * p.x + up * p.y);
  vec3 pos = ro;
  vec3 vel = rd;
  vec3 h = cross(pos, vel);
  float h2 = dot(h, h);
  vec3 col = vec3(0.0);
  float alpha = 1.0;
  // Skip the empty space between camera and hole, then take steps that shrink near it.
  float tEnter = max(0.0, -dot(ro, rd) - 9.0);
  pos = ro + rd * tEnter;
  h = cross(pos, vel);
  h2 = dot(h, h);
  for (int i = 0; i < 200; i++) {
    if (float(i) >= 70.0 + uSteps * 3.0) break;
    float r2 = dot(pos, pos);
    if (r2 < 1.0) { alpha = 0.0; break; } // event horizon (r_s = 1)
    float dt = clamp(0.06 * sqrt(r2), 0.03, 0.5);
    vec3 acc = -1.5 * h2 * pos / pow(r2, 2.5);
    vec3 prev = pos;
    vel += acc * dt;
    pos += vel * dt;
    if (prev.y * pos.y < 0.0) {
      vec3 hit = mix(prev, pos, prev.y / (prev.y - pos.y));
      float r = length(hit.xz);
      vec3 dc = disk(hit, r);
      col += dc * alpha;
      alpha *= 1.0 - clamp(length(dc) * 0.35, 0.0, 0.85);
    }
    if (r2 > 900.0) break;
  }
  if (alpha > 0.0) col += starfield(normalize(vel)) * alpha;
  // photon ring glow just outside the shadow
  col *= vignette(vUv, 0.95);
  gl_FragColor = finish(col * 0.9, 0.03);
}
`

export const blackHole: SceneDef = {
  id: 'black-hole',
  name: 'Black Hole',
  category: 'Cosmic',
  description: 'Light bends around a dark gravitational well. The accretion ring turns slowly.',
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
      renderScale: 0.7,
      bloom: { strength: 0.55, radius: 0.6, threshold: 0.16 },
      update: (f) => feed(layer.uniforms, f),
      resize() {},
      dispose: () => disposeScene(scene),
    }
  },
}
