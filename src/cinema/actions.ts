import { desktop, role } from '../lib/desktop'
import { setSettings, settingsStore } from '../lib/settings'
import { ui } from '../lib/ui'
import { ENTRIES, resolveKey } from './registry'

/** Make a scene current and remember it in "Recently used". */
export function selectScene(key: string) {
  const k = resolveKey(key)
  const recent = [k, ...settingsStore.get().cinemaRecent.filter((x) => x !== k)].slice(0, 8)
  setSettings({ cinemaScene: k, cinemaRecent: recent })
}

export function stepScene(dir: 1 | -1) {
  const i = ENTRIES.findIndex((e) => e.key === settingsStore.get().cinemaScene)
  selectScene(ENTRIES[(i + dir + ENTRIES.length) % ENTRIES.length].key)
}

/** Random cinematic scene (the classic styles stay out of the shuffle). */
export function randomScene() {
  const cur = settingsStore.get().cinemaScene
  const pool = ENTRIES.filter((e) => e.kind === 'cinema' && e.key !== cur)
  if (pool.length) selectScene(pool[Math.floor(Math.random() * pool.length)].key)
}

export function toggleFavorite(key: string) {
  const f = settingsStore.get().cinemaFavorites
  setSettings({ cinemaFavorites: f.includes(key) ? f.filter((x) => x !== key) : [...f, key] })
}

/** Enter full screen: its own window on the chosen monitor (Windows app), or the browser's full screen. */
export async function openCinema(key?: string) {
  if (key) selectScene(key)
  if (desktop && role === 'main') {
    await desktop.cinema.open(settingsStore.get().cinemaDisplay)
    ui.set({ cinemaOpen: true })
    return
  }
  ui.set({ cinemaOpen: true })
  try {
    await document.documentElement.requestFullscreen?.()
  } catch {
    /* the in-page layer still covers the window */
  }
}

export async function closeCinema() {
  if (desktop && role === 'cinema') {
    await desktop.cinema.close()
    return
  }
  if (desktop && role === 'main') {
    await desktop.cinema.close()
  }
  ui.set({ cinemaOpen: false })
  if (document.fullscreenElement) await document.exitFullscreen().catch(() => {})
}
