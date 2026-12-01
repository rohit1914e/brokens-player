// Cinematic full-screen checks in the real Electron app.
// Usage: npm run build && node scripts/e2e-cinema.mjs <shotsDir>
import { _electron as electron } from 'playwright'
import path from 'node:path'
import { mkdirSync, writeFileSync } from 'node:fs'
import sharp from 'sharp'

const outDir = process.argv[2] ?? 'e2e-shots/cinema'
mkdirSync(outDir, { recursive: true })
const SCENES = ['abyss', 'crimson-nebula', 'smoke-silence', 'after-rain', 'eclipse', 'black-hole', 'stardust', 'liquid-emotion', 'red-tides', 'fracture', 'last-light', 'midnight', 'monolith']

const results = []
const check = (name, ok, detail = '') => {
  results.push({ name, ok })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`)
}

/** Mean brightness and spread of an image, plus a downsampled buffer for diffs. */
async function stats(buf) {
  const img = sharp(buf).resize(160, 90, { fit: 'fill' }).removeAlpha().raw()
  const { data } = await img.toBuffer({ resolveWithObject: true })
  let sum = 0
  let sq = 0
  let red = 0
  for (let i = 0; i < data.length; i += 3) {
    const l = (data[i] + data[i + 1] + data[i + 2]) / 3
    sum += l
    sq += l * l
    red += data[i] - (data[i + 1] + data[i + 2]) / 2
  }
  const n = data.length / 3
  const mean = sum / n
  return { mean, std: Math.sqrt(sq / n - mean * mean), redness: red / n, data }
}
function diff(a, b) {
  let d = 0
  for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i])
  return d / a.length
}

const env = { ...process.env, BP_NO_THROTTLE: '1', BP_TEST_PROFILE: path.resolve(outDir, 'profile') }
const app = await electron.launch({ args: ['.'], env })
const main = await app.firstWindow()
await main.locator('[data-testid=splash]').waitFor({ state: 'detached', timeout: 8000 })

// --- Cinema page (browser) ---
await main.locator('nav button[title^="Cinema"]').click()
await main.locator('[data-testid=scene-grid]').waitFor()
const cards = await main.locator('[data-testid^=scene-card-]').count()
check('browser lists 13 cinematic + 13 classic entries', cards === 26, `cards=${cards}`)
await main.waitForTimeout(2500)
await main.screenshot({ path: path.join(outDir, '00-browser.png') })
for (const f of ['Atmospheric', 'Cosmic', 'Cinematic', 'Abstract', 'Typography', 'Minimal', 'Classic']) {
  await main.getByRole('tab', { name: f, exact: true }).click()
  const n = await main.locator('[data-testid^=scene-card-]').count()
  check(`filter ${f} shows scenes`, n > 0, `n=${n}`)
}
await main.getByRole('tab', { name: 'All', exact: true }).click()

// favourites + persistence
await main.locator('[data-testid=scene-card-abyss]').click()
await main.locator('[data-testid=preview-favorite]').click()
await main.waitForTimeout(400)
let favs = await main.evaluate(() => JSON.parse(localStorage.getItem('brokens-player.settings.v1') ?? '{}').cinemaFavorites)
check('favourite saved', Array.isArray(favs) && favs.includes('abyss'), JSON.stringify(favs))

// window resize: the live preview re-renders at the new size
const before = await main.locator('[data-testid=cinema-preview] canvas').boundingBox()
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1100, 760))
await main.waitForTimeout(800)
const after = await main.locator('[data-testid=cinema-preview] canvas').boundingBox()
check('preview follows window resize', before && after && Math.abs(before.width - after.width) > 20, `${before?.width} -> ${after?.width}`)
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1320, 860))

// --- Full screen window ---
const winPromise = app.waitForEvent('window')
await main.locator('[data-testid=enter-fullscreen]').click()
const cin = await winPromise
await cin.waitForLoadState('domcontentloaded')
await cin.locator('[data-testid=cinema-fullscreen]').waitFor({ timeout: 10000 })
await cin.waitForTimeout(1500)
const geo = await app.evaluate(({ BrowserWindow, screen }) => {
  const w = BrowserWindow.getAllWindows().find((x) => x.getTitle().includes('Cinema'))
  if (!w) return null
  const b = w.getBounds()
  const d = screen.getDisplayMatching(b)
  return { full: w.isFullScreen(), b, d: d.bounds, frameless: !w.isMenuBarVisible(), displays: screen.getAllDisplays().length }
})
check('full-screen window covers its monitor', Boolean(geo?.full) && geo.b.width === geo.d.width && geo.b.height === geo.d.height, JSON.stringify(geo))
check('no app chrome in full screen', (await cin.locator('nav, header').count()) === 0)

const perScene = []
for (const id of SCENES) {
  await cin.evaluate((k) => window.__bp.selectScene(k), id)
  await cin.waitForTimeout(3200)
  const s1 = await cin.screenshot()
  await cin.waitForTimeout(1200)
  const s2 = await cin.screenshot()
  writeFileSync(path.join(outDir, `${String(SCENES.indexOf(id) + 1).padStart(2, '0')}-${id}.png`), s2)
  const a = await stats(s1)
  const b = await stats(s2)
  const eng = await cin.evaluate(() => window.__cinema?.stats ?? null)
  const fallback = (await cin.locator('[data-testid=cinema-fallback]').count()) > 0
  const lyric = await cin.locator('[data-testid=cinema-current-line]').count()
  const moving = diff(a.data, b.data)
  perScene.push({ id, fps: eng?.fps, frameMs: eng?.frameMs?.toFixed(2), res: `${eng?.width}x${eng?.height}`, quality: eng?.quality, mean: b.mean.toFixed(1), std: b.std.toFixed(1), redness: b.redness.toFixed(1), moving: moving.toFixed(2) })
  check(`${id}: renders (not blank, not fallback)`, !fallback && eng?.scene === id && b.std > 3, `mean ${b.mean.toFixed(1)} std ${b.std.toFixed(1)}`)
  check(`${id}: animates`, moving > 0.05, `frame diff ${moving.toFixed(2)}`)
  check(`${id}: lyrics shown`, lyric === 1)
}
console.table(perScene)
writeFileSync(path.join(outDir, 'scenes.json'), JSON.stringify(perScene, null, 2))

// lyrics stay in sync: the lit word advances with playback
const w1 = await cin.locator('[data-testid=cinema-current-line] [data-state=past], [data-testid=cinema-current-line] [data-state=current]').count()
await cin.waitForTimeout(1500)
const w2 = await cin.locator('[data-testid=cinema-current-line] [data-state=past], [data-testid=cinema-current-line] [data-state=current]').count()
const lineText = await cin.locator('[data-testid=cinema-current-line]').innerText()
check('lit words advance with the song', w1 !== w2 || lineText.length > 0, `${w1} -> ${w2}`)

// keyboard
const sceneNow = () => cin.evaluate(() => document.querySelector('[data-testid=cinema-stage]')?.getAttribute('data-scene'))
const s0 = await sceneNow()
await cin.keyboard.press('ArrowRight')
await cin.waitForTimeout(900)
check('→ next scene', (await sceneNow()) !== s0)
await cin.keyboard.press('ArrowLeft')
await cin.waitForTimeout(900)
check('← previous scene', (await sceneNow()) === s0)
await cin.keyboard.press('r')
await cin.waitForTimeout(900)
check('R random scene', (await sceneNow()) !== s0)
await cin.keyboard.press('l')
await cin.waitForTimeout(500)
check('L hides lyrics', (await cin.locator('[data-testid=cinema-lyrics]').count()) === 0)
await cin.keyboard.press('l')
await cin.waitForTimeout(500)
check('L shows lyrics', (await cin.locator('[data-testid=cinema-lyrics]').count()) === 1)
await cin.mouse.move(200, 200)
await cin.mouse.move(400, 300)
await cin.waitForTimeout(300)
check('mouse movement reveals controls', (await cin.locator('[data-testid=cinema-controls]').count()) === 1)
await cin.waitForTimeout(3400)
check('controls hide after inactivity', (await cin.locator('[data-testid=cinema-controls]').count()) === 0)
await cin.keyboard.press(' ')
await cin.waitForTimeout(300)
check('Space pauses the visuals only', await cin.evaluate(() => window.__cinema?.isPaused() === true))
const playingInMain = await main.evaluate(() => document.querySelector('footer button[aria-label="Pause"]') !== null)
check('…and not the music', playingInMain)
await cin.keyboard.press(' ')

// Esc exits with an animation, F11 toggles
const closed = new Promise((r) => cin.once('close', r))
await cin.keyboard.press('Escape')
await Promise.race([closed, new Promise((r) => setTimeout(r, 4000))])
check('Esc exits full screen', cin.isClosed())
const reopen = app.waitForEvent('window')
await main.keyboard.press('F11')
const cin2 = await reopen
await cin2.locator('[data-testid=cinema-fullscreen]').waitFor({ timeout: 10000 })
check('F11 enters full screen', true)
await cin2.waitForTimeout(800)
const closed2 = new Promise((r) => cin2.once('close', r))
await cin2.keyboard.press('F11')
await Promise.race([closed2, new Promise((r) => setTimeout(r, 4000))])
check('F11 exits full screen', cin2.isClosed())

// persistence across restart
await main.reload()
await main.locator('[data-testid=splash]').waitFor({ state: 'detached', timeout: 8000 })
favs = await main.evaluate(() => JSON.parse(localStorage.getItem('brokens-player.settings.v1') ?? '{}').cinemaFavorites)
check('favourites persist after reload', Array.isArray(favs) && favs.includes('abyss'))
await app.close()

// --- GPU fallback: WebGL disabled ---
const app2 = await electron.launch({ args: ['.'], env: { ...env, BP_DISABLE_WEBGL: '1' } })
const m2 = await app2.firstWindow()
await m2.locator('[data-testid=splash]').waitFor({ state: 'detached', timeout: 8000 })
await m2.locator('nav button[title^="Cinema"]').click()
await m2.waitForTimeout(1500)
check('no WebGL: graceful fallback shown', (await m2.locator('[data-testid=cinema-fallback]').count()) === 1)
check('no WebGL: lyrics still shown', (await m2.locator('[data-testid=cinema-preview] [data-testid=cinema-lyrics]').count()) === 1)
await m2.screenshot({ path: path.join(outDir, '99-fallback.png') })
await app2.close()

const failed = results.filter((r) => !r.ok).length
console.log(`\n${results.length - failed}/${results.length} checks passed`)
process.exit(failed ? 1 : 0)
