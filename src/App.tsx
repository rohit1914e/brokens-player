import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { useEffect, type JSX } from 'react'
import { TitleBar } from './components/TitleBar'
import { Sidebar } from './components/Sidebar'
import { NowPlayingBar } from './components/NowPlayingBar'
import { CinemaFullscreen } from './cinema/CinemaFullscreen'
import { openCinema } from './cinema/actions'
import { desktop } from './lib/desktop'
import { InAppOverlay } from './components/InAppOverlay'
import { StylesView } from './views/StylesView'
import { LibraryView } from './views/LibraryView'
import { OverlayView } from './views/OverlayView'
import { SettingsView } from './views/SettingsView'
import { CinemaView } from './views/CinemaView'
import { StudioView } from './studio/StudioView'
import { useThemeCssVars } from './theme/css'
import { stepPreview, ui, useUi, type View } from './lib/ui'
import { nextTrack, prevTrack, togglePlay } from './lib/playback'
import { useSetting } from './lib/settings'
import { Splash } from './brand/Splash'

const VIEWS: Record<View, () => JSX.Element> = {
  styles: StylesView,
  cinema: CinemaView,
  studio: StudioView,
  library: LibraryView,
  overlay: OverlayView,
  settings: SettingsView,
}
const ORDER: View[] = ['styles', 'cinema', 'studio', 'library', 'overlay', 'settings']

function useShortcuts() {
  useEffect(() => {
    const off = desktop?.cinema.onClosed(() => ui.set({ cinemaOpen: false }))
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      const { view, cinemaOpen } = ui.get()
      // In the browser the full-screen layer handles its own keys.
      if (cinemaOpen && !desktop) return
      if (t.closest('input, textarea, select, [role="slider"]')) return
      if (e.ctrlKey && /^[1-6]$/.test(e.key)) {
        ui.set({ view: ORDER[Number(e.key) - 1] })
        e.preventDefault()
        return
      }
      if (e.ctrlKey && e.key === 'ArrowRight') return nextTrack()
      if (e.ctrlKey && e.key === 'ArrowLeft') return prevTrack()
      if (e.key === ' ' && !t.closest('button')) {
        e.preventDefault()
        togglePlay()
      } else if (e.key === 'F11' || ((e.key === 'f' || e.key === 'F') && !e.ctrlKey)) {
        e.preventDefault()
        // From the Styles page, full screen shows the style being previewed.
        void openCinema(view === 'styles' ? `classic:${ui.get().preview}` : undefined)
      } else if (view === 'styles' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
        stepPreview(e.key === 'ArrowRight' ? 1 : -1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      off?.()
    }
  }, [])
}

function Toast() {
  const toast = useUi((s) => s.toast)
  return (
    <div className="pointer-events-none fixed bottom-[104px] left-1/2 z-[120] -translate-x-1/2" aria-live="polite">
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            className="glass rounded-full px-5 py-[9px] text-[13.5px] font-medium text-white"
          >
            {toast.text}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/** Browser fallback: the full-screen experience as a layer over the page. */
function BrowserCinema() {
  const open = useUi((s) => s.cinemaOpen)
  return <AnimatePresence>{open && <CinemaFullscreen />}</AnimatePresence>
}

export function App() {
  const view = useUi((s) => s.view)
  const reduceMotion = useSetting('reduceMotion')
  useShortcuts()
  useThemeCssVars()
  const Current = VIEWS[view]
  return (
    <MotionConfig reducedMotion={reduceMotion ? 'always' : 'user'}>
      <div className="flex h-full flex-col bg-black">
        <TitleBar />
        <div className="flex min-h-0 flex-1">
          <Sidebar />
          <main className="relative min-w-0 flex-1 overflow-hidden rounded-tl-[14px] bg-[#050505] ring-1 ring-white/[0.05]">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={view}
                className="absolute inset-0"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.14 }}
              >
                <Current />
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
        <NowPlayingBar />
        <InAppOverlay />
        {!desktop && <BrowserCinema />}
        <Toast />
        <Splash />
      </div>
    </MotionConfig>
  )
}
