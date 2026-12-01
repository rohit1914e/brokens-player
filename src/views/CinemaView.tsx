import { AnimatePresence, motion } from 'framer-motion'
import { Heart, Maximize2, Shuffle } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { CinemaStage } from '../cinema/CinemaStage'
import { CinemaSettingsPanel, ReactiveBadge, useAudioReaction } from '../cinema/CinemaSettings'
import { CATEGORIES, ENTRIES, ENTRY_BY_KEY, classicStyle, resolveKey, type BrowserCategory, type Entry } from '../cinema/registry'
import { openCinema, randomScene, selectScene, toggleFavorite } from '../cinema/actions'
import { previewHub } from '../cinema/PreviewHub'
import { StylePreview } from '../viz'
import { useSettings } from '../lib/settings'

type Filter = 'All' | 'Favourites' | 'Recent' | BrowserCategory

function Thumb({ entry }: { entry: Entry }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const classic = classicStyle(entry.key)
  useEffect(() => {
    if (classic || !ref.current) return
    return previewHub.attach(entry.key, ref.current)
  }, [entry.key, classic])
  if (classic) return <StylePreview styleId={classic} mini />
  return (
    <canvas
      ref={ref}
      className="absolute inset-0 h-full w-full"
      onPointerEnter={() => ref.current && previewHub.setHot(ref.current, true)}
      onPointerLeave={() => ref.current && previewHub.setHot(ref.current, false)}
    />
  )
}

function Card({ entry, selected, fav }: { entry: Entry; selected: boolean; fav: boolean }) {
  return (
    <div className="group relative">
      <button
        type="button"
        onClick={() => selectScene(entry.key)}
        onDoubleClick={() => void openCinema(entry.key)}
        aria-pressed={selected}
        aria-label={`Preview ${entry.name}`}
        title="Click to preview, double-click for full screen"
        className={`relative block aspect-video w-full overflow-hidden rounded-[16px] bg-black transition ${selected ? 'ring-2 ring-accent ring-offset-2 ring-offset-[#050505]' : 'ring-1 ring-white/[0.08] hover:ring-white/25'}`}
        data-testid={`scene-card-${entry.key}`}
      >
        <Thumb entry={entry} />
        <span className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/70 to-transparent" />
        <span className="pointer-events-none absolute bottom-3 left-3 text-left">
          <span className="block text-[14px] font-semibold text-white">{entry.name}</span>
          <span className="block text-[11.5px] text-white/50">{entry.category}</span>
        </span>
      </button>
      <button
        type="button"
        aria-label={fav ? `Remove ${entry.name} from favourites` : `Add ${entry.name} to favourites`}
        aria-pressed={fav}
        onClick={() => toggleFavorite(entry.key)}
        className={`absolute right-2 top-2 grid h-[30px] w-[30px] place-items-center rounded-full bg-black/45 backdrop-blur transition ${fav ? 'text-accent opacity-100' : 'text-white/80 opacity-0 group-hover:opacity-100 focus-visible:opacity-100'}`}
      >
        <Heart className="h-[15px] w-[15px]" fill={fav ? 'currentColor' : 'none'} />
      </button>
    </div>
  )
}

