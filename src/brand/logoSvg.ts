// Broken's Player logo: single source of truth for the in-app animated logo
// (BrokenHeart.tsx) and the generated icon files (scripts/make-icons.ts).
// Uses only erasable TypeScript so Node can run the icon script directly.

/** Bottom tip of the heart, the hinge both halves open around. */
export const TIP = { x: 256, y: 458 }

/** The jagged split, top notch to bottom tip. */
export const CRACK: [number, number][] = [
  [256, 142],
  [230, 200],
  [276, 254],
  [234, 318],
  [268, 380],
  [256, 458],
]

const crackBack = CRACK.slice(1)
  .reverse()
  .map(([x, y]) => `L${x} ${y}`)
  .join(' ')

export const LEFT_HALF = `M256 142 C232 100 196 76 154 76 C92 76 44 126 44 194 C44 292 138 372 256 458 ${crackBack.replace(/^L256 458 /, '')} Z`
export const RIGHT_HALF = `M256 142 C280 100 316 76 358 76 C420 76 468 126 468 194 C468 292 374 372 256 458 ${crackBack.replace(/^L256 458 /, '')} Z`

/** The split edge on its own, for edge lighting. */
export const CRACK_LINE = `M${CRACK.map(([x, y]) => `${x} ${y}`).join(' L')}`

/** Two small shards that lift off the break during the launch animation. */
export const SHARDS = ['M236 104 L250 80 L262 108 Z', 'M282 70 L300 52 L297 80 Z']

/** Rest pose: each half tilts open around the tip. */
export const REST = { leftRotate: -2.6, rightRotate: 2.6, spread: 4 }

export const COLORS = {
  hi: '#f2434b',
  mid: '#c8141f',
  low: '#8c0914',
  deep: '#47040b',
  edge: '#2a0207',
  glow: '#e0313a',
}

interface SvgOptions {
  /** Simplified geometry for 16–48 px icons. */
  small?: boolean
  /** Soft red glow behind the heart (in-app only, not for icons). */
  glow?: boolean
  size?: number
}

/** Full logo as a standalone SVG string. */
export function logoSvg({ small = false, glow = false, size = 512 }: SvgOptions = {}) {
  const spread = small ? 16 : REST.spread
  const rot = small ? 4.5 : REST.rightRotate
  const lt = `translate(${-spread} 0) rotate(${-rot} ${TIP.x} ${TIP.y})`
  const rt = `translate(${spread} 0) rotate(${rot} ${TIP.x} ${TIP.y})`
  const half = (d: string, side: 'l' | 'r', t: string) => `
    <g transform="${t}">
      ${small ? '' : `<path d="${d}" fill="${COLORS.edge}" transform="translate(0 7)"/>`}
      <path d="${d}" fill="url(#fill)"/>
      ${small ? '' : `<path d="${d}" fill="url(#shade)"/>`}
      ${
        small
          ? ''
          : side === 'l'
            ? `<ellipse cx="150" cy="142" rx="64" ry="28" transform="rotate(-30 150 142)" fill="url(#spec)" opacity=".75"/>
               <path d="${CRACK_LINE}" fill="none" stroke="${COLORS.deep}" stroke-width="3" opacity=".7"/>`
            : `<ellipse cx="366" cy="138" rx="56" ry="24" transform="rotate(28 366 138)" fill="url(#spec)" opacity=".42"/>
               <path d="${CRACK_LINE}" fill="none" stroke="${COLORS.hi}" stroke-width="3" opacity=".55"/>`
      }
    </g>`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="${size}" height="${size}">
  <defs>
    <linearGradient id="fill" x1="0.15" y1="0.05" x2="0.75" y2="1">
      <stop offset="0" stop-color="${COLORS.hi}"/>
      <stop offset="0.38" stop-color="${COLORS.mid}"/>
      <stop offset="0.74" stop-color="${COLORS.low}"/>
      <stop offset="1" stop-color="${COLORS.deep}"/>
    </linearGradient>
    <radialGradient id="shade" cx="0.5" cy="0.95" r="0.7">
      <stop offset="0" stop-color="#000" stop-opacity=".35"/>
      <stop offset="1" stop-color="#000" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="spec">
      <stop offset="0" stop-color="#fff" stop-opacity=".85"/>
      <stop offset="1" stop-color="#fff" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glow">
      <stop offset="0" stop-color="${COLORS.glow}" stop-opacity=".55"/>
      <stop offset="1" stop-color="${COLORS.glow}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  ${glow ? '<circle cx="256" cy="280" r="250" fill="url(#glow)"/>' : ''}
  ${half(LEFT_HALF, 'l', lt)}
  ${half(RIGHT_HALF, 'r', rt)}
</svg>`
}
