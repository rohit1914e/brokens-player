import { motion } from 'framer-motion'
import { AudioLines, Check, MonitorSpeaker, Music2, Sparkles, type LucideIcon } from 'lucide-react'
import { SERVICES, useLive, type MusicSource, type ServiceId } from '../lib/media'
import { setSettings, useSetting } from '../lib/settings'
import { desktop, isDesktop } from '../lib/desktop'
import { lyricsLabel } from './LiveStatus'
import { toast } from '../lib/ui'

const ICONS: Record<ServiceId, LucideIcon> = { spotify: AudioLines, 'apple-music': Music2, any: MonitorSpeaker }

/**
 * Settings › Music services. Picking a service starts music detection right away:
 * Broken's Player reads the Windows media session for that app. No sign-in is
 * involved, and nothing is shown as connected until Windows actually reports it.
 */
export function MusicServices() {
  const source = useSetting('musicSource')
  const media = useLive((l) => l.media)
  const lyrics = useLive((l) => l.lyrics)
  const np = media?.nowPlaying ?? null

  const choose = (s: MusicSource) => {
    setSettings({ musicSource: s })
    toast(s === 'demo' ? 'Music detection turned off' : `Following ${SERVICES.find((x) => x.id === s)?.name}`)
  }

  return (
    <div className="py-4" data-testid="music-services">
      {!isDesktop && (
        <p className="mb-3 rounded-[12px] bg-white/[0.05] px-4 py-3 text-[13px] text-white/60">
          Music detection works in the Windows app. This browser preview can only play the demo songs.
        </p>
      )}
      <div role="radiogroup" aria-label="Music service" className="grid grid-cols-1 gap-2 xl:grid-cols-3">
        {SERVICES.map((svc) => {
          const on = source === svc.id
          const Icon = ICONS[svc.id]
          const detected = svc.id === 'any' ? Boolean(media?.sessions.length) : Boolean(media?.sessions.some((x) => x.services.includes(svc.id)))
          return (
            <button
              key={svc.id}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={!isDesktop}
              onClick={() => choose(svc.id)}
              className={`relative rounded-[14px] p-4 text-left transition-colors disabled:opacity-40 ${on ? 'bg-white/[0.09] ring-1 ring-white/30' : 'bg-white/[0.04] hover:bg-white/[0.07]'}`}
            >
              <div className="flex items-center justify-between">
                <span className="grid h-[32px] w-[32px] place-items-center rounded-[9px] bg-white/[0.08]">
                  <Icon className="h-[17px] w-[17px] text-white/85" />
                </span>
                {on && (
                  <motion.span initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="grid h-[20px] w-[20px] place-items-center rounded-full bg-accent">
                    <Check className="h-3 w-3 text-white" strokeWidth={3} />
                  </motion.span>
                )}
              </div>
              <div className="mt-3 text-[14.5px] font-semibold text-white">{svc.name}</div>
              <div className="mt-[2px] text-[12.5px] leading-[1.4] text-white/45">{svc.blurb}</div>
              {source !== 'demo' && (
                <div className={`mt-2 text-[12px] font-medium ${detected ? 'text-[#30d158]' : 'text-white/35'}`}>{detected ? 'Detected on this PC' : 'Not running'}</div>
              )}
            </button>
          )
        })}
      </div>

      <div className="mt-3 flex items-center justify-between rounded-[14px] bg-white/[0.03] px-4 py-3">
        <div className="flex items-center gap-3">
          <Sparkles className="h-4 w-4 text-white/50" />
          <div>
            <div className="text-[14px] font-medium text-white/90">Demo songs</div>
            <div className="text-[12.5px] text-white/45">Built-in sample songs. Music detection stays off.</div>
          </div>
        </div>
        <button
          type="button"
          role="radio"
          aria-checked={source === 'demo'}
          onClick={() => choose('demo')}
          className={`rounded-full px-4 py-[7px] text-[13px] font-semibold ${source === 'demo' ? 'bg-white text-black' : 'bg-white/10 text-white/85 hover:bg-white/15'}`}
        >
          {source === 'demo' ? 'In use' : 'Use demo songs'}
        </button>
      </div>

      {source !== 'demo' && isDesktop && (
        <div className="mt-4 rounded-[14px] border border-white/[0.07] px-4 py-4" data-testid="detection-status" aria-live="polite">
          {media?.reader === 'error' ? (
            <div className="text-[13.5px] text-accent">{media.error}</div>
          ) : !media || media.reader !== 'running' ? (
            <div className="text-[13.5px] text-white/55">Starting music detection…</div>
          ) : np ? (
            <>
              <div className="text-[12px] font-medium text-white/45">Now playing in {np.appName}</div>
              <div className="mt-1 text-[15px] font-semibold text-white" data-testid="detected-title">
                {np.title}
              </div>
              <div className="text-[13px] text-white/60">{[np.artist, np.album].filter(Boolean).join(' — ')}</div>
              <div className="mt-2 text-[12.5px] text-white/45">
                {np.status === 'playing' ? 'Playing' : np.status === 'paused' ? 'Paused' : 'Stopped'}
                {np.positionReliable ? '' : ' · this app reports no usable position, so timing may drift'}
                {lyricsLabel(lyrics) ? ` · ${lyricsLabel(lyrics)}` : ''}
              </div>
            </>
          ) : (
            <div className="text-[13.5px] text-white/55">
              Nothing playing yet. Open {source === 'any' ? 'a music app' : SERVICES.find((x) => x.id === source)?.name} and press play.
              {media.sessions.length > 0 && source !== 'any' && (
                <span className="mt-1 block text-[12.5px] text-white/40">
                  Also playing: {media.sessions.map((x) => x.appName).join(', ')}. Choose “Any app” to follow it.
                </span>
              )}
            </div>
          )}
        </div>
      )}

      <details className="mt-4 text-[12.5px] leading-[1.5] text-white/45">
        <summary className="cursor-default text-white/60">How this works</summary>
        <p className="mt-2">
          Broken’s Player doesn’t sign in to Spotify or Apple Music and never plays audio. It reads the song details Windows already shows in its media
          controls (title, artist, album, play state, position), then looks up timed lyrics on LRCLIB, an open lyrics database. Lyrics are cached on this
          PC. Spotify’s developer policy doesn’t allow syncing its content with visuals through its API, so the Spotify Web API isn’t used. Album artwork
          isn’t read.
        </p>
        {isDesktop && (
          <button type="button" onClick={() => void desktop?.lyrics.clearCache().then(() => toast('Lyrics cache cleared'))} className="mt-2 rounded-full bg-white/10 px-3 py-[5px] text-[12px] font-semibold text-white/80 hover:bg-white/15">
            Clear lyrics cache
          </button>
        )}
      </details>
    </div>
  )
}
