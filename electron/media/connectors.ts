import type { ServiceId } from './types'

/**
 * A music service Broken's Player can follow. Connectors do not talk to the
 * service's servers: they recognise the service's desktop app among the Windows
 * media sessions (see WindowsMediaSessionConnector). Add a service by adding a
 * connector with the app's AppUserModelID pattern.
 */
export interface MusicConnector {
  id: ServiceId
  name: string
  /** Does this Windows media session belong to the service? */
  matches(appId: string): boolean
}

/** Spotify for Windows (classic installer: "Spotify.exe"; Microsoft Store: "SpotifyAB.SpotifyMusic_…"). */
export const SpotifyConnector: MusicConnector = {
  id: 'spotify',
  name: 'Spotify',
  matches: (appId) => /spotify/i.test(appId),
}

/** Apple Music for Windows ("AppleInc.AppleMusicWin_…"), and iTunes for older setups. */
export const AppleMusicConnector: MusicConnector = {
  id: 'apple-music',
  name: 'Apple Music',
  matches: (appId) => /AppleInc\.AppleMusic|AppleMusic|itunes/i.test(appId),
}

/** Whatever Windows considers the current media session: browsers, other players, future services. */
export const AnyAppConnector: MusicConnector = {
  id: 'any',
  name: 'Any app',
  matches: () => true,
}

export const CONNECTORS: MusicConnector[] = [SpotifyConnector, AppleMusicConnector, AnyAppConnector]

export function connectorFor(id: ServiceId): MusicConnector {
  return CONNECTORS.find((c) => c.id === id) ?? AnyAppConnector
}

const FRIENDLY: [RegExp, string][] = [
  [/spotify/i, 'Spotify'],
  [/AppleInc\.AppleMusic|AppleMusic/i, 'Apple Music'],
  [/itunes/i, 'iTunes'],
  [/ZuneMusic|Microsoft\.Media\.Player/i, 'Media Player'],
  [/msedge|MicrosoftEdge/i, 'Microsoft Edge'],
  [/chrome/i, 'Google Chrome'],
  [/firefox/i, 'Firefox'],
  [/brave/i, 'Brave'],
  [/opera/i, 'Opera'],
  [/vlc/i, 'VLC'],
  [/tidal/i, 'TIDAL'],
  [/deezer/i, 'Deezer'],
  [/youtube/i, 'YouTube Music'],
  [/amazon/i, 'Amazon Music'],
]

export function friendlyAppName(appId: string): string {
  for (const [re, name] of FRIENDLY) if (re.test(appId)) return name
  // "Foo.exe" -> "Foo"; "Publisher.App_hash!App" -> "App"
  const base = appId.split('!')[0].split('\\').pop() ?? appId
  return base.replace(/\.exe$/i, '').replace(/^[^.]+\./, '').replace(/_[a-z0-9]+$/i, '') || appId
}
