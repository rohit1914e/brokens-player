import { AnimatePresence, motion } from 'framer-motion'
import { useCursor, useTrack } from '../lib/playback'
import { FONT_BY_ID, useSettings } from '../lib/settings'
import { useLive } from '../lib/media'
import { lyricsLabel } from '../components/LiveStatus'
import type { ResolvedLook } from '../theme/types'
import { withAlpha } from '../theme/color'

/**
 * Lyrics over a cinematic scene. Three presentations:
 *  minimal   - only the line being sung
 *  cinematic - previous and next lines around it
 *  immersive - very large type, current word carried by light
 */
export function CinemaLyrics({ anchor, look }: { anchor: 'center' | 'lower' | 'upper'; look: ResolvedLook }) {
  const s = useSettings()
  const track = useTrack()
  const { line, word } = useCursor()
  const lyrics = useLive((l) => l.lyrics)
  const ty = look.type
  const c = look.colors
  const font = FONT_BY_ID[ty.font]
  const textShadow = ty.shadow > 0 ? `0 0.25vmin ${1.2 + ty.shadow * 2}vmin ${withAlpha(c.shadow, ty.shadow)}` : undefined
  const pos = s.cinemaLyricPos === 'auto' ? (anchor === 'lower' ? 'bottom' : anchor === 'upper' ? 'top' : 'center') : s.cinemaLyricPos
  const k = (s.cinemaLyricSize / 100) * (ty.size / 100)
  const mode = s.cinemaLyricMode
  const dur = s.reduceMotion ? 0 : 0.6 / Math.max(0.2, look.anim.speed)

  if (!s.cinemaShowLyrics) return null
  if (!track.lines.length) {
    const note = track.title ? lyricsLabel(lyrics) : ''
    return note ? (
      <div className="pointer-events-none absolute inset-x-0 bottom-[12vh] text-center text-[1.4vmin] tracking-[0.02em] text-white/45" data-testid="cinema-lyrics-note">
        {note}
      </div>
    ) : null
  }

  const cur = track.lines[line]
  const prev = track.lines[line - 1]
  const next = track.lines[line + 1]
  const base = (mode === 'immersive' ? 6.2 : mode === 'cinematic' ? 3.5 : 3.9) * k
  const justify = pos === 'top' ? 'justify-start pt-[14vh]' : pos === 'bottom' ? 'justify-end pb-[14vh]' : 'justify-center'

  return (
    <div className={`pointer-events-none absolute inset-0 flex flex-col items-center px-[8vw] text-center ${justify}`} data-testid="cinema-lyrics" data-mode={mode}>
      {mode === 'cinematic' && (
        <AnimatePresence mode="popLayout" initial={false}>
          {prev && (
            <motion.div
              key={`p-${track.id}-${prev.index}`}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: ty.opacity, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: dur }}
              className="mb-[1.6vmin]"
              style={{ fontFamily: font.stack, fontWeight: Math.max(300, ty.weight - 150), fontSize: `${base * 0.52}vmin`, color: c.previous, letterSpacing: `${ty.letterSpacing / 100}em`, textShadow, filter: look.anim.blur > 0 ? `blur(${0.4 * look.anim.blur}px)` : undefined }}
            >
              {prev.text}
            </motion.div>
          )}
        </AnimatePresence>
      )}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={`c-${track.id}-${cur.index}`}
          initial={{ opacity: 0, y: 14, filter: 'blur(10px)' }}
          animate={{ opacity: ty.opacity, y: 0, filter: 'blur(0px)' }}
          exit={{ opacity: 0, y: -10, filter: 'blur(8px)' }}
          transition={{ duration: dur, ease: [0.2, 0.7, 0.2, 1] }}
          className="max-w-[86vw]"
          style={{
            fontFamily: font.stack,
            fontWeight: mode === 'immersive' ? Math.max(ty.weight, 700) : ty.weight,
            fontSize: `${base}vmin`,
            lineHeight: ty.lineHeight,
            letterSpacing: `${(mode === 'immersive' ? -3 : -1) / 100 + ty.letterSpacing / 100}em`,
            textShadow,
          }}
          data-testid="cinema-current-line"
        >
          {cur.words.map((w, i) => {
            const st = i < word ? 'past' : i === word ? 'current' : 'future'
            return (
              <motion.span
                key={i}
                initial={false}
                animate={{
                  opacity: st === 'future' && mode === 'immersive' ? 0.6 : 1,
                  color: st === 'current' ? withAlpha(c.highlight, 1) : st === 'past' ? withAlpha(c.text, 1) : withAlpha(c.upcoming, 1),
                  textShadow:
                    st === 'current' && ty.glow > 0
                      ? `0 0 ${(mode === 'immersive' ? 4 : 2.4) * ty.glow}vmin ${withAlpha(c.glow ?? c.highlight, 0.67)}, 0 0 0.3vmin ${withAlpha(c.highlight, 1)}`
                      : '0 0 0vmin rgba(0,0,0,0)',
                }}
                transition={{ duration: s.reduceMotion ? 0 : 0.28 }}
                className="inline-block"
                data-state={st}
              >
                {w.text}
                {i < cur.words.length - 1 ? ' ' : ''}
              </motion.span>
            )
          })}
        </motion.div>
      </AnimatePresence>
      {mode === 'cinematic' && (
        <AnimatePresence mode="popLayout" initial={false}>
          {next && (
            <motion.div
              key={`n-${track.id}-${next.index}`}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: ty.opacity, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: dur }}
              className="mt-[1.8vmin]"
              style={{ fontFamily: font.stack, fontWeight: Math.max(300, ty.weight - 150), fontSize: `${base * 0.52}vmin`, color: c.upcoming, letterSpacing: `${ty.letterSpacing / 100}em`, textShadow }}
            >
              {next.text}
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </div>
  )
}
