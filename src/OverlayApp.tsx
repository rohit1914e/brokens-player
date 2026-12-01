import { MotionConfig } from 'framer-motion'
import { useEffect } from 'react'
import { StylePreview } from './viz'
import { useSettings } from './lib/settings'

/** The always-on-top overlay window: lyrics only, on a see-through backdrop. */
export function OverlayApp() {
  const s = useSettings()
  useEffect(() => {
    document.documentElement.style.background = 'transparent'
    document.body.style.background = 'transparent'
    document.title = "Broken's Player overlay"
  }, [])
  return (
    <MotionConfig reducedMotion={s.reduceMotion ? 'always' : 'user'}>
      <div className="fixed inset-0 overflow-hidden rounded-[22px]" style={{ visibility: s.showOverWindows ? 'visible' : 'hidden' }}>
        <StylePreview styleId={s.style} backdropOpacity={s.transparency / 100} showBackdrop={s.transparency > 0} />
      </div>
    </MotionConfig>
  )
}
