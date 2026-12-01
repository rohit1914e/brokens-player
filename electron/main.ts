import { app, BrowserWindow, desktopCapturer, dialog, ipcMain, Menu, nativeImage, net, powerSaveBlocker, screen, session, shell, Tray } from 'electron'
import path from 'node:path'
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { RELAY_CHANNELS, type Anchor, type DisplayInfo, type OverlayPlacement } from './shared'
import { WindowsMediaSessionConnector } from './media/WindowsMediaSessionConnector'
import { MusicServiceManager } from './media/MusicServiceManager'
import type { MediaState, MusicSource } from './media/types'
import { LyricsEngine } from './lyrics/LyricsEngine'
import { LrclibProvider } from './lyrics/LrclibProvider'
import type { LyricsQuery } from './lyrics/types'

const DEV_URL = process.env.VITE_DEV_SERVER_URL
const isDev = !app.isPackaged && Boolean(DEV_URL)
const RENDERER_INDEX = path.join(__dirname, '../dist/index.html')
const PRELOAD = path.join(__dirname, 'preload.js')
const ASSETS = path.join(__dirname, '../assets')
const APP_NAME = "Broken's Player"

// Overlay base size in DIPs at scale 1.
const OVERLAY_W = 640
const OVERLAY_H = 360
const ANCHORS: readonly Anchor[] = ['tl', 'tc', 'tr', 'ml', 'mc', 'mr', 'bl', 'bc', 'br']

let mainWin: BrowserWindow | null = null
let overlayWin: BrowserWindow | null = null
let cinemaWin: BrowserWindow | null = null
let awakeBlocker: number | null = null
let tray: Tray | null = null
let music: MusicServiceManager | null = null
let lyrics: LyricsEngine | null = null
/** System-audio capture is allowed only right after the user turns on audio reaction. */
const audioArmed = new Map<number, number>()

app.setName(APP_NAME)
// Automated tests run in their own profile, so they never touch (or collide with) the user's app.
if (process.env.BP_TEST_PROFILE) app.setPath('userData', process.env.BP_TEST_PROFILE)
// Tests of the no-WebGL fallback.
// Automated tests measure frame rates; don't let window occlusion throttle them.
if (process.env.BP_NO_THROTTLE === '1') {
  app.commandLine.appendSwitch('disable-backgrounding-occluded-windows')
  app.commandLine.appendSwitch('disable-renderer-backgrounding')
}
// Must match electron-builder's appId so the taskbar groups windows under our icon.
app.setAppUserModelId('app.brokensplayer.desktop')

function load(win: BrowserWindow, role: 'main' | 'overlay' | 'cinema') {
  if (isDev && DEV_URL) return win.loadURL(`${DEV_URL}?role=${role}`)
  return win.loadFile(RENDERER_INDEX, { query: { role } })
}

function harden(win: BrowserWindow) {
  const wc = win.webContents
  // Never open new Electron windows from content; send http(s) links to the browser.
  wc.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  wc.on('will-navigate', (e, url) => {
    const allowed = isDev && DEV_URL ? url.startsWith(DEV_URL) : url.startsWith('file://')
    if (!allowed) e.preventDefault()
  })
}

function secureWebPrefs(): Electron.WebPreferences {
  return {
    preload: PRELOAD,
    contextIsolation: true,
    sandbox: true,
    nodeIntegration: false,
    webSecurity: true,
    spellcheck: false,
    // Lets tests exercise the no-WebGL fallback.
    webgl: process.env.BP_DISABLE_WEBGL !== '1',
  }
}

function sendState() {
  if (!mainWin || mainWin.isDestroyed()) return
  mainWin.webContents.send('win:state', {
    maximized: mainWin.isMaximized(),
    fullscreen: mainWin.isFullScreen(),
  })
}

function createMainWindow() {
  mainWin = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 1000,
    minHeight: 660,
    frame: false,
    show: false,
    backgroundColor: '#000000',
    title: APP_NAME,
    icon: path.join(ASSETS, 'icon.ico'),
    autoHideMenuBar: true,
    webPreferences: secureWebPrefs(),
  })
  harden(mainWin)
  mainWin.once('ready-to-show', () => mainWin?.show())
  for (const ev of ['maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen', 'restore'] as const) {
    mainWin.on(ev as 'maximize', sendState)
  }
  mainWin.on('closed', () => {
    mainWin = null
    overlayWin?.destroy()
    cinemaWin?.destroy()
  })
  void load(mainWin, 'main')
}

function findDisplay(id: number | null) {
  const all = screen.getAllDisplays()
  return all.find((d) => d.id === id) ?? screen.getPrimaryDisplay()
}

