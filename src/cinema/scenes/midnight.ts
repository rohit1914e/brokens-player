import * as THREE from 'three'
import { disposeScene, feed, gpuPoints, rand, shaderLayer } from '../helpers'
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
    "label": "Underglow",
    "default": "#0b0102ff"
  },
  {
    "role": "particle",
    "label": "Motes",
    "default": "#e6332eff"
  },
  {
    "role": "star",
    "label": "Bright motes",
    "default": "#f2ebe6ff"
  },
  {
    "role": "ambient",
    "label": "Mist",
    "default": "#030303ff"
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
    "key": "glow",
    "label": "Underglow",
    "min": 0,
    "max": 4,
    "step": 0.05,
    "default": 1,
    "unit": "\u00d7"
  },
  {
    "key": "particles",
    "label": "Motes",
    "min": 0,
    "max": 2,
    "step": 0.05,
    "default": 1,
    "unit": "\u00d7"
  }
]

// Almost nothing: a near-black field that breathes very slightly, a crimson
// underglow at the edge of perception, and a handful of motes. Type does the rest.
const FRAG = /* glsl */ `
void main() {
  vec2 p = centered();
  float breathe = 0.5 + 0.5 * sin(uTime * 0.11);
  vec3 col = vec3(0.0);
  col += u_glow * u_p_glow * exp(-length((p - vec2(0.0, -0.62)) * vec2(0.7, 1.4)) * 2.4) * (0.6 + 0.4 * breathe + uLevel * 0.5);
  col += u_ambient * smoothstep(0.35, 0.8, fbm2(p * 1.2 + uTime * 0.008, 4)) * 0.6;
  gl_FragColor = finish(col, 0.025);
}
`
const MOTES = /* glsl */ `
attribute vec4 aSeed;
void main() {
  vec3 p = (aSeed.xyz - 0.5) * vec3(8.0, 4.6, 2.0);
  p.y += mod(uTime * (0.01 + aSeed.w * 0.015) + aSeed.y * 4.6, 4.6) - aSeed.y * 4.6;
  p.x += sin(uTime * 0.05 + aSeed.w * 30.0) * 0.15;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = psize(2.2 + aSeed.w * 3.0, mv.z);
  vAlpha = (0.15 + 0.45 * aSeed.w) * (0.6 + 0.4 * sin(uTime * 0.4 + aSeed.x * 30.0));
  vColor = mix(u_particle, u_star, step(0.7, aSeed.w));
}
`

export const midnight: SceneDef = {
  id: 'midnight',
  name: 'Midnight',
  category: 'Minimal',
  description: 'Nearly black. The faintest movement, a few motes, and the words.',
  slots: SLOTS,
  params: PARAMS,
  create(ctx) {
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.05, 50)
    camera.position.set(0, 0, 4)
    const layer = shaderLayer(ctx, FRAG)
    scene.add(layer.mesh)
    const r = rand(2)
    const motes = gpuPoints(ctx, 90, MOTES, { aSeed: { size: 4, fill: (_i, o) => o.push(r(), r(), r(), r()) } })
    scene.add(motes.points)
    return {
      scene,
      camera,
      lyricAnchor: 'center',
      renderScale: 0.75,
      bloom: { strength: 0.3, radius: 0.4, threshold: 0.3 },
      update(f) {
        feed(layer.uniforms, f)
        feed(motes.uniforms, f)
        motes.uniforms.uPixelRatio.value = ctx.renderer.getPixelRatio()
      },
      resize(w, h) {
        camera.aspect = w / h
        camera.updateProjectionMatrix()
      },
      dispose: () => disposeScene(scene),
    }
  },
}
