import { motion } from 'framer-motion'
import { Clapperboard, Layers, ListMusic, Palette, PictureInPicture2, Settings2, type LucideIcon } from 'lucide-react'
import { ui, useUi, type View } from '../lib/ui'
import { BrokenHeart } from '../brand/BrokenHeart'

const ITEMS: { view: View; label: string; icon: LucideIcon; key: string }[] = [
  { view: 'styles', label: 'Styles', icon: Layers, key: '1' },
  { view: 'cinema', label: 'Cinema', icon: Clapperboard, key: '2' },
  { view: 'studio', label: 'Studio', icon: Palette, key: '3' },
  { view: 'library', label: 'Library', icon: ListMusic, key: '4' },
  { view: 'overlay', label: 'Overlay', icon: PictureInPicture2, key: '5' },
  { view: 'settings', label: 'Settings', icon: Settings2, key: '6' },
]

export function Sidebar() {
  const view = useUi((s) => s.view)
  return (
    <nav aria-label="Main" className="flex w-[76px] shrink-0 flex-col items-center gap-1 bg-black">
      <div className="mb-2 grid h-[52px] w-full place-items-center" data-testid="rail-logo" title="Broken’s Player">
        <BrokenHeart size={30} glow={false} />
      </div>
      {ITEMS.map(({ view: v, label, icon: Icon, key }) => {
        const on = v === view
        return (
          <button
            key={v}
            type="button"
            aria-current={on ? 'page' : undefined}
            title={`${label} (Ctrl+${key})`}
            onClick={() => ui.set({ view: v })}
            className={`group relative flex h-[58px] w-[64px] flex-col items-center justify-center gap-[5px] rounded-[10px] transition-colors ${on ? 'bg-white/[0.07]' : 'hover:bg-white/[0.04]'}`}
          >
            {on && (
              <motion.span
                layoutId="rail-indicator"
                className="absolute left-0 top-1/2 h-[18px] w-[3px] -translate-y-1/2 rounded-full bg-accent"
                transition={{ type: 'spring', stiffness: 500, damping: 40 }}
              />
            )}
            <Icon className={`h-[19px] w-[19px] transition-colors ${on ? 'text-white' : 'text-white/55 group-hover:text-white/80'}`} strokeWidth={on ? 2.1 : 1.8} />
            <span className={`text-[11px] font-medium ${on ? 'text-white' : 'text-white/50'}`}>{label}</span>
          </button>
        )
      })}
    </nav>
  )
}
