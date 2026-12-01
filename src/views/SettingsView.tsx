import { RotateCcw } from 'lucide-react'
import type { ReactNode } from 'react'
import { StylePreview } from '../viz'
import { ColorWell, Row, Segmented, Slider, Switch } from '../components/controls'
import { FontPanel, OffsetNudge } from '../components/Panels'
import { DisplayPicker, PlacementControls, TransparencyControl } from '../components/Placement'
import { GROUPS, STYLES, STYLE_BY_ID } from '../lib/styles'
import { resetAll, setSettings, useSettings, type BgMode, type Entrance, type Speed } from '../lib/settings'
import { resetLyricColors, setThemeColor, setType, useThemeColor, useThemeType } from '../theme/store'
import { toast, ui } from '../lib/ui'
import { BrokenHeart } from '../brand/BrokenHeart'
import { isDesktop } from '../lib/desktop'
import { MusicServices } from '../components/MusicServices'

function Section({ id, title, hint, children }: { id: string; title: string; hint?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mb-10">
      <h2 id={id} className="text-[17px] font-bold tracking-[-0.01em] text-white">
        {title}
      </h2>
      {hint && <p className="mt-1 text-[13px] text-white/45">{hint}</p>}
      <div className="mt-3 divide-y divide-white/[0.06] rounded-[18px] bg-white/[0.035] px-5">{children}</div>
    </section>
  )
}

