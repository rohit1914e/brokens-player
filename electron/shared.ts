// Types shared by the main process and the preload bridge.
// The renderer keeps its own copy in src/lib/desktop.ts (it cannot import from here).

export type Anchor = 'tl' | 'tc' | 'tr' | 'ml' | 'mc' | 'mr' | 'bl' | 'bc' | 'br'

export interface DisplayInfo {
  id: number
  label: string
  width: number
  height: number
  scale: number
  primary: boolean
}

export interface OverlayPlacement {
  displayId: number | null
  anchor: Anchor
  offsetX: number
  offsetY: number
  scale: number
}

/** Channels the renderer may relay between the main window and the overlay window. */
export const RELAY_CHANNELS = ['sync:playback', 'sync:settings', 'sync:request', 'sync:appearance'] as const
export type RelayChannel = (typeof RELAY_CHANNELS)[number]
