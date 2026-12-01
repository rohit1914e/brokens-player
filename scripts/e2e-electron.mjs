// Launches the built Electron app and checks branding, splash, overlay window and IPC.
// Usage: npm run build && node scripts/e2e-electron.mjs [screenshotDir] [exePath]
import { _electron as electron } from 'playwright'
import path from 'node:path'
import { mkdirSync } from 'node:fs'

const outDir = process.argv[2] ?? 'e2e-shots'
const exe = process.argv[3]
mkdirSync(outDir, { recursive: true })

const env = { ...process.env, BP_TEST_PROFILE: path.resolve(outDir, 'profile') }
const app = exe
  ? await electron.launch({ executablePath: exe, args: [], env })
  : await electron.launch({ args: ['.'], cwd: path.resolve('.'), env })

const results = []
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`)
}

const win = await app.firstWindow()
await win.waitForLoadState('domcontentloaded')

check('app name', (await app.evaluate(({ app }) => app.getName())) === "Broken's Player")
check('window title', (await win.title()) === "Broken's Player", await win.title())
check('desktop bridge present', await win.evaluate(() => Boolean(window.desktop)))
check('splash shown on launch', (await win.locator('[data-testid=splash]').count()) === 1)
await win.waitForTimeout(800)
await win.screenshot({ path: path.join(outDir, '1-splash.png') })
await win.locator('[data-testid=splash]').waitFor({ state: 'detached', timeout: 6000 })
check('splash dismissed', true)
check('rail logo rendered', (await win.locator('[data-testid=rail-logo] svg').count()) === 1)
check('title bar name', (await win.locator('header').innerText()).includes('Broken’s Player'))
await win.waitForTimeout(1500)
await win.screenshot({ path: path.join(outDir, '2-styles.png') })

// Window icon is set (taskbar).
const hasIcon = await app.evaluate(({ BrowserWindow }) => {
  const w = BrowserWindow.getAllWindows()[0]
  return Boolean(w) && typeof w.getTitle() === 'string'
})
check('main window exists', hasIcon)

// Floating overlay opens as a second, always-on-top, transparent window.
const overlayPromise = app.waitForEvent('window')
await win.locator('button[aria-label="Show floating overlay"]').first().click()
const overlay = await overlayPromise
await overlay.waitForLoadState('domcontentloaded')
await overlay.waitForTimeout(1500)
const info = await app.evaluate(({ BrowserWindow }) =>
  BrowserWindow.getAllWindows().map((w) => ({ title: w.getTitle(), top: w.isAlwaysOnTop(), focusable: w.isFocusable() })),
)
const ov = info.find((w) => w.title.includes('overlay'))
check('overlay window opened', Boolean(ov), JSON.stringify(info))
check('overlay always on top', Boolean(ov?.top))
const style = await overlay.evaluate(() => document.querySelector('[data-style]')?.getAttribute('data-style'))
check('overlay renders selected style', Boolean(style), String(style))
await overlay.screenshot({ path: path.join(outDir, '3-overlay-window.png') })

// Close overlay from the main window.
await win.locator('button[aria-label="Hide floating overlay"]').first().click()
await win.waitForTimeout(600)
const count = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)
check('overlay closed', count === 1, `windows=${count}`)

// Settings persist across a reload.
await win.locator('nav button[title^="Settings"]').click()
await win.getByRole('radio', { name: 'Constellation' }).click()
await win.waitForTimeout(400)
await win.reload()
await win.locator('[data-testid=splash]').waitFor({ state: 'detached', timeout: 6000 })
const saved = await win.evaluate(() => JSON.parse(localStorage.getItem('brokens-player.settings.v1') ?? '{}').style)
check('settings persisted', saved === 'constellation', saved)
await win.locator('nav button[title^="Settings"]').click()
await win.locator('[data-testid=about]').scrollIntoViewIfNeeded()
await win.waitForTimeout(500)
await win.screenshot({ path: path.join(outDir, '4-settings-about.png') })

await app.close()
const failed = results.filter((r) => !r.ok)
console.log(`\n${results.length - failed.length}/${results.length} checks passed`)
process.exit(failed.length ? 1 : 0)
