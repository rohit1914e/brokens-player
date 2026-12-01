// Typed access to the Electron preload bridge. In a plain browser `desktop` is
// undefined and every caller falls back to an in-app simulation.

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

interface DesktopApi {
  platform: string
  role: 'main' | 'overlay' | 'cinema'
  window: {
    minimize(): void
    toggleMaximize(): void
    close(): void
    setFullScreen(on: boolean): void
    onState(cb: (s: { maximized: boolean; fullscreen: boolean }) => void): () => void
  }
  displays(): Promise<DisplayInfo[]>
  overlay: {
    open(p: OverlayPlacement): Promise<boolean>
    close(): Promise<boolean>
    place(p: OverlayPlacement): void
    onClosed(cb: () => void): () => void
  }
  keepAwake(on: boolean): void
  onTrayCommand(cb: (command: string) => void): () => void
  media: {
    setSource(source: string): void
    getState(): Promise<unknown>
    command(cmd: 'toggle' | 'next' | 'prev'): void
    onState(cb: (state: unknown) => void): () => void
  }
  audio: {
    arm(): Promise<unknown>
  }
  themeFile: {
    save(name: string, json: string): Promise<unknown>
    open(): Promise<unknown>
  }
  cinema: {
    open(displayId: number | null): Promise<unknown>
    close(): Promise<unknown>
    isOpen(): Promise<unknown>
    onClosed(cb: () => void): () => void
  }
  lyrics: {
    get(query: { title: string; artist: string; album: string; durationMs: number | null }): Promise<unknown>
    clearCache(): Promise<unknown>
  }
  relay: {
    send(channel: 'sync:playback' | 'sync:settings' | 'sync:request' | 'sync:appearance', payload: unknown): void
    on(channel: 'sync:playback' | 'sync:settings' | 'sync:request' | 'sync:appearance', cb: (payload: unknown) => void): () => void
  }
}

declare global {
  interface Window {
    desktop?: DesktopApi
  }
}

export const desktop: DesktopApi | undefined = typeof window !== 'undefined' ? window.desktop : undefined
export const isDesktop = Boolean(desktop)
const qRole = new URLSearchParams(location.search).get('role')
export const role: 'main' | 'overlay' | 'cinema' = desktop?.role ?? (qRole === 'overlay' || qRole === 'cinema' ? qRole : 'main')

/** Displays used when running in a browser, where the real list is not available. */
export const MOCK_DISPLAYS: DisplayInfo[] = [
  { id: 1, label: 'Built-in display', width: 1920, height: 1080, scale: 1.25, primary: true },
  { id: 2, label: 'DELL U2723QE', width: 3840, height: 2160, scale: 1.5, primary: false },
]

export async function listDisplays(): Promise<DisplayInfo[]> {
  if (!desktop) return MOCK_DISPLAYS
  try {
    const list = await desktop.displays()
    return Array.isArray(list) && list.length ? list : MOCK_DISPLAYS
  } catch {
    return MOCK_DISPLAYS
  }
}