function sanitizePlacement(raw: unknown): OverlayPlacement {
  const p = (raw ?? {}) as Partial<OverlayPlacement>
  const num = (v: unknown, lo: number, hi: number, d: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d
  return {
    displayId: typeof p.displayId === 'number' ? p.displayId : null,
    anchor: ANCHORS.includes(p.anchor as Anchor) ? (p.anchor as Anchor) : 'bc',
    offsetX: num(p.offsetX, -400, 400, 0),
    offsetY: num(p.offsetY, -400, 400, 0),
    scale: num(p.scale, 0.6, 1.6, 1),
  }
}

function overlayBounds(p: OverlayPlacement) {
  const area = findDisplay(p.displayId).workArea
  const w = Math.round(OVERLAY_W * p.scale)
  const h = Math.round(OVERLAY_H * p.scale)
  const margin = 32
  const col = p.anchor[1] === 'l' ? 0 : p.anchor[1] === 'c' ? 1 : 2
  const row = p.anchor[0] === 't' ? 0 : p.anchor[0] === 'm' ? 1 : 2
  const x = [area.x + margin, area.x + (area.width - w) / 2, area.x + area.width - w - margin][col]
  const y = [area.y + margin, area.y + (area.height - h) / 2, area.y + area.height - h - margin][row]
  return { x: Math.round(x + p.offsetX), y: Math.round(y + p.offsetY), width: w, height: h }
}

function openOverlay(raw: unknown) {
  const placement = sanitizePlacement(raw)
  if (overlayWin && !overlayWin.isDestroyed()) {
    overlayWin.setBounds(overlayBounds(placement))
    overlayWin.showInactive()
    return true
  }
  overlayWin = new BrowserWindow({
    ...overlayBounds(placement),
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    resizable: false,
    movable: false,
    focusable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    hasShadow: false,
    show: false,
    title: `${APP_NAME} overlay`,
    webPreferences: secureWebPrefs(),
  })
  harden(overlayWin)
  overlayWin.setAlwaysOnTop(true, 'screen-saver')
  // Lyrics float over everything without stealing clicks.
  overlayWin.setIgnoreMouseEvents(true)
  overlayWin.once('ready-to-show', () => overlayWin?.showInactive())
  overlayWin.on('closed', () => {
    overlayWin = null
    if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('overlay:closed')
  })
  void load(overlayWin, 'overlay')
  return true
}

function sendTray(command: string) {
  if (!mainWin || mainWin.isDestroyed()) return
  mainWin.webContents.send('tray:command', command)
}

function showMain() {
  if (!mainWin) return createMainWindow()
  if (mainWin.isMinimized()) mainWin.restore()
  mainWin.show()
  mainWin.focus()
}

function createTray() {
  const icon = nativeImage.createFromPath(path.join(ASSETS, 'tray.png'))
  icon.addRepresentation({ scaleFactor: 2, buffer: nativeImage.createFromPath(path.join(ASSETS, 'tray@2x.png')).toPNG() })
  tray = new Tray(icon)
  tray.setToolTip(APP_NAME)
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: `Open ${APP_NAME}`, click: showMain },
      { type: 'separator' },
      { label: 'Play / Pause', click: () => sendTray('play-pause') },
      { label: 'Next track', click: () => sendTray('next') },
      { label: 'Show or hide floating overlay', click: () => sendTray('toggle-overlay') },
      { label: 'Full-screen preview', click: () => (showMain(), sendTray('fullscreen')) },
      { type: 'separator' },
      { label: `Quit ${APP_NAME}`, click: () => app.quit() },
    ]),
  )
  tray.on('click', showMain)
}

function setupMusic() {
  const reader = new WindowsMediaSessionConnector(path.join(__dirname, 'media', 'gsmtc.ps1'))
  music = new MusicServiceManager(reader)
  let last = ''
  music.on('state', (st: MediaState) => {
    // Skip identical snapshots; the reader re-sends every couple of seconds.
    const sig = JSON.stringify(st)
    if (sig === last) return
    last = sig
    for (const w of [mainWin, overlayWin, cinemaWin]) if (w && !w.isDestroyed()) w.webContents.send('media:state', st)
  })
  const ua = `BrokensPlayer/${app.getVersion()} (Windows desktop lyrics companion)`
  const fetcher = (url: string, init?: { headers?: Record<string, string> }) => net.fetch(url, init)
  lyrics = new LyricsEngine([new LrclibProvider(fetcher, ua)], path.join(app.getPath('userData'), 'lyrics-cache'))
}

/**
 * "React to the music": getDisplayMedia() in our own windows is answered with
 * Windows system-audio loopback. Only for requests armed by an explicit user
 * action in the last few seconds; the screen video track is discarded by the page.
 */
