import { Maximize2, PictureInPicture2 } from 'lucide-react'
import { MiniDesktop } from './SettingsView'
import { DisplayPicker, PlacementControls, TransparencyControl } from '../components/Placement'
import { isDesktop } from '../lib/desktop'
import { toggleOverlay } from '../lib/overlay'
import { STYLE_BY_ID } from '../lib/styles'
import { useSettings } from '../lib/settings'
import { useUi } from '../lib/ui'
import { openCinema } from '../cinema/actions'

export function OverlayView() {
  const s = useSettings()
  const open = useUi((u) => u.overlayOpen)
  return (
    <div className="scroll-thin h-full overflow-y-auto px-[56px] pb-16 pt-10">
      <div className="flex items-end justify-between gap-6">
        <div>
          <h1 className="font-display text-[34px] font-extrabold tracking-[-0.035em]">Overlay</h1>
          <p className="mt-1 max-w-[560px] text-[14px] leading-[1.5] text-white/50">
            {STYLE_BY_ID[s.style].name} floats over your other windows and never takes a click. Place it, then show it.
          </p>
        </div>
        <div className="flex shrink-0 gap-3">
          <button
            type="button"
            onClick={() => void openCinema()}
            className="flex h-[44px] items-center gap-2 rounded-full bg-white/10 px-5 text-[14px] font-semibold hover:bg-white/15"
          >
            <Maximize2 className="h-4 w-4" /> Full-screen preview
          </button>
          <button
            type="button"
            aria-pressed={open}
            onClick={toggleOverlay}
            className={`flex h-[44px] items-center gap-2 rounded-full px-5 text-[14px] font-semibold transition ${open ? 'bg-white text-accent ring-2 ring-accent/60' : 'bg-white text-black hover:bg-white/90'}`}
          >
            <PictureInPicture2 className="h-4 w-4" />
            {open ? 'Hide floating overlay' : 'Show floating overlay'}
          </button>
        </div>
      </div>

      <div className="mt-8 grid grid-cols-[1.35fr_1fr] gap-8">
        <div>
          <div className="relative aspect-[16/9] overflow-hidden rounded-[22px] ring-1 ring-white/10">
            <MiniDesktop large />
          </div>
          <p className="mt-3 text-[12.5px] text-white/40">
            {isDesktop ? 'The real overlay opens as its own always-on-top window.' : 'Running in a browser: the overlay opens inside this window instead.'}
          </p>
          <h2 className="mb-3 mt-8 text-[17px] font-bold">Display</h2>
          <DisplayPicker />
        </div>
        <div className="divide-y divide-white/[0.06] self-start rounded-[18px] bg-white/[0.035] px-5">
          <TransparencyControl />
          <PlacementControls />
        </div>
      </div>
    </div>
  )
}
