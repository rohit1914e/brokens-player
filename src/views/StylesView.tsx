import { AnimatePresence, motion, useInView } from 'framer-motion'
import { AudioLines, Check, CircleAlert, CircleCheck, CircleDashed, Maximize2, MonitorSpeaker, Music2, Pin, PictureInPicture2 } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { StylePreview } from '../viz'
import { AestheticsPanel, DisplayPanel, FontPanel, OffsetNudge, SizePanel } from '../components/Panels'
import { GROUPS, STYLES, STYLE_BY_ID, type StyleId } from '../lib/styles'
import { setSettings, useSettings } from '../lib/settings'
import { stepPreview, toast, ui, useUi } from '../lib/ui'
import { toggleOverlay } from '../lib/overlay'
import { openCinema } from '../cinema/actions'
import { SERVICES, useLive } from '../lib/media'
import { useSetting } from '../lib/settings'
import { isDesktop } from '../lib/desktop'
import { lyricsLabel } from '../components/LiveStatus'

const HERO_STAGE = { top: 74, bottom: 250, left: 96, right: 96 }

type PanelId = 'size' | 'font' | 'display' | 'aesthetics' | 'status'

function usePopover() {
  const [open, setOpen] = useState<PanelId | null>(null)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(null)
    const onDown = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest('[data-popover-root]')) setOpen(null)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onDown)
    }
  }, [open])
  return { open, toggle: (p: PanelId) => setOpen((o) => (o === p ? null : p)) }
}

