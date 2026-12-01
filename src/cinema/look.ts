import * as THREE from 'three'
import { toVec } from '../theme/color'
import { ROLES, type ResolvedLook } from '../theme/types'

/**
 * Push a resolved look into a running scene: every shader's colour-role and
 * parameter uniforms, plus particle draw ranges. No geometry or material is rebuilt.
 */
export function applyLookToScene(scene: THREE.Scene, look: ResolvedLook) {
  const vecs = ROLES.map((r) => [`u_${r}`, toVec(look.colors[r])] as const)
  const density = Math.min(2, Math.max(0.1, look.anim.particles * (look.params.particles ?? 1)))
  scene.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.ShaderMaterial | undefined
    if (m && 'uniforms' in m && m.uniforms) {
      for (const [name, v] of vecs) (m.uniforms[name]?.value as THREE.Vector3 | undefined)?.set(v[0], v[1], v[2])
      if (m.uniforms.uGlowK) m.uniforms.uGlowK.value = look.anim.glow
      if (m.uniforms.uMotion) m.uniforms.uMotion.value = look.anim.motion
      for (const [k, v] of Object.entries(look.params)) if (m.uniforms[`u_p_${k}`]) m.uniforms[`u_p_${k}`].value = v
    }
    const g = (o as THREE.Points).geometry as THREE.BufferGeometry | undefined
    const base = g?.userData?.baseCount as number | undefined
    if (g && base) g.setDrawRange(0, Math.round(base * density))
  })
}
