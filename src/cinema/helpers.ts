import * as THREE from 'three'
import { COMMON, QUAD_VERT, SOFT_POINT_FRAG } from './glsl'
import type { Frame, SceneContext } from './types'
import { QUALITY } from './types'

export function baseUniforms() {
  return {
    uTime: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uBass: { value: 0 },
    uMid: { value: 0 },
    uTreble: { value: 0 },
    uLevel: { value: 0 },
    uBeat: { value: 0 },
    uSteps: { value: 16 },
    uGlowK: { value: 1 },
    uMotion: { value: 1 },
    u_background: { value: new THREE.Vector3() },
    u_text: { value: new THREE.Vector3() },
    u_secondary: { value: new THREE.Vector3() },
    u_highlight: { value: new THREE.Vector3() },
    u_previous: { value: new THREE.Vector3() },
    u_upcoming: { value: new THREE.Vector3() },
    u_accent: { value: new THREE.Vector3() },
    u_glow: { value: new THREE.Vector3() },
    u_border: { value: new THREE.Vector3() },
    u_shadow: { value: new THREE.Vector3() },
    u_particle: { value: new THREE.Vector3() },
    u_star: { value: new THREE.Vector3() },
    u_light: { value: new THREE.Vector3() },
    u_ambient: { value: new THREE.Vector3() },
    u_gradientA: { value: new THREE.Vector3() },
    u_gradientB: { value: new THREE.Vector3() },
    u_cloud: { value: new THREE.Vector3() },
    u_smoke: { value: new THREE.Vector3() },
    u_nebula: { value: new THREE.Vector3() },
    u_wave: { value: new THREE.Vector3() },
    u_fluid: { value: new THREE.Vector3() },
    u_object: { value: new THREE.Vector3() },
  }
}
export type BaseUniforms = ReturnType<typeof baseUniforms>

export function defines(ctx: SceneContext): Record<string, string> {
  return ctx.linearOutput ? { LINEAR_OUT: '' } : {}
}

/** Feed the common uniforms every frame. */
export function feed(u: BaseUniforms, f: Frame) {
  u.uTime.value = f.time
  u.uRes.value.set(f.width, f.height)
  u.uBass.value = f.signal.bass
  u.uMid.value = f.signal.mid
  u.uTreble.value = f.signal.treble
  u.uLevel.value = f.signal.level
  u.uBeat.value = f.signal.beat
}

/** A full-screen fragment-shader layer (drawn first, behind any 3D content). */
/** Scene controls as GLSL uniform declarations and their uniform objects. */
const paramDecl = (ctx: SceneContext) => ctx.params.map((p) => `uniform float u_p_${p.key};`).join('\n') + '\n'
const paramUniforms = (ctx: SceneContext) => Object.fromEntries(ctx.params.map((p) => [`u_p_${p.key}`, { value: p.default }]))

export function shaderLayer(ctx: SceneContext, body: string, extra: Record<string, THREE.IUniform> = {}) {
  const uniforms = { ...baseUniforms(), ...paramUniforms(ctx), ...extra }
  uniforms.uSteps.value = QUALITY[ctx.quality].steps
  const material = new THREE.ShaderMaterial({
    vertexShader: QUAD_VERT,
    fragmentShader: COMMON + paramDecl(ctx) + body,
    uniforms,
    defines: defines(ctx),
    depthTest: false,
    depthWrite: false,
  })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material)
  mesh.frustumCulled = false
  mesh.renderOrder = -10
  return { mesh, material, uniforms: uniforms as BaseUniforms & typeof extra }
}

/** Seeded random for building geometry deterministically. */
export function rand(seed: number) {
  let a = seed >>> 0 || 1
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let r = Math.imul(a ^ (a >>> 15), 1 | a)
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

export const particleCount = (ctx: SceneContext, base: number) => Math.max(200, Math.round(base * QUALITY[ctx.quality].particles))

export function disposeScene(scene: THREE.Scene) {
  scene.traverse((o) => {
    const m = o as THREE.Mesh
    m.geometry?.dispose()
    const mat = m.material as THREE.Material | THREE.Material[] | undefined
    if (Array.isArray(mat)) mat.forEach((x) => x.dispose())
    else mat?.dispose()
  })
}

/** Orthographic camera for shader-only scenes. */
export const flatCamera = () => new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

/**
 * GPU particles: all motion happens in the vertex shader, so thousands of points
 * cost almost nothing on the CPU. `attrs` are per-particle attributes.
 */
export function gpuPoints(
  ctx: SceneContext,
  count: number,
  vertexBody: string,
  attrs: Record<string, { size: number; fill: (i: number, out: number[]) => void }>,
  extra: Record<string, THREE.IUniform> = {},
  blending: THREE.Blending = THREE.AdditiveBlending,
) {
  // Allocate twice the count: the density setting changes the draw range, not the buffers.
  const base = count
  count = count * 2
  const geo = new THREE.BufferGeometry()
  const pos = new Float32Array(count * 3)
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const tmp: number[] = []
  for (const [name, a] of Object.entries(attrs)) {
    const arr = new Float32Array(count * a.size)
    for (let i = 0; i < count; i++) {
      tmp.length = 0
      a.fill(i, tmp)
      for (let k = 0; k < a.size; k++) arr[i * a.size + k] = tmp[k] ?? 0
    }
    geo.setAttribute(name, new THREE.BufferAttribute(arr, a.size))
  }
  const uniforms = { ...baseUniforms(), ...paramUniforms(ctx), uPixelRatio: { value: 1 }, ...extra }
  const material = new THREE.ShaderMaterial({
    vertexShader: COMMON_VERT_HEAD + paramDecl(ctx) + vertexBody,
    fragmentShader: SOFT_POINT_FRAG,
    uniforms,
    defines: defines(ctx),
    transparent: true,
    depthWrite: false,
    blending,
  })
  geo.setDrawRange(0, base)
  geo.userData.baseCount = base
  const points = new THREE.Points(geo, material)
  points.frustumCulled = false
  return { points, material, uniforms: uniforms as BaseUniforms & { uPixelRatio: { value: number } } & typeof extra, geometry: geo }
}

const COMMON_VERT_HEAD = /* glsl */ `
uniform float uTime;
uniform vec2 uRes;
uniform float uBass;
uniform float uMid;
uniform float uTreble;
uniform float uLevel;
uniform float uBeat;
uniform float uPixelRatio;
uniform float uGlowK;
uniform float uMotion;
uniform vec3 u_background;
uniform vec3 u_text;
uniform vec3 u_secondary;
uniform vec3 u_highlight;
uniform vec3 u_previous;
uniform vec3 u_upcoming;
uniform vec3 u_accent;
uniform vec3 u_glow;
uniform vec3 u_border;
uniform vec3 u_shadow;
uniform vec3 u_particle;
uniform vec3 u_star;
uniform vec3 u_light;
uniform vec3 u_ambient;
uniform vec3 u_gradientA;
uniform vec3 u_gradientB;
uniform vec3 u_cloud;
uniform vec3 u_smoke;
uniform vec3 u_nebula;
uniform vec3 u_wave;
uniform vec3 u_fluid;
uniform vec3 u_object;
varying float vAlpha;
varying vec3 vColor;
float hash11(float p) { p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
/** Point size in pixels for a base size, scaled to the render height (1080p reference) and depth. */
float psize(float base, float z) { return base * (uRes.y / 1080.0) * (6.0 / max(-z, 0.1)); }
`