function Popover({ show, align, children }: { show: boolean; align: 'center' | 'right'; children: ReactNode }) {
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          role="dialog"
          initial={{ opacity: 0, y: -6, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -4, scale: 0.98 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          className={`glass absolute top-[calc(100%+10px)] z-30 rounded-[24px] ${align === 'center' ? 'left-1/2 -translate-x-1/2' : 'right-0'}`}
          style={{ transformOrigin: align === 'center' ? 'top center' : 'top right' }}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function PillButton({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-expanded={on}
      onClick={onClick}
      className={`rounded-full px-[18px] py-[8px] text-[15px] font-semibold transition-colors ${on ? 'bg-white/[0.16] text-white' : 'text-white/88 hover:bg-white/[0.08]'}`}
    >
      {children}
    </button>
  )
}

type Check = { ok: boolean | null; title: string; hint: string }

/** Real detection state, as a checklist. Nothing here is assumed. */
function useChecks(): { headline: string; tone: 'ok' | 'wait' | 'off'; checks: Check[] } {
  const source = useSetting('musicSource')
  const media = useLive((l) => l.media)
  const lyrics = useLive((l) => l.lyrics)
  if (source === 'demo')
    return {
      headline: 'Demo songs',
      tone: 'off',
      checks: [{ ok: null, title: 'Music detection is off', hint: 'Choose Spotify, Apple Music or any app in Settings › Music services.' }],
    }
  const name = SERVICES.find((x) => x.id === source)?.name ?? 'Music app'
  const np = media?.nowPlaying ?? null
  const running = media?.reader === 'running'
  const checks: Check[] = [
    {
      ok: !isDesktop ? false : media?.reader === 'error' ? false : running ? true : null,
      title: 'Windows media session readable',
      hint: !isDesktop ? 'Only available in the Windows app.' : (media?.error ?? (running ? 'Now-playing info is coming through.' : 'Starting…')),
    },
    {
      ok: running ? Boolean(np) : null,
      title: np ? `${np.appName} is playing` : source === 'any' ? 'A music app is playing' : `${name} is playing`,
      hint: np ? `${np.title} — ${np.artist}` : `Open ${source === 'any' ? 'a music app' : name} and play a song.`,
    },
  ]
  if (np) {
    checks.push({
      ok: np.positionReliable,
      title: np.positionReliable ? 'Playback position reported' : 'No usable playback position',
      hint: np.positionReliable ? 'Lyrics follow the app’s timeline.' : 'Timing starts from when the song was detected and may drift.',
    })
    checks.push({
      ok: lyrics.kind === 'ready' ? lyrics.result.sync === 'word' || lyrics.result.sync === 'line' : lyrics.kind === 'loading' ? null : false,
      title: lyrics.kind === 'ready' ? 'Lyrics found' : lyrics.kind === 'loading' ? 'Finding lyrics…' : 'No timed lyrics',
      hint: lyricsLabel(lyrics) || ' ',
    })
  }
  const allOk = checks.every((c) => c.ok)
  return { headline: allOk ? 'Synced' : np ? 'Following' : 'Waiting', tone: allOk ? 'ok' : np ? 'ok' : 'wait', checks }
}

function StatusPanel() {
  const { headline, tone, checks } = useChecks()
  return (
    <div className="w-[390px] p-5" data-testid="status-panel">
      <div className="flex items-center gap-2">
        <span className={`h-2 w-2 rounded-full ${tone === 'ok' ? 'bg-[#30d158]' : tone === 'wait' ? 'bg-[#ffd60a]' : 'bg-white/30'}`} />
        <span className="text-[15px] font-semibold">{headline}</span>
      </div>
      <ul className="mt-3 space-y-3">
        {checks.map((c) => (
          <li key={c.title} className="flex gap-3">
            {c.ok === true ? (
              <CircleCheck className="mt-[1px] h-[18px] w-[18px] shrink-0 text-[#30d158]" />
            ) : c.ok === false ? (
              <CircleAlert className="mt-[1px] h-[18px] w-[18px] shrink-0 text-accent" />
            ) : (
              <CircleDashed className="mt-[1px] h-[18px] w-[18px] shrink-0 text-white/35" />
            )}
            <div className="min-w-0">
              <div className="text-[14px] text-white/92">{c.title}</div>
              <div className="break-words text-[12.5px] text-white/45">{c.hint}</div>
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-4">
        <span className="text-[13.5px] text-white/75">Lyric timing</span>
        <OffsetNudge />
      </div>
      <button
        type="button"
        onClick={() => ui.set({ view: 'settings' })}
        className="mt-4 w-full rounded-full bg-white/10 py-[8px] text-[13.5px] font-semibold text-white/90 hover:bg-white/15"
      >
        Open Music services
      </button>
    </div>
  )
}

function TopBar() {
  const { open, toggle } = usePopover()
  const overlayOpen = useUi((s) => s.overlayOpen)
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-center px-6 pt-5">
      <div className="pointer-events-auto relative" data-popover-root>
        <div className="glass-pill flex items-center gap-[2px] rounded-full p-[5px]">
          <PillButton on={open === 'size'} onClick={() => toggle('size')}>Size</PillButton>
          <PillButton on={open === 'font'} onClick={() => toggle('font')}>Font</PillButton>
          <PillButton on={open === 'display'} onClick={() => toggle('display')}>Display</PillButton>
          <PillButton on={open === 'aesthetics'} onClick={() => toggle('aesthetics')}>Aesthetics</PillButton>
        </div>
        <Popover show={open === 'size'} align="center"><SizePanel /></Popover>
        <Popover show={open === 'font'} align="center"><FontPanel /></Popover>
        <Popover show={open === 'display'} align="center"><DisplayPanel /></Popover>
        <Popover show={open === 'aesthetics'} align="center"><AestheticsPanel /></Popover>
      </div>

      <div className="pointer-events-auto absolute right-6 top-5 flex gap-3" data-popover-root>
        <button
          type="button"
          aria-label="Player status"
          aria-expanded={open === 'status'}
          onClick={() => toggle('status')}
          className="glass-pill flex h-[46px] items-center gap-3 rounded-full px-[14px] hover:bg-white/[0.06]"
        >
          <ServiceDots />
        </button>
        <div className="glass-pill flex h-[46px] items-center gap-1 rounded-full px-[6px]">
          <button
            type="button"
            aria-label={overlayOpen ? 'Hide floating overlay' : 'Show floating overlay'}
            title={overlayOpen ? 'Hide floating overlay' : 'Show floating overlay'}
            aria-pressed={overlayOpen}
            onClick={toggleOverlay}
            className={`grid h-[36px] w-[36px] place-items-center rounded-full transition-colors ${overlayOpen ? 'bg-white text-black' : 'text-white/90 hover:bg-white/10'}`}
          >
            <PictureInPicture2 className="h-[18px] w-[18px]" />
          </button>
          <button
            type="button"
            aria-label="Full-screen preview"
            title="Full-screen preview (F)"
            onClick={() => void openCinema(`classic:${ui.get().preview}`)}
            className="grid h-[36px] w-[36px] place-items-center rounded-full text-white/90 hover:bg-white/10"
          >
            <Maximize2 className="h-[17px] w-[17px]" />
          </button>
        </div>
        <Popover show={open === 'status'} align="right"><StatusPanel /></Popover>
      </div>
    </div>
  )
}

const NO_SESSIONS: never[] = []

/** One dot per service: green when its app is playing, grey when it isn't seen. */
function ServiceDots() {
  const source = useSetting('musicSource')
  const sessions = useLive((l) => l.media?.sessions ?? NO_SESSIONS)
  const np = useLive((l) => l.media?.nowPlaying ?? null)
  const seen = (id: 'spotify' | 'apple-music') => sessions.some((x) => x.services.includes(id))
  if (source === 'demo')
    return <span className="px-1 text-[13px] font-semibold text-white/60" title="Demo songs: music detection is off">Demo</span>
  return (
    <>
      <StatusDot label="Spotify" icon={<AudioLines className="h-[15px] w-[15px] text-white" strokeWidth={2.4} />} bg="#2b2b2e" on={seen('spotify')} />
      <StatusDot label="Apple Music" icon={<Music2 className="h-[15px] w-[15px] text-white" />} bg="#2b2b2e" on={seen('apple-music')} />
      <StatusDot label={np ? np.appName : 'Any app'} icon={<MonitorSpeaker className="h-[15px] w-[15px] text-white" />} bg="#2b2b2e" on={Boolean(np)} />
    </>
  )
}

function StatusDot({ icon, bg, on, label }: { icon: ReactNode; bg: string; on: boolean; label: string }) {
  return (
    <span className="relative grid h-[26px] w-[26px] place-items-center rounded-[8px]" style={{ background: bg }} title={`${label}: ${on ? 'playing' : 'not detected'}`}>
      {icon}
      <span className={`absolute -bottom-[3px] -right-[3px] h-[11px] w-[11px] rounded-full border-2 border-[#202533] ${on ? 'bg-[#30d158]' : 'bg-[#8e8e93]'}`} />
    </span>
  )
}

function Chevron({ dir }: { dir: 1 | -1 }) {
  return (
    <button
      type="button"
      aria-label={dir === 1 ? 'Next style' : 'Previous style'}
      onClick={() => stepPreview(dir)}
      className={`absolute top-[42%] z-10 grid h-[64px] w-[44px] -translate-y-1/2 place-items-center rounded-[14px] text-white/80 transition hover:bg-white/[0.06] hover:text-white ${dir === 1 ? 'right-4' : 'left-4'}`}
    >
      <svg viewBox="0 0 14 40" className="h-[40px] w-[14px]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
        {dir === 1 ? <path d="M2 2 Q12 20 2 38" /> : <path d="M12 2 Q2 20 12 38" />}
      </svg>
    </button>
  )
}

function Hero() {
  const preview = useUi((s) => s.preview)
  const s = useSettings()
  const meta = STYLE_BY_ID[preview]
  const selected = s.style === preview
  const pinned = s.pinned.includes(preview)
  const index = STYLES.findIndex((x) => x.id === preview)

  return (
    <section aria-label="Live preview" className="relative h-[calc(100%-92px)] min-h-[540px] overflow-hidden">
      <AnimatePresence mode="sync" initial={false}>
        <motion.div
          key={preview}
          className="absolute inset-0"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: s.reduceMotion ? 0 : 0.35 }}
        >
          <StylePreview styleId={preview} stageStyle={HERO_STAGE} />
        </motion.div>
      </AnimatePresence>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[55%] bg-gradient-to-b from-transparent via-black/55 to-black" />
      <TopBar />
      <Chevron dir={-1} />
      <Chevron dir={1} />

      <div className="absolute bottom-[58px] left-[72px] z-10 max-w-[560px]">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={preview}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: s.reduceMotion ? 0 : 0.22 }}
          >
            <div className="text-[15px] font-medium text-white/60">{meta.group}</div>
            <h1 className={`mt-[2px] font-serif font-medium leading-[1.02] tracking-[-0.02em] text-white ${meta.name.length > 16 ? 'text-[50px]' : 'text-[64px]'}`}>{meta.name}</h1>
            <p className="mt-3 text-[17px] leading-[1.45] text-white/80">{meta.description}</p>
          </motion.div>
        </AnimatePresence>
        <div className="mt-6 flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setSettings({ style: preview })
              toast(`${meta.name} is now on your overlay`)
            }}
            className={`flex h-[52px] items-center gap-2 rounded-full px-[26px] text-[16px] font-semibold transition ${selected ? 'bg-white/[0.14] text-white' : 'bg-white text-black hover:bg-white/90'}`}
          >
            {selected ? (
              <>
                <Check className="h-[17px] w-[17px]" strokeWidth={2.6} /> Selected
              </>
            ) : (
              'Select'
            )}
          </button>
          <button
            type="button"
            aria-pressed={pinned}
            aria-label={pinned ? `Unpin ${meta.name}` : `Pin ${meta.name}`}
            title={pinned ? 'Unpin from the tray menu' : 'Pin to the tray menu'}
            onClick={() => setSettings({ pinned: pinned ? s.pinned.filter((p) => p !== preview) : [...s.pinned, preview] })}
            className={`grid h-[52px] w-[52px] place-items-center rounded-full transition ${pinned ? 'bg-white text-accent ring-2 ring-accent/60' : 'bg-white text-black hover:bg-white/90'}`}
          >
            <Pin className="h-[19px] w-[19px]" fill="currentColor" />
          </button>
        </div>
      </div>

      <div className="absolute bottom-[18px] left-1/2 z-10 flex -translate-x-1/2 gap-[11px]" role="tablist" aria-label="Styles">
        {STYLES.map((st, i) => (
          <button
            key={st.id}
            type="button"
            role="tab"
            aria-selected={i === index}
            aria-label={st.name}
            onClick={() => ui.set({ preview: st.id })}
            className={`h-[7px] w-[7px] rounded-full transition ${i === index ? 'scale-110 bg-white' : 'bg-white/35 hover:bg-white/60'}`}
          />
        ))}
      </div>
    </section>
  )
}

