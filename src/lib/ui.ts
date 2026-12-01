import { createStore, useStore } from './store'
import type { StyleId } from './styles'
import { STYLES } from './styles'
import { settingsStore } from './settings'

export type View = 'styles' | 'cinema' | 'studio' | 'library' | 'overlay' | 'settings'

interface UiState {
  view: View
  /** Style shown in the big preview; browsing does not change the selected style. */
  preview: StyleId
  /** The full-screen cinematic experience is showing. */
  cinemaOpen: boolean
  overlayOpen: boolean
  toast: { id: number; text: string } | null
}

export const ui = createStore<UiState>({
  view: 'styles',
  preview: settingsStore.get().style,
  cinemaOpen: false,
  overlayOpen: false,
  toast: null,
})

export const useUi = <U>(sel: (s: UiState) => U) => useStore(ui, sel)

export function stepPreview(dir: 1 | -1) {
  const i = STYLES.findIndex((s) => s.id === ui.get().preview)
  ui.set({ preview: STYLES[(i + dir + STYLES.length) % STYLES.length].id })
}

let toastTimer: number | undefined
export function toast(text: string) {
  window.clearTimeout(toastTimer)
  ui.set({ toast: { id: Date.now(), text } })
  toastTimer = window.setTimeout(() => ui.set({ toast: null }), 2200)
}
