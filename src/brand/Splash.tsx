import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { BrokenHeart } from './BrokenHeart'
import { useSetting } from '../lib/settings'

/** Launch screen: the logo's intro sequence, then a fade into the app. Click to skip. */
export function Splash() {
  const reduce = useSetting('reduceMotion')
  const [show, setShow] = useState(true)
  useEffect(() => {
    const t = window.setTimeout(() => setShow(false), reduce ? 700 : 2600)
    return () => window.clearTimeout(t)
  }, [reduce])
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          role="status"
          aria-label="Starting Broken's Player"
          data-testid="splash"
          className="fixed inset-0 z-[300] flex flex-col items-center justify-center bg-black"
          exit={{ opacity: 0 }}
          transition={{ duration: 0.6, ease: 'easeInOut' }}
          onClick={() => setShow(false)}
        >
          <BrokenHeart size={148} mode="intro" />
          <motion.div
            className="mt-9 font-display text-[30px] font-extrabold tracking-[-0.035em] text-white"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: reduce ? 0 : 1.15, duration: 0.6 }}
          >
            Broken’s Player
          </motion.div>
          <motion.div
            className="mt-2 text-[13px] text-white/40"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: reduce ? 0 : 1.45, duration: 0.6 }}
          >
            Every word, as it’s sung.
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
