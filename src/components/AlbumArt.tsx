import type { Track } from '../lib/tracks'

const initials = (t: string) =>
  t
    .replace(/[([].*$/, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => [...w][0]?.toUpperCase() ?? '')
    .join('')

/** Generated cover art. Live songs get initials: no artwork is read from the player. */
export function AlbumArt({ track, size = 48, className = '' }: { track: Track; size?: number; className?: string }) {
  const [deep, mid, light] = track.palette
  const id = `art-${track.id.replace(/[^a-z0-9_-]/gi, '_')}`
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={`shrink-0 rounded-[6px] ${className}`} role="img" aria-label={`${track.album} cover`}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={mid} />
          <stop offset="1" stopColor={deep} />
        </linearGradient>
      </defs>
      <rect width="100" height="100" fill={`url(#${id})`} />
      {track.art === 'sun' && (
        <>
          <circle cx="50" cy="58" r="24" fill={light} />
          <rect y="62" width="100" height="38" fill={deep} opacity="0.85" />
          {[68, 76, 84, 92].map((y, i) => (
            <rect key={y} x={22 + i * 4} y={y} width={56 - i * 8} height="2.5" fill={light} opacity={0.6 - i * 0.12} />
          ))}
        </>
      )}
      {track.art === 'rings' && (
        <>
          {[34, 26, 18, 10].map((r, i) => (
            <circle key={r} cx="50" cy="50" r={r} fill="none" stroke={light} strokeWidth="1.6" opacity={0.35 + i * 0.18} />
          ))}
          <circle cx="76" cy="30" r="4" fill={track.accent} />
        </>
      )}
      {track.art === 'bars' && (
        <>
          {Array.from({ length: 9 }, (_, i) => (
            <rect key={i} x={12 + i * 8.6} y={70 - ((i * 37) % 44)} width="4.5" height={18 + ((i * 37) % 44)} rx="2" fill={light} opacity="0.85" />
          ))}
          <circle cx="74" cy="26" r="9" fill={track.accent} opacity="0.9" />
        </>
      )}
      {track.art === 'mono' && (
        <text x="50" y="62" textAnchor="middle" fontSize="34" fontWeight="700" fill={light} opacity="0.9" fontFamily="'Bricolage Grotesque Variable', sans-serif">
          {initials(track.title)}
        </text>
      )}
      {track.art === 'arch' && (
        <>
          <path d="M26 100 V52 a24 24 0 0 1 48 0 V100 Z" fill={light} opacity="0.9" />
          <path d="M36 100 V56 a14 14 0 0 1 28 0 V100 Z" fill={deep} />
          <circle cx="50" cy="36" r="3" fill={track.accent} />
        </>
      )}
    </svg>
  )
}
