// Colour helpers. Colours are stored as "#rrggbbaa".

export interface RGBA {
  r: number
  g: number
  b: number
  a: number
}

const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i

export function isHex(s: unknown): s is string {
  return typeof s === 'string' && HEX.test(s.trim())
}

export function parseHex(s: string): RGBA {
  let h = s.trim().replace('#', '')
  if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join('')
  if (h.length === 6) h += 'ff'
  const n = (i: number) => parseInt(h.slice(i, i + 2), 16)
  return { r: n(0), g: n(2), b: n(4), a: n(6) / 255 }
}

const two = (v: number) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')

export function toHex8({ r, g, b, a }: RGBA) {
  return `#${two(r)}${two(g)}${two(b)}${two(a * 255)}`
}

/** Normalise any accepted hex to #rrggbbaa, or null. */
export function normHex(s: unknown): string | null {
  return isHex(s) ? toHex8(parseHex(s)) : null
}

export function hex6(s: string) {
  return toHex8(parseHex(s)).slice(0, 7)
}

/** sRGB 0..1 triplet, premultiplied by alpha (alpha works as strength in scenes). */
export function toVec(s: string): [number, number, number] {
  const c = parseHex(s)
  return [(c.r / 255) * c.a, (c.g / 255) * c.a, (c.b / 255) * c.a]
}

export function rgbToHsv({ r, g, b }: RGBA) {
  const R = r / 255
  const G = g / 255
  const B = b / 255
  const max = Math.max(R, G, B)
  const min = Math.min(R, G, B)
  const d = max - min
  let h = 0
  if (d) {
    if (max === R) h = ((G - B) / d) % 6
    else if (max === G) h = (B - R) / d + 2
    else h = (R - G) / d + 4
    h *= 60
    if (h < 0) h += 360
  }
  return { h, s: max ? d / max : 0, v: max }
}

export function hsvToRgb(h: number, s: number, v: number) {
  const c = v * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = v - c
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]
  return { r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 }
}

export function luminance(s: string) {
  const { r, g, b } = parseHex(s)
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
}

/** CSS rgba() for a hex colour, multiplying its own alpha by `a`. */
export function withAlpha(s: string, a: number) {
  const c = parseHex(s)
  return `rgba(${c.r}, ${c.g}, ${c.b}, ${Math.max(0, Math.min(1, c.a * a)).toFixed(3)})`
}