function Tile({ id, scrollTop }: { id: StyleId; scrollTop: () => void }) {
  const ref = useRef<HTMLButtonElement>(null)
  const inView = useInView(ref, { margin: '200px 0px' })
  const s = useSettings()
  const preview = useUi((u) => u.preview)
  const meta = STYLE_BY_ID[id]
  const selected = s.style === id
  return (
    <div>
      <button
        ref={ref}
        type="button"
        aria-label={`Preview ${meta.name}`}
        onClick={() => {
          ui.set({ preview: id })
          scrollTop()
        }}
        className={`group relative block aspect-[16/10] w-full overflow-hidden rounded-[18px] bg-zinc-900 ring-offset-2 ring-offset-black transition ${selected ? 'ring-2 ring-accent' : preview === id ? 'ring-2 ring-white/50' : 'hover:ring-1 hover:ring-white/25'}`}
      >
        {inView && <StylePreview styleId={id} mini />}
        {s.pinned.includes(id) && (
          <span className="absolute left-3 top-3 grid h-[30px] w-[30px] place-items-center rounded-full bg-white text-black shadow">
            <Pin className="h-[14px] w-[14px]" fill="currentColor" />
          </span>
        )}
      </button>
      <div className="mt-[10px] flex items-center justify-between px-1">
        <span className="text-[14px] font-semibold text-white/90">{meta.name}</span>
        {selected && <span className="text-[12px] font-medium text-accent">On overlay</span>}
      </div>
    </div>
  )
}

export function StylesView() {
  const scroller = useRef<HTMLDivElement>(null)
  const scrollTop = () => scroller.current?.scrollTo({ top: 0, behavior: 'smooth' })
  return (
    <div ref={scroller} className="scroll-thin h-full overflow-y-auto">
      <Hero />
      <section aria-label="All styles" className="px-[56px] pb-16 pt-6">
        <h2 className="text-[26px] font-bold tracking-[-0.01em] text-white">All styles</h2>
        {GROUPS.map((g) => (
          <div key={g.name} className="mt-7">
            <div className="mb-4 flex items-baseline gap-3">
              <h3 className="text-[16px] font-semibold text-white/90">{g.name}</h3>
              <span className="text-[13.5px] text-white/45">{g.blurb}</span>
            </div>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-x-5 gap-y-6">
              {STYLES.filter((x) => x.group === g.name).map((x) => (
                <Tile key={x.id} id={x.id} scrollTop={scrollTop} />
              ))}
            </div>
          </div>
        ))}
      </section>
    </div>
  )
}
