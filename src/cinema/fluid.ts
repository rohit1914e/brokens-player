// A small GPU stable-fluids solver (Stam's method) on half-float render targets:
// semi-Lagrangian advection, vorticity confinement, Jacobi pressure projection.
// The pass structure follows Pavel Dobryakov's WebGL-Fluid-Simulation
// (MIT, (c) 2017 Pavel Dobryakov); this is an independent implementation for
// Three.js. See THIRD_PARTY_NOTICES.md.
import * as THREE from 'three'

const VERT = /* glsl */ `
varying vec2 vUv; varying vec2 vL; varying vec2 vR; varying vec2 vT; varying vec2 vB;
uniform vec2 texelSize;
void main() {
  vUv = uv;
  vL = vUv - vec2(texelSize.x, 0.0); vR = vUv + vec2(texelSize.x, 0.0);
  vT = vUv + vec2(0.0, texelSize.y); vB = vUv - vec2(0.0, texelSize.y);
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`
const HEAD = /* glsl */ `precision highp float; varying vec2 vUv; varying vec2 vL; varying vec2 vR; varying vec2 vT; varying vec2 vB; uniform vec2 texelSize;`

const ADVECT = HEAD + /* glsl */ `
uniform sampler2D uVelocity; uniform sampler2D uSource; uniform float dt; uniform float dissipation;
void main() {
  vec2 coord = vUv - dt * texture2D(uVelocity, vUv).xy * texelSize;
  gl_FragColor = texture2D(uSource, coord) / (1.0 + dissipation * dt);
}`
const DIVERGENCE = HEAD + /* glsl */ `
uniform sampler2D uVelocity;
void main() {
  float L = texture2D(uVelocity, vL).x, R = texture2D(uVelocity, vR).x, T = texture2D(uVelocity, vT).y, B = texture2D(uVelocity, vB).y;
  vec2 C = texture2D(uVelocity, vUv).xy;
  if (vL.x < 0.0) L = -C.x; if (vR.x > 1.0) R = -C.x; if (vT.y > 1.0) T = -C.y; if (vB.y < 0.0) B = -C.y;
  gl_FragColor = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0);
}`
const CURL = HEAD + /* glsl */ `
uniform sampler2D uVelocity;
void main() {
  float L = texture2D(uVelocity, vL).y, R = texture2D(uVelocity, vR).y, T = texture2D(uVelocity, vT).x, B = texture2D(uVelocity, vB).x;
  gl_FragColor = vec4(0.5 * (R - L - T + B), 0.0, 0.0, 1.0);
}`
const VORTICITY = HEAD + /* glsl */ `
uniform sampler2D uVelocity; uniform sampler2D uCurl; uniform float curl; uniform float dt;
void main() {
  float L = texture2D(uCurl, vL).x, R = texture2D(uCurl, vR).x, T = texture2D(uCurl, vT).x, B = texture2D(uCurl, vB).x, C = texture2D(uCurl, vUv).x;
  vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
  force /= length(force) + 0.0001;
  force *= curl * C;
  force.y *= -1.0;
  vec2 v = texture2D(uVelocity, vUv).xy + force * dt;
  gl_FragColor = vec4(clamp(v, -1000.0, 1000.0), 0.0, 1.0);
}`
const PRESSURE = HEAD + /* glsl */ `
uniform sampler2D uPressure; uniform sampler2D uDivergence;
void main() {
  float L = texture2D(uPressure, vL).x, R = texture2D(uPressure, vR).x, T = texture2D(uPressure, vT).x, B = texture2D(uPressure, vB).x;
  float div = texture2D(uDivergence, vUv).x;
  gl_FragColor = vec4((L + R + B + T - div) * 0.25, 0.0, 0.0, 1.0);
}`
const GRADIENT = HEAD + /* glsl */ `
uniform sampler2D uPressure; uniform sampler2D uVelocity;
void main() {
  float L = texture2D(uPressure, vL).x, R = texture2D(uPressure, vR).x, T = texture2D(uPressure, vT).x, B = texture2D(uPressure, vB).x;
  vec2 v = texture2D(uVelocity, vUv).xy - vec2(R - L, T - B);
  gl_FragColor = vec4(v, 0.0, 1.0);
}`
const SCALE = HEAD + /* glsl */ `
uniform sampler2D uTexture; uniform float value;
void main() { gl_FragColor = value * texture2D(uTexture, vUv); }`
const SPLAT = HEAD + /* glsl */ `
uniform sampler2D uTarget; uniform float aspect; uniform vec3 color; uniform vec2 point; uniform float radius;
void main() {
  vec2 p = vUv - point; p.x *= aspect;
  vec3 s = exp(-dot(p, p) / radius) * color;
  gl_FragColor = vec4(texture2D(uTarget, vUv).xyz + s, 1.0);
}`

class DoubleFBO {
  read: THREE.WebGLRenderTarget
  write: THREE.WebGLRenderTarget
  constructor(w: number, h: number) {
    const opts: THREE.RenderTargetOptions = {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      depthBuffer: false,
    }
    this.read = new THREE.WebGLRenderTarget(w, h, opts)
    this.write = new THREE.WebGLRenderTarget(w, h, opts)
  }
  swap() {
    const t = this.read
    this.read = this.write
    this.write = t
  }
  dispose() {
    this.read.dispose()
    this.write.dispose()
  }
}

export interface Splat {
  x: number
  y: number
  dx: number
  dy: number
  color: [number, number, number]
  radius: number
}

