import { useEffect } from 'react'
import { useStore } from '../lib/store'
import { appearance } from './store'
import { hex6 } from './color'

/** UI colours come from the theme through CSS variables (Tailwind's accent utilities read them). */
export function useThemeCssVars() {
  const accent = useStore(appearance, (a) => a.current.colors.accent ?? '#e0313aff')
  useEffect(() => {
    document.documentElement.style.setProperty('--color-accent', hex6(accent))
  }, [accent])
}