function setupAudioLoopback() {
  session.defaultSession.setDisplayMediaRequestHandler(
    (request, callback) => {
      const wc = request.frame ? BrowserWindow.getAllWindows().find((w) => w.webContents.mainFrame === request.frame)?.webContents : undefined
      const armedAt = wc ? audioArmed.get(wc.id) : undefined
      if (!wc || !armedAt || Date.now() - armedAt > 10_000 || process.platform !== 'win32') {
        callback({})
        return
      }
      audioArmed.delete(wc.id)
      void desktopCapturer.getSources({ types: ['screen'] }).then((sources) => {
        if (!sources.length) return callback({})
        callback({ video: sources[0], audio: 'loopback' })
      })
    },
    { useSystemPicker: false },
  )
}

const SOURCES: readonly MusicSource[] = ['demo', 'spotify', 'apple-music', 'any']
const text = (v: unknown, max = 300) => (typeof v === 'string' ? v.slice(0, max) : '')

/** Full-screen cinematic window on the chosen monitor: no frame, no app chrome. */
function openCinema(displayId: unknown) {
  const displays = screen.getAllDisplays()
  const target =
    displays.find((d) => d.id === displayId) ?? (mainWin ? screen.getDisplayMatching(mainWin.getBounds()) : screen.getPrimaryDisplay())
  if (cinemaWin && !cinemaWin.isDestroyed()) {
    cinemaWin.setFullScreen(false)
    cinemaWin.setBounds(target.bounds)
    cinemaWin.setFullScreen(true)
    cinemaWin.focus()
    return true
  }
  cinemaWin = new BrowserWindow({
    ...target.bounds,
    frame: false,
    show: false,
    backgroundColor: '#000000',
    autoHideMenuBar: true,
    fullscreenable: true,
    title: `${APP_NAME} — Cinema`,
    icon: path.join(ASSETS, 'icon.ico'),
    webPreferences: secureWebPrefs(),
  })
  harden(cinemaWin)
  cinemaWin.once('ready-to-show', () => {
    if (!cinemaWin) return
    cinemaWin.setBounds(target.bounds)
    cinemaWin.setFullScreen(true)
    cinemaWin.show()
    cinemaWin.focus()
  })
  cinemaWin.on('closed', () => {
    cinemaWin = null
    if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('cinema:closed')
  })
  void load(cinemaWin, 'cinema')
  return true
}

