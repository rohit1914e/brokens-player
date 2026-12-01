import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'
import { useRef } from 'react'
import { StylePreview } from '../viz'
import { isDesktop } from '../lib/desktop'
import { toggleOverlay } from '../lib/overlay'
import { useSettings } from '../lib/settings'
import { useUi } from '../lib/ui'

/**
 * Browser fallback for the floating overlay: a draggable lyrics panel inside the
 * app window. On Windows the real overlay is a separate always-on-top window.
 */
export function InAppOverlay() {
  const open = useUi((u) => u.overlayOpen)
  const s = useSettings()
  const bounds = useRef<HTMLDivElement>(null)
  if (isDesktop) return null
  const w = 400 * s.overlayScale
  const h = w * 0.5625
  const col = s.anchor[1]
  const row = s.anchor[0]
  return (
    <div ref={bounds} className="pointer-events-none fixed inset-x-[20px] bottom-[100px] top-[56px] z-[60]">
      <AnimatePresence>
        {open && (
          <motion.div
            drag
            dragConstraints={bounds}
            dragMomentum={false}
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            className="group pointer-events-auto absolute overflow-hidden rounded-[18px] shadow-[0_20px_60px_rgba(0,0,0,0.6)] ring-1 ring-white/15"
            style={{
              width: w,
              height: h,
              left: col === 'l' ? 0 : col === 'c' ? `calc(50% - ${w / 2}px)` : undefined,
              right: col === 'r' ? 0 : undefined,
              top: row === 't' ? 0 : row === 'm' ? `calc(50% - ${h / 2}px)` : undefined,
              bottom: row === 'b' ? 0 : undefined,
              x: s.offsetX / 3,
              y: s.offsetY / 3,
            }}
          >
            <StylePreview styleId={s.style} mini backdropOpacity={s.transparency / 100} />
            <button
              type="button"
              aria-label="Hide floating overlay"
              onClick={toggleOverlay}
              className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-black/50 text-white opacity-0 transition group-hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