function StylePicker() {
  const s = useSettings()
  return (
    <div className="py-4">
      {GROUPS.map((g) => (
        <div key={g.name} className="mb-3 last:mb-0">
          <div className="mb-2 text-[12.5px] font-medium text-white/45">{g.name}</div>
          <div role="radiogroup" aria-label={g.name} className="flex flex-wrap gap-2">
            {STYLES.filter((x) => x.group === g.name).map((x) => {
              const on = s.style === x.id
              return (
                <button
                  key={x.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => {
                    setSettings({ style: x.id })
                    ui.set({ preview: x.id })
                  }}
                  className={`rounded-full px-[14px] py-[7px] text-[13.5px] font-medium transition-colors ${on ? 'bg-white text-black' : 'bg-white/[0.07] text-white/80 hover:bg-white/[0.12]'}`}
                >
                  {x.name}
                </button>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}

export function SettingsView() {
  const s = useSettings()
  const size = useThemeType('size')
  const textC = useThemeColor('text')
  const hiC = useThemeColor('highlight')
  const secC = useThemeColor('secondary')
  const bgC = useThemeColor('background')
  const gA = useThemeColor('gradientA')
  const gB = useThemeColor('gradientB')
  const meta = STYLE_BY_ID[s.style]
  return (
    <div className="grid h-full grid-cols-[minmax(460px,1fr)_minmax(380px,0.85fr)]">
      <div className="scroll-thin h-full overflow-y-auto px-[56px] pb-16 pt-10">
        <h1 className="font-display text-[34px] font-extrabold tracking-[-0.035em]">Settings</h1>
        <p className="mb-9 mt-1 text-[14px] text-white/50">Changes apply straight away and are saved on this PC.</p>

        <Section id="set-music" title="Music services" hint="Play music in the app you already use. Broken’s Player follows it and shows the lyrics.">
          <MusicServices />
        </Section>

        <Section id="set-style" title="Visualisation" hint="The style your overlay shows. Browse them all on the Styles page.">
          <StylePicker />
        </Section>

        <Section id="set-text" title="Text">
          <div className="py-3">
            <div className="mb-2 text-[14px] font-medium text-white/92">Font</div>
            <div className="-mx-2">
              <FontPanel columns={2} />
            </div>
          </div>
          <Row title="Font size" hint={`${size}%`}>
            <div className="flex w-[240px] items-center gap-3">
              <span className="text-[12px] font-semibold text-white/60">A</span>
              <Slider label="Font size" value={size} min={70} max={150} onChange={(v) => setType(null, 'size', v)} />
              <span className="text-[19px] font-semibold text-white/60">A</span>
            </div>
          </Row>
        </Section>

        <Section id="set-colour" title="Colours" hint={meta.ownColours ? `${meta.name} keeps its own colours; these apply to the other styles.` : undefined}>
          <Row title="Match the album cover" hint="Colours follow whatever is playing.">
            <Switch label="Match the album cover" checked={s.matchAlbum} onChange={(v) => setSettings({ matchAlbum: v })} />
          </Row>
          <div className={s.matchAlbum ? 'pointer-events-none opacity-40' : undefined}>
            <Row title="Lyric text">
              <ColorWell label="Lyric text" value={textC} onChange={(v) => setThemeColor('text', v)} />
            </Row>
            <Row title="Highlight" hint="The word being sung.">
              <ColorWell label="Highlight" value={hiC} onChange={(v) => setThemeColor('highlight', v)} />
            </Row>
            <Row title="Secondary text">
              <ColorWell label="Secondary text" value={secC} onChange={(v) => setThemeColor('secondary', v)} />
            </Row>
          </div>
          <Row title="Reset colours">
            <button type="button" onClick={resetLyricColors} className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-[7px] text-[13px] font-semibold hover:bg-white/15">
              <RotateCcw className="h-[13px] w-[13px]" /> Reset
            </button>
          </Row>
        </Section>

        <Section id="set-bg" title="Background">
          <Row title="Backdrop">
            <Segmented<BgMode>
              label="Backdrop"
              value={s.bgMode}
              onChange={(v) => setSettings({ bgMode: v })}
              options={[
                { value: 'album', label: 'Album glow' },
                { value: 'gradient', label: 'Gradient' },
                { value: 'solid', label: 'Solid' },
                { value: 'black', label: 'Theme' },
              ]}
            />
          </Row>
          {(s.bgMode === 'solid' || s.bgMode === 'gradient') && (
            <Row title={s.bgMode === 'solid' ? 'Colour' : 'From'}>
              <ColorWell label="Background colour" value={s.bgMode === 'solid' ? bgC : gA} onChange={(v) => setThemeColor(s.bgMode === 'solid' ? 'background' : 'gradientA', v)} presets={['#000000', '#101418', '#1a1020', '#0d1b2a', '#1b2a1f', '#2a1a10']} />
            </Row>
          )}
          {s.bgMode === 'gradient' && (
            <Row title="To">
              <ColorWell label="Gradient end colour" value={gB} onChange={(v) => setThemeColor('gradientB', v)} presets={['#3b1d4a', '#1d4f9c', '#b23a48', '#2f6b4f', '#5b2a86', '#f6a96b']} />
            </Row>
          )}
          <Row title="Darken" hint={`${s.dim}%`}>
            <div className="w-[200px]">
              <Slider label="Darken backdrop" value={s.dim} min={0} max={80} onChange={(v) => setSettings({ dim: v })} />
            </div>
          </Row>
          <Row title="Film grain">
            <Switch label="Film grain" checked={s.grain} onChange={(v) => setSettings({ grain: v })} />
          </Row>
        </Section>

        <Section id="set-overlay" title="Overlay" hint="The floating lyrics window that sits over everything else.">
          <TransparencyControl />
          <PlacementControls />
          <Row title="Show lyrics over other windows">
            <Switch label="Show lyrics over other windows" checked={s.showOverWindows} onChange={(v) => setSettings({ showOverWindows: v })} />
          </Row>
          <Row title="Hide during full-screen games and video">
            <Switch label="Hide during full-screen games and video" checked={s.hideInFullscreenApps} onChange={(v) => setSettings({ hideInFullscreenApps: v })} />
          </Row>
          <Row title="Keep the screen awake while music plays">
            <Switch label="Keep the screen awake while music plays" checked={s.keepAwake} onChange={(v) => setSettings({ keepAwake: v })} />
          </Row>
        </Section>

        <Section id="set-display" title="Display" hint="Which screen the overlay appears on.">
          <div className="py-4">
            <DisplayPicker />
          </div>
        </Section>

        <Section id="set-motion" title="Animation">
          <Row title="Words arrive by">
            <Segmented<Entrance>
              label="Word entrance"
              value={s.entrance}
              onChange={(v) => setSettings({ entrance: v })}
              options={[
                { value: 'fade', label: 'Fading' },
                { value: 'rise', label: 'Rising' },
                { value: 'blur', label: 'Focusing' },
                { value: 'pop', label: 'Popping' },
              ]}
            />
          </Row>
          <Row title="Speed">
            <Segmented<Speed>
              label="Animation speed"
              value={s.speed}
              onChange={(v) => setSettings({ speed: v })}
              options={[
                { value: 'calm', label: 'Calm' },
                { value: 'normal', label: 'Normal' },
                { value: 'snappy', label: 'Snappy' },
              ]}
            />
          </Row>
          <Row title="Glow on the sung word">
            <Switch label="Glow on the sung word" checked={s.glow} onChange={(v) => setSettings({ glow: v })} />
          </Row>
          <Row title="Reduce motion" hint="Keeps words still and swaps movement for fades.">
            <Switch label="Reduce motion" checked={s.reduceMotion} onChange={(v) => setSettings({ reduceMotion: v })} />
          </Row>
        </Section>

        <Section id="set-timing" title="Lyric timing" hint="Shift the words if they land early or late.">
          <Row title="Offset">
            <OffsetNudge />
          </Row>
        </Section>

        <section aria-labelledby="set-about" className="mb-10" data-testid="about">
          <h2 id="set-about" className="text-[17px] font-bold tracking-[-0.01em] text-white">
            About
          </h2>
          <div className="mt-3 flex items-center gap-6 rounded-[18px] bg-white/[0.035] px-6 py-6">
            <BrokenHeart size={76} />
            <div className="min-w-0">
              <div className="font-display text-[24px] font-extrabold tracking-[-0.03em] text-white">Broken’s Player</div>
              <div className="mt-[2px] text-[13px] tabular-nums text-white/50">
                Version {__APP_VERSION__} · {isDesktop ? 'Windows desktop' : 'Browser preview'}
              </div>
              <p className="mt-3 max-w-[440px] text-[13px] leading-[1.5] text-white/45">
                Lyrics that light one word at a time. Broken’s Player never plays audio itself: it follows the music app you choose and shows lyrics from LRCLIB. The demo songs are original placeholders.
              </p>
            </div>
          </div>
        </section>

        <button
          type="button"
          onClick={() => {
            resetAll()
            toast('All settings were reset')
          }}
          className="rounded-full border border-white/15 px-5 py-[9px] text-[13.5px] font-semibold text-white/80 hover:bg-white/[0.06]"
        >
          Reset all settings
        </button>
      </div>

      <aside aria-label="Preview" className="scroll-thin h-full overflow-y-auto border-l border-white/[0.06] p-6">
        <div className="sticky top-6">
          <div className="mb-3 flex items-baseline justify-between">
            <span className="text-[14px] font-semibold text-white/90">Preview</span>
            <span className="text-[13px] text-white/45">{meta.name}</span>
          </div>
          <div className="relative aspect-[16/10] overflow-hidden rounded-[20px] bg-zinc-900 ring-1 ring-white/10">
            <StylePreview styleId={s.style} />
          </div>
          <div className="mt-6 mb-3 text-[14px] font-semibold text-white/90">On the desktop</div>
          <div className="relative aspect-[16/10] overflow-hidden rounded-[20px] ring-1 ring-white/10">
            <MiniDesktop />
          </div>
        </div>
      </aside>
    </div>
  )
}

/** A small desktop showing where the overlay will sit and how see-through it is. */
export function MiniDesktop({ large = false }: { large?: boolean }) {
  const s = useSettings()
  const col = s.anchor[1] === 'l' ? 0 : s.anchor[1] === 'c' ? 1 : 2
  const row = s.anchor[0] === 't' ? 0 : s.anchor[0] === 'm' ? 1 : 2
  // Overlay is 16:9; the desktop is 16:9 (large) or 16:10 (settings column).
  const w = 34 * s.overlayScale
  const h = w * (large ? 1 : 0.9)
  const left = [3, 50 - w / 2, 97 - w][col] + (s.offsetX / 1920) * 100
  const top = [4, 45 - h / 2, 88 - h][row] + (s.offsetY / 1080) * 100
  return (
    <div className="absolute inset-0" style={{ background: 'radial-gradient(120% 90% at 20% 10%, #3a5a8c 0%, #1c2740 45%, #0b0f1a 100%)' }}>
      <div className="absolute left-[8%] top-[12%] h-[34%] w-[38%] rounded-[6px] bg-[#202020]/90 shadow-lg ring-1 ring-white/10">
        <div className="h-[10%] min-h-[6px] rounded-t-[6px] bg-white/[0.06]" />
      </div>
      <div className="absolute right-[10%] top-[28%] h-[30%] w-[30%] rounded-[6px] bg-[#f3f3f3]/90 shadow-lg" />
      <div
        className="absolute overflow-hidden rounded-[10px] ring-1 ring-white/20 transition-[left,top,width,height] duration-300"
        style={{ left: `${left}%`, top: `${top}%`, width: `${w}%`, height: `${h}%` }}
      >
        <StylePreview styleId={s.style} mini={!large} backdropOpacity={s.transparency / 100} />
      </div>
      <div className="absolute inset-x-0 bottom-0 flex h-[7%] min-h-[10px] items-center justify-center gap-[1.2%] bg-[#1c1c1c]/85 backdrop-blur">
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} className={`aspect-square h-[55%] rounded-[3px] ${i === 0 ? 'bg-[#0078d4]' : 'bg-white/25'}`} />
        ))}
      </div>
    </div>
  )
}