export function CinemaView() {
  useAudioReaction()
  const s = useSettings()
  const key = resolveKey(s.cinemaScene)
  const entry = ENTRY_BY_KEY[key]
  const [filter, setFilter] = useState<Filter>('All')
  const list = useMemo(() => {
    if (filter === 'All') return ENTRIES
    if (filter === 'Favourites') return ENTRIES.filter((e) => s.cinemaFavorites.includes(e.key))
    if (filter === 'Recent') return s.cinemaRecent.map((k) => ENTRY_BY_KEY[k]).filter(Boolean)
    return ENTRIES.filter((e) => e.category === filter)
  }, [filter, s.cinemaFavorites, s.cinemaRecent])
  const fav = s.cinemaFavorites.includes(key)
  const filters: Filter[] = ['All', 'Favourites', 'Recent', ...CATEGORIES]

  return (
    <div className="grid h-full grid-cols-[minmax(0,1fr)_360px]">
      <div className="scroll-thin h-full overflow-y-auto px-[44px] pb-16 pt-8">
        <div className="mb-5 flex items-end justify-between gap-6">
          <div>
            <h1 className="font-display text-[34px] font-extrabold tracking-[-0.035em]">Cinema</h1>
            <p className="mt-1 text-[14px] text-white/50">Full-screen scenes that follow your music and its lyrics.</p>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={randomScene} className="flex h-[42px] items-center gap-2 rounded-full bg-white/10 px-4 text-[14px] font-semibold hover:bg-white/15" data-testid="random-scene">
              <Shuffle className="h-4 w-4" /> Random
            </button>
            <button
              type="button"
              onClick={() => void openCinema()}
              className="flex h-[42px] items-center gap-2 rounded-full bg-white px-5 text-[14px] font-semibold text-black hover:bg-white/90"
              data-testid="enter-fullscreen"
            >
              <Maximize2 className="h-4 w-4" /> Full screen <span className="text-black/45">F11</span>
            </button>
          </div>
        </div>

        <div className="relative aspect-video w-full overflow-hidden rounded-[22px] bg-black ring-1 ring-white/[0.08]" data-testid="cinema-preview">
          <CinemaStage entryKey={key} showChrome={false} />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[38%] bg-gradient-to-b from-black/60 to-transparent" />
          <AnimatePresence mode="wait">
            <motion.div
              key={key}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3 }}
              className="pointer-events-none absolute left-6 top-5 max-w-[60%]"
            >
              <div className="text-[12px] font-medium uppercase tracking-[0.28em] text-white/45">{entry.category}</div>
              <div className="mt-1 font-serif text-[40px] font-medium leading-none text-white">{entry.name}</div>
              <p className="mt-2 text-[14px] leading-[1.45] text-white/70">{entry.description}</p>
            </motion.div>
          </AnimatePresence>
          <div className="absolute right-4 top-4 flex gap-2">
            <button
              type="button"
              aria-pressed={fav}
              aria-label={fav ? 'Remove from favourites' : 'Add to favourites'}
              onClick={() => toggleFavorite(key)}
              className={`grid h-[38px] w-[38px] place-items-center rounded-full bg-black/50 backdrop-blur ${fav ? 'text-accent' : 'text-white/85 hover:text-white'}`}
              data-testid="preview-favorite"
            >
              <Heart className="h-[17px] w-[17px]" fill={fav ? 'currentColor' : 'none'} />
            </button>
          </div>
        </div>

        <div role="tablist" aria-label="Scene categories" className="mt-6 flex flex-wrap gap-2">
          {filters.map((f) => (
            <button
              key={f}
              type="button"
              role="tab"
              aria-selected={filter === f}
              onClick={() => setFilter(f)}
              className={`rounded-full px-[14px] py-[6px] text-[13px] font-medium transition-colors ${filter === f ? 'bg-white text-black' : 'bg-white/[0.06] text-white/70 hover:bg-white/[0.1]'}`}
            >
              {f}
              {f === 'Favourites' && s.cinemaFavorites.length ? ` ${s.cinemaFavorites.length}` : ''}
            </button>
          ))}
        </div>

        <div className="mt-5 grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-4" data-testid="scene-grid">
          {list.map((e) => (
            <Card key={e.key} entry={e} selected={e.key === key} fav={s.cinemaFavorites.includes(e.key)} />
          ))}
          {!list.length && (
            <p className="col-span-full py-10 text-center text-[14px] text-white/45">
              {filter === 'Favourites' ? 'No favourites yet. Use the heart on any scene.' : 'Nothing here yet. Scenes you open will show up here.'}
            </p>
          )}
        </div>
      </div>

      <aside className="scroll-thin h-full overflow-y-auto border-l border-white/[0.06] py-6" aria-label="Scene settings">
        <div className="px-5 pb-2">
          <div className="text-[15px] font-semibold">Scene settings</div>
          <div className="mt-2">
            <ReactiveBadge />
          </div>
        </div>
        <CinemaSettingsPanel />
        <div className="px-5 pt-4 text-[12px] leading-[1.6] text-white/40">
          In full screen: Esc exits · F11 toggles · ← → change scene · Space pauses the visuals (not the music) · L lyrics · H controls · R random
        </div>
      </aside>
    </div>
  )
}
