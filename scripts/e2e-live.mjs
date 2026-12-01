// Live music-detection check against whatever is REALLY playing on this PC.
// Read-only: it never sends play/pause/skip to the music app.
// Usage: npm run build && node scripts/e2e-live.mjs [screenshotDir] [exePath]
import { _electron as electron } from 'playwright'
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { mkdirSync } from 'node:fs'

const outDir = process.argv[2] ?? 'e2e-shots'
const exe = process.argv[3]
mkdirSync(outDir, { recursive: true })

// Ground truth straight from Windows, independent of the app.
const probe = `
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$m=([System.WindowsRuntimeSystemExtensions].GetMethods()|?{$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1'})[0]
function A($o,$t){$k=$m.MakeGenericMethod($t).Invoke($null,@($o));$k.Wait(-1)|Out-Null;$k.Result}
[void][Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager,Windows.Media.Control,ContentType=WindowsRuntime]
$g=A ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
$s=$g.GetCurrentSession(); if(-not $s){'{}';exit}
$p=A ($s.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
[Console]::OutputEncoding=[Text.Encoding]::UTF8
ConvertTo-Json @{title=$p.Title;artist=$p.Artist;status=[string]$s.GetPlaybackInfo().PlaybackStatus} -Compress`
const truth = JSON.parse(execFileSync('powershell.exe', ['-NoProfile', '-Command', probe], { encoding: 'utf8' }).trim() || '{}')
console.log('Windows reports:', truth)

const results = []
const check = (name, ok, detail = '') => {
  results.push({ name, ok })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`)
}

const env = { ...process.env, BP_TEST_PROFILE: path.resolve(outDir, 'profile') }
const app = exe ? await electron.launch({ executablePath: exe, env }) : await electron.launch({ args: ['.'], env })
const win = await app.firstWindow()
await win.locator('[data-testid=splash]').waitFor({ state: 'detached', timeout: 8000 })

// Flow: Settings > Music services > choose a service.
await win.locator('nav button[title^="Settings"]').click()
await win.locator('[data-testid=music-services]').waitFor()

// 1) Spotify is not installed here: the app must say so, not fake a connection.
await win.getByRole('radio', { name: /Spotify/ }).click()
await win.waitForTimeout(2500)
const spotifyStatus = await win.locator('[data-testid=detection-status]').innerText()
check('Spotify: honest "nothing playing" state', /Nothing playing yet/.test(spotifyStatus), spotifyStatus.replace(/\s+/g, ' ').slice(0, 120))
await win.screenshot({ path: path.join(outDir, 'live-1-spotify-waiting.png') })

// 2) Any app: should pick up what Windows reports.
await win.getByRole('radio', { name: /Any app/ }).click()
let detected = ''
try {
  await win.locator('[data-testid=detected-title]').waitFor({ timeout: 10000 })
  detected = await win.locator('[data-testid=detected-title]').innerText()
} catch {
  /* nothing detected */
}
if (truth.title) check('detected title matches Windows', detected === truth.title, `${detected} | ${truth.title}`)
else check('nothing playing, nothing detected', detected === '')

if (truth.title) {
  // Wait for the lyrics lookup to settle.
  await win.waitForFunction(() => !/Finding lyrics/.test(document.querySelector('[data-testid=detection-status]')?.textContent ?? ''), null, { timeout: 20000 })
  const status = await win.locator('[data-testid=detection-status]').innerText()
  console.log('status:', status.replace(/\s+/g, ' '))
  const timed = /Word-by-word timing|Line timing/.test(status)
  check('lyrics lookup finished with a clear state', /timing|No lyrics found|unsynchronised|Instrumental|Could not reach/.test(status))
  await win.screenshot({ path: path.join(outDir, 'live-2-settings-detected.png') })

  await win.locator('nav button[title^="Styles"]').click()
  await win.waitForTimeout(3000)
  const stage = await win.evaluate(() => {
    const hero = document.querySelector('section[aria-label="Live preview"]')
    return { empty: Boolean(hero?.querySelector('[data-testid=empty-stage]')), text: hero?.querySelector('[data-style]')?.textContent?.slice(0, 120) ?? '' }
  })
  if (timed) check('visualisation shows lyric words', !stage.empty && stage.text.length > 0, stage.text)
  else check('visualisation explains missing lyrics', stage.empty)
  await win.screenshot({ path: path.join(outDir, 'live-3-styles.png') })

  // Position follows the player: the bar's clock advances while it plays.
  const t1 = await win.locator('[data-testid=live-progress] span').first().innerText()
  await win.waitForTimeout(3000)
  const t2 = await win.locator('[data-testid=live-progress] span').first().innerText()
  if (truth.status === 'Playing') check('position advances with the player', t1 !== t2, `${t1} -> ${t2}`)
  const bar = await win.locator('[data-testid=now-playing]').innerText()
  check('now-playing bar shows the detected song', bar.includes(truth.title), bar.replace(/\s+/g, ' '))

  await win.locator('nav button[title^="Library"]').click()
  await win.waitForTimeout(1200)
  await win.screenshot({ path: path.join(outDir, 'live-4-library.png') })
}

// 3) Back to demo: detection stops and the demo badge returns.
await win.locator('nav button[title^="Settings"]').click()
await win.getByRole('radio', { name: /Use demo songs|In use/ }).click()
await win.waitForTimeout(800)
check('demo mode labelled', (await win.locator('footer').innerText()).includes('DEMO'))

await app.close()
const failed = results.filter((r) => !r.ok).length
console.log(`\n${results.length - failed}/${results.length} checks passed`)
process.exit(failed ? 1 : 0)
