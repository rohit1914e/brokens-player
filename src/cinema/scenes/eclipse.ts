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
    "role": "object",
    "label": "Eclipse body",
    "default": "#000000ff"
  },
  {
    "role": "glow",
    "label": "Corona",
    "default": "#bf0a05ff"
  },
  {
    "role": "light",
    "label": "Inner corona",
    "default": "#ff520fff"
  },
  {
    "role": "gradientA",
    "label": "Outer glow",
    "default": "#590505ff"
  },
  {
    "role": "particle",
    "label": "Particles",
    "default": "#ff4014ff"
  }
]

const PARAMS: ParamDef[] = [
  {
    "key": "speed",
    "label": "Corona motion",
    "min": 0,
    "max": 3,
    "step": 0.05,
    "default": 1,
    "unit": "\u00d7"
  },
  {
    "key": "corona",
    "label": "Corona size",
    "min": 0.4,
    "max": 2,
    "step": 0.05,
    "default": 1,
    "unit": "\u00d7"
  },
  {
    "key": "intensity",
    "label": "Corona brightness",
    "min": 0,
    "max": 2.5,
    "step": 0.05,
    "default": 1,
    "unit": "\u00d7"
  },
  {
    "key": "size",
    "label": "Eclipse size",
    "min": 0.6,
    "max": 1.4,
    "step": 0.02,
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

// A black disc and its corona: radial streamers from angular noise, a white-hot
// limb, then orange into deep crimson. Particles orbit on a tilted ring.
const FRAG = /* glsl */ `
void main() {
  vec2 p = centered() - vec2(0.0, 0.07);
  float r = length(p);
  float a = atan(p.y, p.x);
  float R = 0.215 * u_p_size;
  float t = uTime * 0.03;
  // streamers: noise sampled around the circle (seamless via cos/sin) and outward
  vec2 ring = vec2(cos(a), sin(a));
  float n1 = fbm3(vec3(ring * 2.2, r * 5.0 - t * 2.0), 5);
  float n2 = fbm3(vec3(ring * 6.0 + 4.0, r * 9.0 - t * 3.5), 4);
  float stream = 0.55 + 0.45 * n1 + 0.25 * n2;
  float out_ = max(r - R, 0.0);
  float corona = exp(-out_ * (9.0 - stream * 4.0) / u_p_corona) * stream;
  float halo = exp(-out_ * 2.8) * 0.18;
  float limb = exp(-abs(r - R) * 140.0);
  float pulse = (1.0 + uBass * 0.9 + uBeat * 0.45) * u_p_intensity;
  vec3 col = vec3(0.0);
  col += u_glow * corona * 1.6 * pulse;
  col += u_light * pow(corona, 2.2) * 1.4 * pulse;
  col += mix(u_light, vec3(1.0), 0.7) * pow(corona, 5.0) * 0.9;
  col += mix(u_light, vec3(1.0), 0.6) * limb * 1.6;
  col += u_gradientA * halo;
  // prominence flicker on the rim
  col += mix(u_glow, u_light, 0.6) * 1.3 * smoothstep(0.62, 1.0, n2) * exp(-out_ * 40.0) * 0.8;
  col = mix(u_object, col, smoothstep(R - 0.002, R + 0.002, r)); // the eclipsing body
  col *= vignette(vUv, 0.9);
  gl_FragColor = finish(col, 0.03);
}
`

const ORBIT = /* glsl */ `
attribute vec4 aSeed;
void main() {
  float ang = aSeed.x * 6.2832 + uTime * (0.04 + aSeed.y * 0.05);
  float rad = 1.35 + aSeed.z * 1.4;
  vec3 p = vec3(cos(ang) * rad, sin(ang) * rad * 0.22 + 0.35 + (aSeed.w - 0.5) * 0.15, sin(ang) * rad);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  // behind the disc: hidden; in front: bright
  float front = smoothstep(-0.2, 0.3, -sin(ang));
  gl_PointSize = psize(2.0 + aSeed.w * 4.0, mv.z) * (1.0 + uBeat * 0.4);
  vAlpha = mix(0.08, 0.9, front) * (0.4 + 0.6 * aSeed.y);
  vColor = mix(u_particle, mix(u_particle, vec3(1.0), 0.7), step(0.9, aSeed.w));
}
`

export const eclipse: SceneDef = {
  id: 'eclipse',
  name: 'Eclipse',
  category: 'Cosmic',
  description: 'A giant black eclipse wrapped in a burning red corona. Lyrics rest beneath it.',
  slots: SLOTS,
  params: PARAMS,
  create(ctx) {
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.05, 50)
    camera.position.set(0, 0.25, 4.2)
    camera.lookAt(0, 0.35, 0)
    const layer = shaderLayer(ctx, FRAG)
    scene.add(layer.mesh)
    const r = rand(5)
    const ring = gpuPoints(ctx, particleCount(ctx, 1600), ORBIT, { aSeed: { size: 4, fill: (_i, o) => o.push(r(), r(), r(), r()) } })
    scene.add(ring.points)
    return {
      scene,
      camera,
      lyricAnchor: 'lower',
      renderScale: 0.9,
      bloom: { strength: 0.6, radius: 0.55, threshold: 0.18 },
      update(f) {
        feed(layer.uniforms, f)
        feed(ring.uniforms, f)
        ring.uniforms.uPixelRatio.value = ctx.renderer.getPixelRatio()
      },
      resize(w, h) {
        camera.aspect = w / h
        camera.updateProjectionMatrix()
      },
      dispose: () => disposeScene(scene),
    }
  },
}
