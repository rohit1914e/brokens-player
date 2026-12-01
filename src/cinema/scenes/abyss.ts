import * as THREE from 'three'
import { feed, flatCamera, shaderLayer, disposeScene } from '../helpers'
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
    "label": "Primary light",
    "default": "#ff0e09ff"
  },
  {
    "role": "ambient",
    "label": "Secondary light",
    "default": "#8c0805ff"
  },
  {
    "role": "cloud",
    "label": "Cloud colour",
    "default": "#ffffffff"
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
    "key": "density",
    "label": "Cloud density",
    "min": 0.4,
    "max": 1.6,
    "step": 0.05,
    "default": 1,
    "unit": "\u00d7"
  },
  {
    "key": "light",
    "label": "Light intensity",
    "min": 0,
    "max": 3,
    "step": 0.05,
    "default": 1,
    "unit": "\u00d7"
  },
  {
    "key": "fill",
    "label": "Secondary light",
    "min": 0,
    "max": 3,
    "step": 0.05,
    "default": 1,
    "advanced": true,
    "unit": "\u00d7"
  }
]

// A bank of volumetric cloud raymarched through 3D noise, lit from inside by a
// slowly wandering crimson light. Bass swells the light; beats flare it.
const FRAG = /* glsl */ `
uniform vec3 uLight;
// Cloud bank: an ellipsoid eaten away by 3D fbm. Higher octaves give the billows.
float shape(vec3 p) {
  return 1.0 - length(p * vec3(0.3, 1.15, 0.8) + vec3(0.0, 0.08 * sin(p.x * 0.8 + uTime * 0.04), 0.0));
}
float density(vec3 p) {
  vec3 q = p * 1.35 + vec3(uTime * 0.045, -uTime * 0.012, uTime * 0.06);
  float n = fbm3(q, 5);
  return clamp(n * 1.25 + shape(p) * 1.05 - 0.2 - (1.0 - u_p_density) * 0.6, 0.0, 1.0);
}
float densityLow(vec3 p) {
  vec3 q = p * 1.35 + vec3(uTime * 0.045, -uTime * 0.012, uTime * 0.06);
  return clamp(fbm3(q, 2) * 1.25 + shape(p) * 1.05 - 0.2 - (1.0 - u_p_density) * 0.6, 0.0, 1.0);
}
void main() {
  vec2 p = centered();
  vec3 ro = vec3(0.0, 0.0, -3.2);
  vec3 rd = normalize(vec3(p, 1.15));
  float stepLen = 2.6 / uSteps;
  float t = 1.9 + hash12(gl_FragCoord.xy) * stepLen;
  float T = 1.0;
  vec3 acc = vec3(0.0);
  float power = (0.9 + uBass * 1.4 + uBeat * 0.6) * u_p_light;
  for (int i = 0; i < 48; i++) {
    if (float(i) >= uSteps) break;
    vec3 pos = ro + rd * t;
    float den = density(pos);
    if (den > 0.003) {
      vec3 L = uLight - pos;
      float dl = length(L);
      vec3 ld = L / dl;
      // Two shadow taps toward the light give the billows their dark folds.
      float occ = densityLow(pos + ld * 0.18) + densityLow(pos + ld * 0.45);
      float shadow = exp(-occ * 1.9);
      float falloff = power / (0.2 + dl * dl * 1.9);
      // faint second light far left keeps the whole bank readable
      vec3 L2 = vec3(-1.6, 0.25, 0.6) - pos;
      float fill = 0.18 / (0.6 + dot(L2, L2) * 0.9);
      float powder = 1.0 - exp(-den * 3.0);
      vec3 lit = (u_light * falloff * shadow + u_ambient * 1.8 * u_p_fill * fill * exp(-occ * 0.8)) * powder;
      // the brightest, thinnest edges burn a little toward orange-pink
      lit += mix(u_light, vec3(1.0, 0.8, 0.7), 0.45) * pow(falloff * shadow, 2.0) * 0.12 * powder;
      lit += vec3(0.018, 0.015, 0.017) * smoothstep(0.0, 0.7, pos.y + 0.2) * shadow; // faint cold sky on tops
      acc += T * lit * u_cloud * den * stepLen * 13.0;
      T *= exp(-den * stepLen * 6.5);
      if (T < 0.015) break;
    }
    t += stepLen;
  }
  vec3 col = acc;
  col *= vignette(vUv, 1.1);
  gl_FragColor = finish(col, 0.04);
}
`

export const abyss: SceneDef = {
  id: 'abyss',
  name: 'Abyss',
  category: 'Atmospheric',
  description: 'Pure black. Slow volumetric clouds with a crimson light breathing inside them.',
  slots: SLOTS,
  params: PARAMS,
  create(ctx) {
    const scene = new THREE.Scene()
    const camera = flatCamera()
    const light = { value: new THREE.Vector3(0.2, -0.05, 0.4) }
    const layer = shaderLayer(ctx, FRAG, { uLight: light })
    scene.add(layer.mesh)
    return {
      scene,
      camera,
      lyricAnchor: 'lower',
      renderScale: 0.75,
      bloom: { strength: 0.32, radius: 0.55, threshold: 0.14 },
      update(f) {
        feed(layer.uniforms, f)
        const t = f.time
        light.value.set(Math.sin(t * 0.06) * 1.1, -0.02 + Math.sin(t * 0.045) * 0.12, 0.15 + Math.sin(t * 0.027) * 0.35)
      },
      resize() {},
      dispose: () => disposeScene(scene),
    }
  },
}
