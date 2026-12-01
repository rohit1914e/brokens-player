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
    "role": "nebula",
    "label": "Nebula primary",
    "default": "#6b0508ff"
  },
  {
    "role": "gradientA",
    "label": "Nebula secondary",
    "default": "#f2170fff"
  },
  {
    "role": "star",
    "label": "Stars",
    "default": "#f2e6ffff"
  },
  {
    "role": "particle",
    "label": "Particles",
    "default": "#ff402eff"
  },
  {
    "role": "ambient",
    "label": "Dust haze",
    "default": "#050405ff"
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
    "key": "rotation",
    "label": "Rotation speed",
    "min": 0,
    "max": 5,
    "step": 0.1,
    "default": 1,
    "unit": "\u00d7"
  },
  {
    "key": "brightness",
    "label": "Glow",
    "min": 0,
    "max": 2,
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
  },
  {
    "key": "particles",
    "label": "Particle density",
    "min": 0,
    "max": 2,
    "step": 0.05,
    "default": 1,
    "unit": "\u00d7"
  }
]

// A diagonal lane of cosmic dust: domain-warped fbm for the glowing gas,
// a second darker field for absorbing dust lanes, a starfield, and real 3D
// dust particles drifting past the camera.
const FRAG = /* glsl */ `
vec2 rot(vec2 p, float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c) * p; }
float stars(vec2 uv, float scale, float thresh) {
  vec2 g = uv * scale;
  vec2 id = floor(g);
  vec2 f = fract(g) - 0.5;
  vec2 o = hash22(id) - 0.5;
  float h = hash12(id + 7.1);
  float d = length(f - o * 0.8);
  float tw = 0.65 + 0.35 * sin(uTime * (1.0 + h * 3.0) + h * 40.0);
  return step(thresh, h) * smoothstep(0.06, 0.0, d) * tw * (h - thresh) / (1.0 - thresh);
}
void main() {
  vec2 p = centered();
  vec2 q = rot(p, uTime * 0.006 * u_p_rotation - 0.6);
  // Domain warp: the gas folds into itself.
  vec2 w = vec2(fbm2(q * 2.0 + vec2(0.0, uTime * 0.02), 5), fbm2(q * 2.0 + vec2(5.2, 1.3 - uTime * 0.015), 5));
  float gas = fbm2(q * 2.6 + w * 1.8 + uTime * 0.01, 6);
  float lane = exp(-pow(q.y * 2.4 + (w.x - 0.5) * 0.9, 2.0));
  float dust = smoothstep(0.35, 0.75, fbm2(q * 5.0 + w * 2.5 + 3.0, 5));
  float d = lane * smoothstep(0.32, 0.85, gas);
  float fil = pow(max(d - 0.25, 0.0), 2.2) * 3.0; // thin hot filaments
  vec3 col = vec3(0.0);
  col += u_nebula * d * (0.8 + uMid * 0.6);
  col += u_gradientA * fil * 0.65 * (0.9 + uBass * 0.8 + uBeat * 0.35);
  col += mix(u_gradientA, vec3(1.0), 0.65) * pow(fil, 2.5) * 0.12;
  col *= 1.0 - dust * 0.85 * lane; // dark lanes eat the glow
  col += u_ambient * lane * (1.0 - dust); // faint charcoal haze
  float st = stars(p + 3.0, 60.0, 0.82) + stars(p - 7.0, 140.0, 0.9) * 0.6;
  col += u_star * u_p_stars * st * (1.0 - d * 0.8) * (0.7 + uTreble);
  col *= vignette(vUv, 1.0);
  gl_FragColor = finish(col * 0.85 * u_p_brightness, 0.035);
}
`

const DUST = /* glsl */ `
attribute vec4 aSeed;
void main() {
  vec3 p = (aSeed.xyz - 0.5) * vec3(8.0, 5.0, 10.0);
  p.z = mod(p.z + uTime * (0.18 + aSeed.w * 0.25), 10.0) - 7.0; // drift toward the camera, wrap
  p.x += sin(uTime * 0.05 + aSeed.w * 6.28) * 0.3;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float near = smoothstep(-7.0, -2.5, mv.z) * smoothstep(0.0, -0.8, mv.z);
  gl_PointSize = psize(2.0 + aSeed.w * 4.0, mv.z) * (1.0 + uTreble * 0.6);
  vAlpha = near * (0.35 + 0.65 * aSeed.w);
  vColor = mix(u_particle, mix(u_particle, vec3(1.0), 0.75), step(0.86, aSeed.w));
}
`

export const crimsonNebula: SceneDef = {
  id: 'crimson-nebula',
  name: 'Crimson Nebula',
  category: 'Cosmic',
  description: 'Deep-space dust lit from within, a slow red nebula, and particles drifting past.',
  slots: SLOTS,
  params: PARAMS,
  create(ctx) {
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.05, 50)
    const layer = shaderLayer(ctx, FRAG)
    scene.add(layer.mesh)
    const r = rand(11)
    const dust = gpuPoints(ctx, particleCount(ctx, 3500), DUST, { aSeed: { size: 4, fill: (_i, o) => o.push(r(), r(), r(), r()) } })
    scene.add(dust.points)
    return {
      scene,
      camera,
      lyricAnchor: 'lower',
      renderScale: 0.85,
      bloom: { strength: 0.45, radius: 0.6, threshold: 0.12 },
      update(f) {
        feed(layer.uniforms, f)
        feed(dust.uniforms, f)
        dust.uniforms.uPixelRatio.value = ctx.renderer.getPixelRatio()
      },
      resize(w, h) {
        camera.aspect = w / h
        camera.updateProjectionMatrix()
      },
      dispose: () => disposeScene(scene),
    }
  },
}
