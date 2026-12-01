import { desktop, type OverlayPlacement } from './desktop'
import { nextTrack, playback, togglePlay, type PlaybackState } from './playback'
import { applyExternalSettings, settingsStore, type Settings } from './settings'
import { toast, ui } from './ui'
import { openCinema } from '../cinema/actions'
import { live, type MediaState } from './media'
import { appearance, applyExternalAppearance } from '../theme/store'

function placement(s: Settings): OverlayPlacement {
  return { displayId: s.overlayDisplay, anchor: s.anchor, offsetX: s.offsetX, offsetY: s.offsetY, scale: s.overlayScale }
}

/** Show or hide the floating lyrics overlay (a real always-on-top window on desktop). */
export async function toggleOverlay() {
  const open = !ui.get().overlayOpen
  if (desktop) {
    if (open) await desktop.overlay.open(placement(settingsStore.get()))
    else await desktop.overlay.close()
  }
  ui.set({ overlayOpen: open })
  toast(open ? 'Floating overlay shown' : 'Floating overlay hidden')
}

function sendPlayback(withTrack = false) {
  const { track, position, playing, mode } = playback.get()
  desktop?.relay.send('sync:playback', withTrack ? { track, position, playing, mode } : { trackId: track.id, position, playing })
}

/** Main window: keep the overlay window in step with playback and settings. */
export function startOverlaySync() {
  if (!desktop) return
  desktop.overlay.onClosed(() => ui.set({ overlayOpen: false }))
  desktop.onTrayCommand((c) => {
    if (c === 'play-pause') togglePlay()
    else if (c === 'next') nextTrack()
    else if (c === 'toggle-overlay') void toggleOverlay()
    else if (c === 'fullscreen') void openCinema()
  })
  desktop.relay.on('sync:request', () => {
    sendPlayback(true)
    desktop?.relay.send('sync:settings', settingsStore.get())
    desktop?.relay.send('sync:appearance', appearance.get())
  })

  let prev = playback.get()
  playback.subscribe(() => {
    const s = playback.get()
    const jumped = Math.abs(s.position - prev.position) > 0.5
    if (s.track !== prev.track) sendPlayback(true)
    else if (s.playing !== prev.playing || jumped) sendPlayback()
    prev = s
  })
  window.setInterval(() => ui.get().overlayOpen && sendPlayback(), 1000)

  appearance.subscribe(() => desktop?.relay.send('sync:appearance', appearance.get()))

  let prevPlacement = JSON.stringify(placement(settingsStore.get()))
  settingsStore.subscribe(() => {
    const s = settingsStore.get()
    desktop?.relay.send('sync:settings', s)
    const p = JSON.stringify(placement(s))
    if (p !== prevPlacement && ui.get().overlayOpen) desktop?.overlay.place(placement(s))
    prevPlacement = p
    desktop?.keepAwake(s.keepAwake && playback.get().playing)
  })
  desktop.keepAwake(settingsStore.get().keepAwake)
}

/** Overlay window: follow the main window. */
export function followMainWindow() {
  if (!desktop) return
  desktop.relay.on('sync:playback', (p) => {
    const v = p as Partial<PlaybackState> & { trackId?: string }
    if (typeof v.position !== 'number' || typeof v.playing !== 'boolean') return
    if (v.track && Array.isArray(v.track.lines)) playback.set({ track: v.track, mode: v.mode === 'live' ? 'live' : 'demo', position: v.position, playing: v.playing })
    else if (v.trackId === playback.get().track.id) playback.set({ position: v.position, playing: v.playing })
    else desktop?.relay.send('sync:request', null)
  })
  desktop.relay.on('sync:settings', (s) => applyExternalSettings(s))
  desktop.relay.on('sync:appearance', (a) => applyExternalAppearance(a))
  desktop.media.onState((st) => live.set({ media: st as MediaState }))
  desktop.relay.send('sync:request', null)
}
