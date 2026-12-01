import { MotionConfig } from 'framer-motion'
import { useEffect } from 'react'
import { CinemaFullscreen } from './cinema/CinemaFullscreen'
import { useSettings } from './lib/settings'
import { useAudioReaction } from './cinema/CinemaSettings'
import { useThemeCssVars } from './theme/css'
import { selectScene } from './cinema/actions'

// Test hook: lets automated checks switch scenes without the mouse.
;(window as unknown as { __bp?: object }).__bp = { selectScene }

/** The dedicated full-screen window: nothing but the scene and its controls. */
export function CinemaApp() {
  const s = useSettings()
  useAudioReaction()
  useThemeCssVars()
  useEffect(() => {
    document.title = "Broken's Player — Cinema"
  }, [])
  return (
    <MotionConfig reducedMotion={s.reduceMotion ? 'always' : 'user'}>
      <CinemaFullscreen standalone />
    </MotionConfig>
  )
}