function registerIpc() {
  const fromMain = (e: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent) =>
    mainWin !== null && e.sender === mainWin.webContents

  ipcMain.on('win:minimize', (e) => fromMain(e) && mainWin?.minimize())
  ipcMain.on('win:toggle-maximize', (e) => {
    if (!fromMain(e) || !mainWin) return
    if (mainWin.isMaximized()) mainWin.unmaximize()
    else mainWin.maximize()
  })
  ipcMain.on('win:close', (e) => fromMain(e) && mainWin?.close())
  ipcMain.on('win:fullscreen', (e, on: unknown) => {
    if (!fromMain(e) || !mainWin) return
    mainWin.setFullScreen(on === true)
  })


  ipcMain.on('media:set-source', (e, source: unknown) => {
    if (!fromMain(e) || !music) return
    if ((SOURCES as readonly unknown[]).includes(source)) music.setSource(source as MusicSource)
  })
  ipcMain.handle('media:get-state', () => music?.state() ?? null)
  ipcMain.on('media:command', (e, cmd: unknown) => {
    if (!fromMain(e) || !music) return
    if (cmd === 'toggle' || cmd === 'next' || cmd === 'prev') music.command(cmd)
  })
  ipcMain.handle('lyrics:get', async (_e, raw: unknown) => {
    if (!lyrics) return { ok: false, reason: 'error', message: 'Lyrics are not available.' }
    const r = (raw ?? {}) as Record<string, unknown>
    const q: LyricsQuery = {
      title: text(r.title),
      artist: text(r.artist),
      album: text(r.album),
      durationMs: typeof r.durationMs === 'number' && r.durationMs > 0 && r.durationMs < 4 * 3600_000 ? r.durationMs : null,
    }
    if (!q.title) return { ok: false, reason: 'not-found', message: 'The player did not report a song title.' }
    return lyrics.get(q)
  })
  ipcMain.handle('lyrics:clear-cache', async (e) => {
    if (!fromMain(e) || !lyrics) return false
    await lyrics.clearCache()
    return true
  })

  ipcMain.handle('cinema:open', (e, displayId: unknown) => {
    const w = BrowserWindow.fromWebContents(e.sender)
    return (w === mainWin || (w !== null && w === cinemaWin)) && openCinema(displayId)
  })
  ipcMain.handle('cinema:close', (e) => {
    const w = BrowserWindow.fromWebContents(e.sender)
    if (w !== mainWin && w !== cinemaWin) return false
    cinemaWin?.close()
    return true
  })
  ipcMain.handle('cinema:is-open', () => Boolean(cinemaWin && !cinemaWin.isDestroyed()))

  // Theme files. Tests (BP_TEST_PROFILE) use <profile>/exports instead of dialogs.
  ipcMain.handle('theme:export', async (e, rawName: unknown, json: unknown) => {
    if (!fromMain(e) || typeof json !== 'string' || json.length > 1_000_000) return { ok: false }
    const name = (typeof rawName === 'string' ? rawName : 'theme').replace(/[^\w .-]+/g, '').trim().slice(0, 60) || 'theme'
    let file: string | undefined
    if (process.env.BP_TEST_PROFILE) {
      const dir = path.join(process.env.BP_TEST_PROFILE, 'exports')
      await mkdir(dir, { recursive: true })
      file = path.join(dir, `${name}.bptheme.json`)
    } else {
      const res = await dialog.showSaveDialog(mainWin!, {
        title: 'Export theme',
        defaultPath: path.join(app.getPath('documents'), `${name}.bptheme.json`),
        filters: [{ name: "Broken's Player theme", extensions: ['json'] }],
      })
      if (res.canceled || !res.filePath) return { ok: false, canceled: true }
      file = res.filePath
    }
    await writeFile(file, json, 'utf8')
    return { ok: true, file }
  })
  ipcMain.handle('theme:import', async (e) => {
    if (!fromMain(e)) return { ok: false }
    let file: string | undefined
    if (process.env.BP_TEST_PROFILE) {
      const dir = path.join(process.env.BP_TEST_PROFILE, 'exports')
      const names = (await readdir(dir).catch(() => [] as string[])).filter((n) => n.endsWith('.json'))
      file = names.length ? path.join(dir, names.sort()[names.length - 1]) : undefined
    } else {
      const res = await dialog.showOpenDialog(mainWin!, { title: 'Import theme', properties: ['openFile'], filters: [{ name: "Broken's Player theme", extensions: ['json'] }] })
      if (res.canceled || !res.filePaths[0]) return { ok: false, canceled: true }
      file = res.filePaths[0]
    }
    if (!file) return { ok: false, message: 'No theme file found.' }
    if ((await stat(file)).size > 1_000_000) return { ok: false, message: 'That file is too large to be a theme.' }
    return { ok: true, json: await readFile(file, 'utf8') }
  })

  ipcMain.handle('audio:arm', (e) => {
    const w = BrowserWindow.fromWebContents(e.sender)
    if (!w || (w !== mainWin && w !== cinemaWin)) return false
    audioArmed.set(e.sender.id, Date.now())
    return true
  })

  ipcMain.handle('displays:list', (): DisplayInfo[] => {
    const primary = screen.getPrimaryDisplay().id
    return screen.getAllDisplays().map((d, i) => ({
      id: d.id,
      label: d.label || (d.internal ? 'Built-in display' : `Display ${i + 1}`),
      width: d.size.width,
      height: d.size.height,
      scale: d.scaleFactor,
      primary: d.id === primary,
    }))
  })

  ipcMain.handle('overlay:open', (e, placement: unknown) => fromMain(e) && openOverlay(placement))
  ipcMain.handle('overlay:close', (e) => {
    if (!fromMain(e)) return false
    overlayWin?.close()
    return true
  })
  ipcMain.on('overlay:place', (e, placement: unknown) => {
    if (!fromMain(e) || !overlayWin || overlayWin.isDestroyed()) return
    overlayWin.setBounds(overlayBounds(sanitizePlacement(placement)))
  })

  ipcMain.on('power:keep-awake', (e, on: unknown) => {
    if (!fromMain(e)) return
    if (on === true && awakeBlocker === null) awakeBlocker = powerSaveBlocker.start('prevent-display-sleep')
    if (on !== true && awakeBlocker !== null) {
      powerSaveBlocker.stop(awakeBlocker)
      awakeBlocker = null
    }
  })

  // Relay small state messages between the main window and the overlay window.
  ipcMain.on('relay', (e, channel: unknown, payload: unknown) => {
    if (typeof channel !== 'string' || !(RELAY_CHANNELS as readonly string[]).includes(channel)) return
    // Main window broadcasts to the overlay and cinema windows; they answer the main window.
    const targets = e.sender === mainWin?.webContents ? [overlayWin, cinemaWin] : [mainWin]
    for (const t of targets) if (t && !t.isDestroyed()) t.webContents.send('relay', channel, payload)
  })
}

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!mainWin) return
    if (mainWin.isMinimized()) mainWin.restore()
    mainWin.focus()
  })
  app.whenReady().then(() => {
    setupMusic()
    setupAudioLoopback()
    registerIpc()
    createMainWindow()
    createTray()
  })
  app.on('window-all-closed', () => app.quit())
  app.on('before-quit', () => {
    tray?.destroy()
    music?.stop()
  })
}
