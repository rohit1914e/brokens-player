import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/instrument-sans'
import '@fontsource-variable/bricolage-grotesque'
import '@fontsource-variable/newsreader'
import '@fontsource-variable/jetbrains-mono'
import '@fontsource-variable/nunito'
import '@fontsource-variable/jost'
import '@fontsource/playfair-display/600.css'
import '@fontsource/playfair-display/700.css'
import './index.css'
// Registers every visualisation's colours and controls with the theme engine.
import './cinema/registry'
import { App } from './App'
import { OverlayApp } from './OverlayApp'
import { CinemaApp } from './CinemaApp'
import { role } from './lib/desktop'
import { startClock } from './lib/playback'
import { followMainWindow, startOverlaySync } from './lib/overlay'
import { startPlaybackSynchronizer } from './engine/PlaybackSynchronizer'

const isOverlay = role === 'overlay'
const isCinema = role === 'cinema'
// Secondary windows follow the main window's clock and songs.
startClock({ follower: (isOverlay || isCinema) && Boolean(window.desktop) })
if (isOverlay || isCinema) followMainWindow()
else {
  startOverlaySync()
  startPlaybackSynchronizer()
}

createRoot(document.getElementById('root')!).render(<StrictMode>{isOverlay ? <OverlayApp /> : isCinema ? <CinemaApp /> : <App />}</StrictMode>)