export class FluidSim {
  private scene = new THREE.Scene()
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private quad: THREE.Mesh
  private mats: Record<string, THREE.ShaderMaterial> = {}
  velocity: DoubleFBO
  dye: DoubleFBO
  private pressure: DoubleFBO
  private divergence: THREE.WebGLRenderTarget
  private curlT: THREE.WebGLRenderTarget
  private simTexel: THREE.Vector2
  private dyeTexel: THREE.Vector2
  constructor(
    private renderer: THREE.WebGLRenderer,
    simH: number,
    dyeH: number,
    aspect: number,
    private opts = { curl: 22, velocityDissipation: 0.25, dyeDissipation: 0.6, pressureIters: 18 },
  ) {
    const sw = Math.round(simH * aspect)
    const dw = Math.round(dyeH * aspect)
    this.velocity = new DoubleFBO(sw, simH)
    this.dye = new DoubleFBO(dw, dyeH)
    this.pressure = new DoubleFBO(sw, simH)
    const single = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }
    this.divergence = new THREE.WebGLRenderTarget(sw, simH, single)
    this.curlT = new THREE.WebGLRenderTarget(sw, simH, single)
    this.simTexel = new THREE.Vector2(1 / sw, 1 / simH)
    this.dyeTexel = new THREE.Vector2(1 / dw, 1 / dyeH)
    const make = (frag: string, uniforms: Record<string, THREE.IUniform>) =>
      new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms: { texelSize: { value: this.simTexel }, ...uniforms }, depthTest: false, depthWrite: false })
    this.mats = {
      advect: make(ADVECT, { uVelocity: { value: null }, uSource: { value: null }, dt: { value: 0 }, dissipation: { value: 0 } }),
      divergence: make(DIVERGENCE, { uVelocity: { value: null } }),
      curl: make(CURL, { uVelocity: { value: null } }),
      vorticity: make(VORTICITY, { uVelocity: { value: null }, uCurl: { value: null }, curl: { value: 0 }, dt: { value: 0 } }),
      pressure: make(PRESSURE, { uPressure: { value: null }, uDivergence: { value: null } }),
      gradient: make(GRADIENT, { uPressure: { value: null }, uVelocity: { value: null } }),
      scale: make(SCALE, { uTexture: { value: null }, value: { value: 0.8 } }),
      splat: make(SPLAT, { uTarget: { value: null }, aspect: { value: aspect }, color: { value: new THREE.Vector3() }, point: { value: new THREE.Vector2() }, radius: { value: 0.001 } }),
    }
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mats.advect)
    this.quad.frustumCulled = false
    this.scene.add(this.quad)
  }

  private pass(mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget) {
    this.quad.material = mat
    this.renderer.setRenderTarget(target)
    this.renderer.render(this.scene, this.cam)
  }

  splat(s: Splat) {
    const m = this.mats.splat
    m.uniforms.texelSize.value = this.simTexel
    m.uniforms.uTarget.value = this.velocity.read.texture
    m.uniforms.point.value.set(s.x, s.y)
    m.uniforms.color.value.set(s.dx, s.dy, 0)
    m.uniforms.radius.value = s.radius
    this.pass(m, this.velocity.write)
    this.velocity.swap()
    m.uniforms.texelSize.value = this.dyeTexel
    m.uniforms.uTarget.value = this.dye.read.texture
    m.uniforms.color.value.set(...s.color)
    this.pass(m, this.dye.write)
    this.dye.swap()
  }

  step(dt: number) {
    const prev = this.renderer.getRenderTarget()
    const autoClear = this.renderer.autoClear
    this.renderer.autoClear = false
    const { mats: m } = this
    m.curl.uniforms.uVelocity.value = this.velocity.read.texture
    this.pass(m.curl, this.curlT)
    m.vorticity.uniforms.uVelocity.value = this.velocity.read.texture
    m.vorticity.uniforms.uCurl.value = this.curlT.texture
    m.vorticity.uniforms.curl.value = this.opts.curl
    m.vorticity.uniforms.dt.value = dt
    this.pass(m.vorticity, this.velocity.write)
    this.velocity.swap()
    m.divergence.uniforms.uVelocity.value = this.velocity.read.texture
    this.pass(m.divergence, this.divergence)
    m.scale.uniforms.uTexture.value = this.pressure.read.texture
    this.pass(m.scale, this.pressure.write)
    this.pressure.swap()
    m.pressure.uniforms.uDivergence.value = this.divergence.texture
    for (let i = 0; i < this.opts.pressureIters; i++) {
      m.pressure.uniforms.uPressure.value = this.pressure.read.texture
      this.pass(m.pressure, this.pressure.write)
      this.pressure.swap()
    }
    m.gradient.uniforms.uPressure.value = this.pressure.read.texture
    m.gradient.uniforms.uVelocity.value = this.velocity.read.texture
    this.pass(m.gradient, this.velocity.write)
    this.velocity.swap()
    // advect velocity, then dye
    m.advect.uniforms.texelSize.value = this.simTexel
    m.advect.uniforms.uVelocity.value = this.velocity.read.texture
    m.advect.uniforms.uSource.value = this.velocity.read.texture
    m.advect.uniforms.dt.value = dt
    m.advect.uniforms.dissipation.value = this.opts.velocityDissipation
    this.pass(m.advect, this.velocity.write)
    this.velocity.swap()
    m.advect.uniforms.uVelocity.value = this.velocity.read.texture
    m.advect.uniforms.uSource.value = this.dye.read.texture
    m.advect.uniforms.dissipation.value = this.opts.dyeDissipation
    this.pass(m.advect, this.dye.write)
    this.dye.swap()
    this.renderer.setRenderTarget(prev)
    this.renderer.autoClear = autoClear
  }

  dispose() {
    this.velocity.dispose()
    this.dye.dispose()
    this.pressure.dispose()
    this.divergence.dispose()
    this.curlT.dispose()
    Object.values(this.mats).forEach((x) => x.dispose())
    this.quad.geometry.dispose()
  }
}
