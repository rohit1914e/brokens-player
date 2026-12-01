// Generates every Broken's Player icon asset from src/brand/logoSvg.ts.
// Run with: npm run icons   (Node 22.18+/24 strips the TypeScript types itself)
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import pngToIco from 'png-to-ico'
import { logoSvg } from '../src/brand/logoSvg.ts'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const assets = path.join(root, 'assets')
const pub = path.join(root, 'public')

async function png(svg: string, size: number) {
  return sharp(Buffer.from(svg), { density: Math.max(72, (72 * size) / 512) * 1.0 })
    .resize(size, size)
    .png({ compressionLevel: 9 })
    .toBuffer()
}

await mkdir(assets, { recursive: true })
await mkdir(pub, { recursive: true })

const full = logoSvg()
const small = logoSvg({ small: true })

await writeFile(path.join(assets, 'logo.svg'), full)
await writeFile(path.join(assets, 'logo-small.svg'), small)
await writeFile(path.join(assets, 'logo-1024.png'), await png(full, 1024))
await writeFile(path.join(assets, 'logo.png'), await png(full, 512))
await writeFile(path.join(assets, 'logo-glow-1024.png'), await png(logoSvg({ glow: true }), 1024))

// Tray: the simplified mark reads better at 16–32 px.
await writeFile(path.join(assets, 'tray.png'), await png(small, 32))
await writeFile(path.join(assets, 'tray@2x.png'), await png(small, 64))
await writeFile(path.join(pub, 'favicon.png'), await png(small, 64))

// Windows .ico: simplified mark for small sizes, full detail from 64 px up.
const sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256]
const layers = await Promise.all(sizes.map((s) => png(s <= 48 ? small : full, s)))
await writeFile(path.join(assets, 'icon.ico'), await pngToIco(layers))
// electron-builder also accepts a 512 PNG; keep one beside the .ico.
await writeFile(path.join(assets, 'icon.png'), await png(full, 512))

console.log(`Icons written to ${path.relative(root, assets)} and public/favicon.png`)
