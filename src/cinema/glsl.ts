// Shared GLSL: noise, fbm, grading and output. Each scene builds its own image from these.

export const COMMON = /* glsl */ `
precision highp float;
uniform float uTime;
uniform vec2 uRes;
uniform float uBass;
uniform float uMid;
uniform float uTreble;
uniform float uLevel;
uniform float uBeat;
uniform float uSteps;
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
varying vec2 vUv;

float hash11(float p) { p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash22(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }

// Simplex 3D noise (Ashima / Stefan Gustavson, MIT).
vec4 permute(vec4 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
float snoise(vec3 v) {
  const vec2 C = vec2(1.0/6.0, 1.0/3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + 2.0 * C.xxx;
  vec3 x3 = x0 - 1.0 + 3.0 * C.xxx;
  i = mod(i, 289.0);
  vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 1.0 / 7.0;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
}

// Cheap value noise for 2D work.
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
}

float fbm3(vec3 p, int oct) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 7; i++) { if (i >= oct) break; s += a * snoise(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; }
  return s;
}
float fbm2(vec2 p, int oct) {
  float a = 0.5, s = 0.0;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 8; i++) { if (i >= oct) break; s += a * vnoise(p); p = m * p; a *= 0.5; }
  return s;
}

vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
float grain(vec2 uv, float t) { return hash12(uv * uRes + fract(t * 61.7) * 917.0) - 0.5; }
float vignette(vec2 uv, float k) { vec2 d = uv - 0.5; return smoothstep(0.85, 0.2, length(d * vec2(uRes.x / uRes.y, 1.0)) * k); }

/** Aspect-correct coordinates centred on the screen, y in -0.5..0.5. */
vec2 centered() { return (vUv - 0.5) * vec2(uRes.x / uRes.y, 1.0); }

/** Final grade: filmic curve, grain, and linear output when bloom composites afterwards. */
vec4 finish(vec3 col, float grainAmt) {
  col = aces(col);
  // Composite over the theme's background colour (screen blend: black stays the scene).
  col = col + u_background * (1.0 - col);
  col += grain(vUv, uTime) * grainAmt;
  col = max(col, 0.0);
#ifdef LINEAR_OUT
  col = pow(col, vec3(2.2));
#endif
  return vec4(col, 1.0);
}
`

export const QUAD_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`

/** Point sprites: soft round discs, size attenuated by depth. */
export const SOFT_POINT_FRAG = /* glsl */ `
precision highp float;
varying float vAlpha;
varying vec3 vColor;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d);
  float a = smoothstep(0.5, 0.0, r);
  a *= a;
  vec3 c = vColor;
#ifdef LINEAR_OUT
  c = pow(c, vec3(2.2));
#endif
  gl_FragColor = vec4(c * a * vAlpha, 1.0);
}
`
