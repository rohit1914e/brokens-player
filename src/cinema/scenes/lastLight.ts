import * as THREE from 'three'
import { disposeScene, feed, gpuPoints, particleCount, rand, shaderLayer } from '../helpers'
import type { SceneDef } from '../types'
import type { ParamDef, Slot } from '../../theme/types'

const SLOTS: Slot[] = [
  {
    "role": "background",
    "label": "Background",
    "default": "#000000ff"
  },
  {
    "role": "light",
    "label": "Sun",
    "default": "#ff8c52ff"
  },
  {
    "role": "glow",
    "label": "Sky glow",
    "default": "#f21f0dff"
  },
  {
    "role": "gradientA",
    "label": "Horizon",
    "default": "#1c0505ff"
  },
  {
    "role": "gradientB",
    "label": "Upper sky",
    "default": "#020101ff"
  },
  {
    "role": "particle",
    "label": "Dust",
    "default": "#ff5933ff"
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
    "key": "sun",
    "label": "Sun height",
    "min": -0.1,
    "max": 0.25,
    "step": 0.01,
    "default": 0
  },
  {
    "key": "haze",
    "label": "Haze",
    "min": 0,
    "max": 2,
    "step": 0.05,
    "default": 1,
    "unit": "\u00d7"
  },
  {
    "key": "grain",
    "label": "Film grain",
    "min": 0,
    "max": 2,
    "step": 0.05,
    "default": 1,
    "advanced": true,
    "unit": "\u00d7"
  },
  {
    "key": "letterbox",
    "label": "Letterbox",
    "min": 0,
    "max": 1,
    "step": 1,
    "default": 1,
    "advanced": true
  }
]

// A low red sun on a dark horizon: scattering glow, an anamorphic streak,
// layered ridges in haze, letterbox bars, film grain, and dust motes that only
// catch the light when they drift in front of the sun.
const FRAG = /* glsl */ `
float ridge(float x, float seed, float amp) { return (fbm2(vec2(x * 1.6 + seed, seed), 5) - 0.5) * amp; }
void main() {
  vec2 p = centered();
  vec2 sun = vec2(0.18 + 0.03 * sin(uTime * 0.01), u_p_sun + 0.012 * sin(uTime * 0.02));
  float d = length(p - sun);
  float horizon = -0.08;
  vec3 col = mix(u_gradientA, u_gradientB, smoothstep(-0.1, 0.45, p.y));
  float glow = 1.0 + uBass * 0.6 + uBeat * 0.2;
  col += u_glow * exp(-d * 4.0) * 0.9 * glow;   // mie-like halo
  col += u_glow * 0.63 * exp(-abs(p.y - horizon) * 9.0) * 0.35 * u_p_haze; // horizon haze
  col += u_light * smoothstep(0.052, 0.045, d) * 2.2;      // the disc
  col += mix(u_glow, u_light, 0.4) * exp(-abs(p.y - sun.y) * 260.0) * exp(-abs(p.x - sun.x) * 1.8) * 0.5; // anamorphic streak
  // three ridges, nearest darkest
  float r1 = horizon + ridge(p.x, 1.0, 0.06) - 0.005;
  float r2 = horizon - 0.06 + ridge(p.x, 4.0, 0.1);
  float r3 = horizon - 0.17 + ridge(p.x * 0.8, 9.0, 0.14);
  vec3 haze = u_gradientA * 0.82 * u_p_haze;
  col = mix(col, haze * 0.9 + col * 0.15, smoothstep(r1 + 0.002, r1 - 0.002, p.y));
  col = mix(col, haze * 0.45, smoothstep(r2 + 0.002, r2 - 0.002, p.y));
  col = mix(col, vec3(0.006, 0.004, 0.005), smoothstep(r3 + 0.002, r3 - 0.002, p.y));
  // god rays: sample along the ray toward the sun through the ridge mask (cheap)
  float rays = 0.0;
  vec2 dir = (sun - p) / 18.0;
  vec2 q = p;
  for (int i = 0; i < 18; i++) {
    q += dir;
    float occ = step(horizon + ridge(q.x, 1.0, 0.06) - 0.005, q.y);
    rays += occ * exp(-length(q - sun) * 4.0);
  }
  col += u_glow * 0.85 * rays / 18.0 * 0.35 * glow * smoothstep(0.0, 0.25, p.y - horizon + 0.25);
  // letterbox
  float bars = mix(1.0, step(0.115, vUv.y) * step(vUv.y, 0.885), u_p_letterbox);
  col *= bars;
  col *= vignette(vUv, 1.0);
  gl_FragColor = finish(col, (0.09 * bars + 0.02) * u_p_grain);
}
`

const DUST = /* glsl */ `
attribute vec4 aSeed;
uniform vec2 uSun;
void main() {
  vec3 p = (aSeed.xyz - 0.5) * vec3(7.0, 3.6, 3.0);
  p.x += mod(uTime * (0.02 + aSeed.w * 0.04) + aSeed.x * 7.0, 7.0) - aSeed.x * 7.0;
  p.y += sin(uTime * 0.2 + aSeed.w * 20.0) * 0.08;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  vec2 ndc = gl_Position.xy / gl_Position.w;
  float lit = exp(-length((ndc - uSun) * vec2(1.8, 3.0)) * 2.2);
  gl_PointSize = psize(1.8 + aSeed.w * 3.0, mv.z);
  vAlpha = (0.05 + lit * 0.95) * (0.4 + 0.6 * aSeed.w);
  vColor = mix(u_particle, mix(u_light, vec3(1.0), 0.5), lit);
}
`

export const lastLight: SceneDef = {
  id: 'last-light',
  name: 'Last Light',
  category: 'Cinematic',
  description: 'The sun going down behind dark ridges, red haze, dust catching the last of it.',
  slots: SLOTS,
  params: PARAMS,
  create(ctx) {
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.05, 50)
    camera.position.set(0, 0, 4)
    const layer = shaderLayer(ctx, FRAG)
    scene.add(layer.mesh)
    const r = rand(13)
    const sun = { value: new THREE.Vector2(0.2, -0.14) }
    const dust = gpuPoints(ctx, particleCount(ctx, 1400), DUST, { aSeed: { size: 4, fill: (_i, o) => o.push(r(), r(), r(), r()) } }, { uSun: sun })
    scene.add(dust.points)
    let aspect = 16 / 9
    return {
      scene,
      camera,
      lyricAnchor: 'upper',
      bloom: { strength: 0.5, radius: 0.6, threshold: 0.2 },
      update(f) {
        feed(layer.uniforms, f)
        feed(dust.uniforms, f)
        dust.uniforms.uPixelRatio.value = ctx.renderer.getPixelRatio()
        // the sun's position in clip space, to light the motes in front of it
        sun.value.set(((0.18 + 0.03 * Math.sin(f.time * 0.01)) * 2) / aspect, (f.params.sun ?? 0) * 2)
      },
      resize(w, h) {
        aspect = w / h
        camera.aspect = aspect
        camera.updateProjectionMatrix()
      },
      dispose: () => disposeScene(scene),
    }
  },
}
