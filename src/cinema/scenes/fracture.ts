import * as THREE from 'three'
import { disposeScene, feed, rand, shaderLayer } from '../helpers'
import type { SceneDef } from '../types'
import { hex6 } from '../../theme/color'
import type { ParamDef, Slot } from '../../theme/types'

const SLOTS: Slot[] = [
  {
    "role": "background",
    "label": "Background",
    "default": "#000000ff"
  },
  {
    "role": "object",
    "label": "Shards",
    "default": "#141215ff"
  },
  {
    "role": "light",
    "label": "Core light",
    "default": "#ff1a1aff"
  },
  {
    "role": "star",
    "label": "Rim light",
    "default": "#d8dce8ff"
  },
  {
    "role": "ambient",
    "label": "Fill light",
    "default": "#6a0a0eff"
  },
  {
    "role": "gradientA",
    "label": "Backdrop glow",
    "default": "#290003ff"
  }
]

const PARAMS: ParamDef[] = [
  {
    "key": "speed",
    "label": "Rotation speed",
    "min": 0,
    "max": 3,
    "step": 0.05,
    "default": 1,
    "unit": "\u00d7"
  },
  {
    "key": "spread",
    "label": "Spread",
    "min": 0,
    "max": 2,
    "step": 0.05,
    "default": 1,
    "unit": "\u00d7"
  },
  {
    "key": "core",
    "label": "Core light",
    "min": 0,
    "max": 3,
    "step": 0.05,
    "default": 1,
    "unit": "\u00d7"
  }
]

// A real 3D scene: a sphere shattered into angular shards (one instanced mesh)
// that drift apart and close up again, lit by a crimson core whose light leaks
// through the gaps, with a cold rim light and depth fog.
const BG = /* glsl */ `
void main() {
  vec2 p = centered();
  vec3 col = vec3(0.012, 0.010, 0.012) * smoothstep(1.1, 0.0, length(p));
  col += u_gradientA * exp(-length(p) * 3.2) * (0.4 + uBass * 0.6);
  gl_FragColor = finish(col, 0.04);
}
`

export const fracture: SceneDef = {
  id: 'fracture',
  name: 'Fracture',
  category: 'Abstract',
  description: 'A shattered form breathing apart and back together, red light bleeding through the cracks.',
  slots: SLOTS,
  params: PARAMS,
  create(ctx) {
    const scene = new THREE.Scene()
    scene.fog = new THREE.FogExp2(0x000000, 0.08)
    const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 60)
    camera.position.set(0, 0.2, 7.2)
    const bg = shaderLayer(ctx, BG)
    scene.add(bg.mesh)

    const r = rand(77)
    const N = ctx.quality === 'low' ? 70 : ctx.quality === 'medium' ? 100 : 140
    // Irregular shard: a squashed, jittered tetrahedron-ish prism.
    const geo = new THREE.CylinderGeometry(0.0, 0.42, 0.16, 3, 1)
    const pos = geo.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) pos.setXYZ(i, pos.getX(i) * (0.8 + r() * 0.5), pos.getY(i), pos.getZ(i) * (0.8 + r() * 0.5))
    geo.computeVertexNormals()
    const mat = new THREE.MeshStandardMaterial({ color: 0x141215, metalness: 0.92, roughness: 0.32, flatShading: true })
    const mesh = new THREE.InstancedMesh(geo, mat, N)
    scene.add(mesh)

    const homes: { n: THREE.Vector3; spin: THREE.Vector3; phase: number; dist: number }[] = []
    for (let i = 0; i < N; i++) {
      // even-ish points on a sphere (golden spiral)
      const y = 1 - (i + 0.5) / N * 2
      const rad = Math.sqrt(1 - y * y)
      const th = i * 2.39996
      homes.push({
        n: new THREE.Vector3(Math.cos(th) * rad, y, Math.sin(th) * rad),
        spin: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(2),
        phase: r(),
        dist: 0.6 + r() * 0.8,
      })
    }

    const core = new THREE.PointLight(0xff1a1a, 40, 9, 2)
    scene.add(core)
    // The core is a soft additive glow, not a solid ball.
    const glowCanvas = document.createElement('canvas')
    glowCanvas.width = glowCanvas.height = 128
    const gg = glowCanvas.getContext('2d')!
    const grad = gg.createRadialGradient(64, 64, 0, 64, 64, 64)
    grad.addColorStop(0, 'rgba(255,255,255,1)')
    grad.addColorStop(0.18, 'rgba(255,255,255,0.8)')
    grad.addColorStop(0.5, 'rgba(255,255,255,0.18)')
    grad.addColorStop(1, 'rgba(0,0,0,0)')
    gg.fillStyle = grad
    gg.fillRect(0, 0, 128, 128)
    const glowTex = new THREE.CanvasTexture(glowCanvas)
    const coreGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }))
    coreGlow.scale.setScalar(2.4)
    scene.add(coreGlow)
    const rim = new THREE.DirectionalLight(0xd8dce8, 0.9)
    rim.position.set(-4, 5, -3)
    scene.add(rim)
    const fill = new THREE.DirectionalLight(0x6a0a0e, 0.6)
    fill.position.set(4, -2, 5)
    scene.add(fill)
    scene.add(new THREE.AmbientLight(0x150608, 0.6))

    const m4 = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    const v = new THREE.Vector3()
    const s = new THREE.Vector3(1, 1, 1)
    const up = new THREE.Vector3(0, 1, 0)
    let open = 0

    return {
      scene,
      camera,
      lyricAnchor: 'lower',
      bloom: { strength: 0.7, radius: 0.6, threshold: 0.6 },
      update(f) {
        feed(bg.uniforms, f)
        const t = f.time
        // breathe: apart and back together over ~22 s, pushed a little by the music
        const target = 0.5 - 0.5 * Math.cos(t * 0.285) + f.signal.bass * 0.25 + f.signal.beat * 0.08
        open += (target - open) * (1 - Math.exp(-f.dt * 3))
        const R = 1.6
        for (let i = 0; i < N; i++) {
          const h = homes[i]
          const d = R + open * h.dist * 1.6 * (f.params.spread ?? 1)
          v.copy(h.n).multiplyScalar(d)
          q.setFromUnitVectors(up, h.n)
          e.set(h.spin.x * open * 1.4 + Math.sin(t * 0.3 + h.phase * 6) * 0.05 * open, h.spin.y * open, h.spin.z * open * 1.4)
          q.multiply(new THREE.Quaternion().setFromEuler(e))
          m4.compose(v, q, s)
          mesh.setMatrixAt(i, m4)
        }
        mesh.instanceMatrix.needsUpdate = true
        mesh.rotation.y = t * 0.06
        mesh.rotation.x = Math.sin(t * 0.04) * 0.25
        core.intensity = (30 + open * 50 + f.signal.beat * 20) * (f.params.core ?? 1)
        coreGlow.scale.setScalar(2.2 + open * 0.9 + f.signal.bass * 0.5)
        camera.position.x = Math.sin(t * 0.05) * 0.6 * f.motion
        camera.lookAt(0, 0, 0)
      },
      onLook(look) {
        mat.color.set(hex6(look.colors.object))
        core.color.set(hex6(look.colors.light))
        ;(coreGlow.material as THREE.SpriteMaterial).color.set(hex6(look.colors.light))
        rim.color.set(hex6(look.colors.star))
        fill.color.set(hex6(look.colors.ambient))
      },
      resize(w, h) {
        camera.aspect = w / h
        camera.updateProjectionMatrix()
      },
      dispose: () => disposeScene(scene),
    }
  },
}
