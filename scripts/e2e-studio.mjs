// Customization Studio checks in the real Electron app.
// Usage: npm run build && node scripts/e2e-studio.mjs <shotsDir>
import { _electron as electron } from 'playwright'
import path from 'node:path'
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs'

const outDir = process.argv[2] ?? 'e2e-shots/studio'
mkdirSync(outDir, { recursive: true })
const profile = path.resolve(outDir, 'profile')
rmSync(profile, { recursive: true, force: true })
const env = { ...process.env, BP_TEST_PROFILE: profile, BP_NO_THROTTLE: '1' }

const results = []
const check = (name, ok, detail = '') => {
  results.push({ name, ok })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`)
}
const near = (a, b, eps = 0.02) => Array.isArray(a) && a.every((v, i) => Math.abs(v - b[i]) < eps)

let app = await electron.launch({ args: ['.'], env })
let win = await app.firstWindow()
await win.locator('[data-testid=splash]').waitFor({ state: 'detached', timeout: 8000 })
const appearance = () => win.evaluate(() => JSON.parse(localStorage.getItem('brokens-player.appearance.v1') ?? '{}'))
const uniform = (n) => win.evaluate((x) => window.__cinema?.debugUniform(x) ?? null, n)
const serial = () => win.evaluate(() => window.__cinema?.sceneSerial ?? -1)
const time = () => win.evaluate(() => window.__cinema?.['time'] ?? 0)

await win.locator('nav button[title^="Studio"]').click()
await win.locator('[data-testid=studio-preview] [data-testid=cinema-stage]').waitFor()
await win.waitForTimeout(1500)
check('studio opens with a live preview', (await win.locator('[data-testid=studio-preview] canvas').count()) === 1)
await win.screenshot({ path: path.join(outDir, '1-studio.png') })

// --- per-visualisation colour: Abyss primary light -> green, live, no rebuild ---
await win.locator('[data-testid=studio-target]').selectOption('abyss')
await win.waitForTimeout(600)
const s0 = await serial()
const t0 = await time()
await win.locator('[data-testid="color-row-Primary light"] button').first().click()
const hex = win.locator('[data-testid=color-picker] input[aria-label="Hex colour"]')
await hex.fill('#00ff00')
await win.waitForTimeout(400)
check('colour change reaches the shader immediately', near(await uniform('u_light'), [0, 1, 0]), JSON.stringify(await uniform('u_light')))
check('…without rebuilding the scene', (await serial()) === s0)
await win.waitForTimeout(500)
check('…and the animation keeps running', (await time()) > t0)
await win.screenshot({ path: path.join(outDir, '2-abyss-green.png') })
await win.keyboard.press('Escape')

// alpha
await win.locator('[data-testid="color-row-Primary light"] button').first().click()
await win.locator('[data-testid=color-picker] input[aria-label="Opacity percent"]').fill('50')
await win.waitForTimeout(300)
check('opacity scales the colour', near(await uniform('u_light'), [0, 0.5, 0], 0.03), JSON.stringify(await uniform('u_light')))
await win.locator('[data-testid=color-picker] input[aria-label="Opacity percent"]').fill('100')
await win.keyboard.press('Escape')
await win.waitForTimeout(400) // settings are saved after a short debounce
check('opacity back to full', near(await uniform('u_light'), [0, 1, 0]))

let ap = await appearance()
check('override stored for Abyss only', ap.scenes?.abyss?.colors?.light === '#00ff00ff' && !ap.current?.colors?.light, JSON.stringify(ap.scenes?.abyss?.colors))

// scene-specific control
const dens = win.locator('[data-testid=studio-scene] input[aria-label="Cloud density value"]')
await dens.fill('1.5')
await win.waitForTimeout(300)
check('scene control updates its uniform', (await uniform('u_p_density')) === 1.5, String(await uniform('u_p_density')))

// independence: Crimson Nebula is untouched
await win.locator('[data-testid=studio-target]').selectOption('crimson-nebula')
await win.waitForTimeout(1200)
check('other visualisations are unaffected', !near(await uniform('u_light'), [0, 1, 0]), JSON.stringify(await uniform('u_light')))

// --- global theme: preset, then "theme overrides" ---
await win.locator('[data-testid=studio-target]').selectOption('abyss')
await win.waitForTimeout(800)
await win.locator('[data-testid=preset-deep-ocean]').click()
await win.waitForTimeout(500)
ap = await appearance()
check('preset applied', ap.current?.id === 'deep-ocean')
check('per-visualisation override still wins', near(await uniform('u_light'), [0, 1, 0]))
await win.getByRole('switch', { name: 'The theme overrides individual visualisation settings' }).click()
await win.waitForTimeout(400)
check('theme override switch makes the theme win', near(await uniform('u_light'), [0x1a / 255, 0x7f / 255, 1]), JSON.stringify(await uniform('u_light')))
await win.getByRole('switch', { name: 'The theme overrides individual visualisation settings' }).click()
const accent = await win.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--color-accent').trim())
check('UI accent follows the theme (CSS variable)', accent.toLowerCase() === '#1f8fe0', accent)
await win.screenshot({ path: path.join(outDir, '3-deep-ocean.png') })

// reset one setting / whole visualisation
await win.locator('[data-testid="color-row-Primary light"] button[aria-label^="Back to"]').click()
await win.waitForTimeout(300)
check('reset one colour', near(await uniform('u_light'), [0x1a / 255, 0x7f / 255, 1]))
await win.locator('[data-testid=reset-visualisation]').click()
await win.waitForTimeout(300)
ap = await appearance()
check('reset whole visualisation', !ap.scenes?.abyss)

// typography reaches the full-screen lyric layer
await win.locator('[data-testid=studio-target]').selectOption('')
await win.locator('[data-testid=studio-type] input[aria-label="Font size value"]').fill('150')
await win.waitForTimeout(300)
ap = await appearance()
check('typography saved to the theme', ap.current?.type?.size === 150)

// classic style colour
await win.locator('[data-testid=studio-target]').selectOption('classic:visual')
await win.waitForTimeout(800)
await win.locator('[data-testid="color-row-Lyric text"] button').first().click()
await win.locator('[data-testid=color-picker] input[aria-label="Hex colour"]').fill('#d4af37')
await win.keyboard.press('Escape')
await win.waitForTimeout(800)
const gold = await win.evaluate(() => [...document.querySelectorAll('[data-testid=studio-preview] [data-style=visual] span')].some((e) => getComputedStyle(e).color === 'rgb(212, 175, 55)'))
check('classic style recoloured live (gold lyrics)', gold)
await win.screenshot({ path: path.join(outDir, '4-classic-gold.png') })

// --- themes: save, rename, duplicate, delete, export, import ---
await win.locator('[data-testid=theme-save]').click()
await win.locator('[data-testid=theme-name-input]').fill('My Night')
await win.keyboard.press('Enter')
await win.waitForTimeout(300)
ap = await appearance()
check('save as a custom theme', ap.themes?.some((t) => t.name === 'My Night') && ap.current?.name === 'My Night')
await win.locator('[data-testid=theme-rename]').click()
await win.locator('[data-testid=theme-name-input]').fill('My Night II')
await win.keyboard.press('Enter')
await win.waitForTimeout(300)
ap = await appearance()
check('rename theme', ap.themes?.some((t) => t.name === 'My Night II'))
await win.locator('[data-testid=theme-duplicate]').click()
await win.waitForTimeout(300)
ap = await appearance()
check('duplicate theme', ap.themes?.length === 2, `themes=${ap.themes?.length}`)
await win.locator('[data-testid=theme-delete]').click()
await win.waitForTimeout(300)
ap = await appearance()
check('delete theme', ap.themes?.length === 1)
await win.locator('[data-testid=theme-select]').selectOption({ label: 'My Night II' })
await win.locator('[data-testid=theme-export]').click()
await win.waitForTimeout(600)
const exportsDir = path.join(profile, 'exports')
const files = existsSync(exportsDir) ? readdirSync(exportsDir) : []
check('export writes a theme file', files.some((f) => f.endsWith('.bptheme.json')), files.join(','))
await win.locator('[data-testid=theme-import]').click()
await win.waitForTimeout(600)
ap = await appearance()
check('import adds the theme', ap.themes?.length === 2, `themes=${ap.themes?.length}`)

// --- persistence across a restart ---
await win.locator('[data-testid=studio-target]').selectOption('abyss')
await win.locator('[data-testid="color-row-Primary light"] button').first().click()
await win.locator('[data-testid=color-picker] input[aria-label="Hex colour"]').fill('#ff00ff')
await win.keyboard.press('Escape')
await win.waitForTimeout(500)
await app.close()
app = await electron.launch({ args: ['.'], env })
win = await app.firstWindow()
await win.locator('[data-testid=splash]').waitFor({ state: 'detached', timeout: 8000 })
await win.locator('nav button[title^="Studio"]').click()
await win.waitForTimeout(1500)
ap = await appearance()
check('custom themes survive a restart', ap.themes?.length === 2 && ap.current?.type?.size === 150)
check('per-visualisation colours survive a restart', near(await uniform('u_light'), [1, 0, 1]), JSON.stringify(await uniform('u_light')))

// --- full screen uses the same look ---
const wp = app.waitForEvent('window')
await win.locator('nav button[title^="Cinema"]').click()
await win.locator('[data-testid=enter-fullscreen]').click()
const cin = await wp
await cin.locator('[data-testid=cinema-fullscreen]').waitFor({ timeout: 10000 })
await cin.waitForTimeout(1500)
const fsLight = await cin.evaluate(() => window.__cinema?.debugUniform('u_light'))
check('full-screen scene uses the customised colours', near(fsLight, [1, 0, 1]), JSON.stringify(fsLight))
const fsSize = await cin.evaluate(() => parseFloat(getComputedStyle(document.querySelector('[data-testid=cinema-current-line]')).fontSize))
await cin.screenshot({ path: path.join(outDir, '5-fullscreen-custom.png') })
// live change from the main window reaches the full-screen window
await win.locator('nav button[title^="Studio"]').click()
await win.locator('[data-testid=studio-type] input[aria-label="Font size value"]').fill('100')
await win.waitForTimeout(800)
const fsSize2 = await cin.evaluate(() => parseFloat(getComputedStyle(document.querySelector('[data-testid=cinema-current-line]')).fontSize))
check('changes reach the full-screen window live', fsSize2 < fsSize, `${fsSize} -> ${fsSize2}`)

// restore defaults
await win.locator('[data-testid=theme-restore]').click()
await win.waitForTimeout(400)
ap = await appearance()
check('restore default appearance', ap.current?.id === 'crimson-heart' && Object.keys(ap.scenes ?? {}).length === 0)

await app.close()
const failed = results.filter((r) => !r.ok).length
console.log(`\n${results.length - failed}/${results.length} checks passed`)
process.exit(failed ? 1 : 0)
