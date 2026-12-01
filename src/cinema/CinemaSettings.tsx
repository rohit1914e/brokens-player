import { useEffect } from 'react'
import { Row, Segmented, Slider, Switch } from '../components/controls'
import { useDisplays } from '../components/Panels'
import { setSettings, useSettings, type CinemaQuality, type LyricMode, type LyricPos } from '../lib/settings'
import { isDesktop, role } from '../lib/desktop'
import { startAudio, stopAudio, useAudioMessage, useAudioStatus } from './reactive'

/** Keeps the audio analyser in step with the "React to the music" setting. */
export function useAudioReaction() {
  const on = useSettings().cinemaAudio
  useEffect(() => {
    if (on) void startAudio()
    else stopAudio()
  }, [on])
}

export function ReactiveBadge() {
  const s = useSettings()
  const status = useAudioStatus()
  const live = s.cinemaAudio && status === 'live'
  return (
    <div className="flex items-center gap-2 text-[12px]" data-testid="reactive-source">
      <span className={`h-[7px] w-[7px] rounded-full ${live ? 'bg-accent' : 'bg-white/30'}`} />
      <span className="text-white/60">{live ? 'Reacting to the real audio' : 'Following lyric timing (no audio analysed)'}</span>
    </div>
  )
}

/** Scene settings: lyrics, look, performance and monitor. Used in full screen and on the Cinema page. */
export function CinemaSettingsPanel({ compact = false }: { compact?: boolean }) {
  const s = useSettings()
  const status = useAudioStatus()
  const message = useAudioMessage()
  const displays = useDisplays()
  const pad = compact ? 'px-5' : 'px-5'
  return (
    <div className={`divide-y divide-white/[0.06] ${pad} py-1`} data-testid="cinema-settings">
      <Row title="Lyrics">
        <Switch label="Show lyrics" checked={s.cinemaShowLyrics} onChange={(v) => setSettings({ cinemaShowLyrics: v })} />
      </Row>
      <div className="py-3">
        <div className="mb-2 text-[13px] text-white/70">Presentation</div>
        <Segmented<LyricMode>
          label="Lyric presentation"
          value={s.cinemaLyricMode}
          onChange={(v) => setSettings({ cinemaLyricMode: v })}
          options={[
            { value: 'minimal', label: 'Minimal' },
            { value: 'cinematic', label: 'Cinematic' },
            { value: 'immersive', label: 'Immersive' },
          ]}
        />
      </div>
      <div className="py-3">
        <div className="mb-2 text-[13px] text-white/70">Position</div>
        <Segmented<LyricPos>
          label="Lyric position"
          value={s.cinemaLyricPos}
          onChange={(v) => setSettings({ cinemaLyricPos: v })}
          options={[
            { value: 'auto', label: 'Scene' },
            { value: 'top', label: 'Top' },
            { value: 'center', label: 'Centre' },
            { value: 'bottom', label: 'Bottom' },
          ]}
        />
      </div>
      <Row title="Lyric size" hint={`${s.cinemaLyricSize}%`}>
        <div className="w-[150px]">
          <Slider label="Lyric size" value={s.cinemaLyricSize} min={60} max={170} step={5} onChange={(v) => setSettings({ cinemaLyricSize: v })} />
        </div>
      </Row>
      <Row title="Track info">
        <Switch label="Show track info" checked={s.cinemaShowTrack} onChange={(v) => setSettings({ cinemaShowTrack: v })} />
      </Row>

      <div className="py-3">
        <Row title="React to the music" hint="Analyses what Windows is playing. Nothing is recorded or sent anywhere.">
          <Switch
            label="React to the music"
            checked={s.cinemaAudio}
            onChange={(v) => setSettings({ cinemaAudio: v })}
          />
        </Row>
        <ReactiveBadge />
        {s.cinemaAudio && status !== 'live' && status !== 'starting' && (
          <p className="mt-2 text-[12px] leading-[1.45] text-accent/90">
            {isDesktop ? `Couldn’t open system audio${message ? `: ${message}` : ''}.` : 'Reacting to real audio needs the Windows app.'}
          </p>
        )}
      </div>

      <div className="py-3">
        <div className="mb-2 text-[13px] text-white/70">Quality</div>
        <Segmented<CinemaQuality>
          label="Quality"
          value={s.cinemaQuality}
          onChange={(v) => setSettings({ cinemaQuality: v })}
          options={[
            { value: 'auto', label: 'Auto' },
            { value: 'low', label: 'Low' },
            { value: 'medium', label: 'Med' },
            { value: 'high', label: 'High' },
            { value: 'ultra', label: 'Ultra' },
          ]}
        />
      </div>
      <div className="py-3">
        <div className="mb-2 text-[13px] text-white/70">Frame rate cap</div>
        <Segmented<string>
          label="Frame rate cap"
          value={String(s.cinemaFps)}
          onChange={(v) => setSettings({ cinemaFps: Number(v) })}
          options={[
            { value: '30', label: '30' },
            { value: '60', label: '60' },
            { value: '120', label: '120' },
            { value: '0', label: 'Display' },
          ]}
        />
      </div>
      <Row title="Render resolution" hint={`${Math.round(s.cinemaScale * 100)}%`}>
        <div className="w-[150px]">
          <Slider label="Render resolution" value={s.cinemaScale} min={0.4} max={1} step={0.05} onChange={(v) => setSettings({ cinemaScale: v })} />
        </div>
      </Row>
      <Row title="Bloom" hint="Soft glow on bright light. High and Ultra only.">
        <Switch label="Bloom" checked={s.cinemaBloom} onChange={(v) => setSettings({ cinemaBloom: v })} />
      </Row>
      <Row title="Reduce motion">
        <Switch label="Reduce motion" checked={s.reduceMotion} onChange={(v) => setSettings({ reduceMotion: v })} />
      </Row>

      {isDesktop && displays.length > 0 && (
        <div className="py-3">
          <div className="mb-2 text-[13px] text-white/70">Full-screen monitor</div>
          <select
            aria-label="Full-screen monitor"
            value={s.cinemaDisplay ?? ''}
            onChange={(e) => {
              const id = e.target.value ? Number(e.target.value) : null
              setSettings({ cinemaDisplay: id })
              if (role === 'cinema') void window.desktop?.cinema.open(id)
            }}
            className="w-full rounded-[10px] bg-white/[0.06] px-3 py-2 text-[13px] text-white outline-none ring-1 ring-white/10"
          >
            <option value="">Same as the app window</option>
            {displays.map((d) => (
              <option key={d.id} value={d.id}>
                {d.label} — {d.width}×{d.height}
                {d.primary ? ' (main)' : ''}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  )
}
