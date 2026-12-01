# Music services and lyrics: what's possible, and what Broken's Player does

Researched November 2026 against the services' current documentation. Broken's Player never plays audio. It follows the music app the user already uses, finds timed lyrics, and draws them.

## Summary

| Need | Spotify | Apple Music | How Broken's Player does it |
| --- | --- | --- | --- |
| Detect the playing app, title, artist, album | Web API can, but see policy | No public "now playing" API for the Windows app | Windows media session (GSMTC) |
| Play / pause / stop, track changes | Web API (policy limits) | Not available | Windows media session |
| Playback position | Web API `progress_ms` (policy limits) | Not available | Windows media session timeline, when the app reports it |
| Album artwork | Web API | Apple Music API | Not read (see "Artwork") |
| Lyrics | Not offered by the API | Not publicly available | LRCLIB |
| Syncing visuals to playback | **Prohibited** by the Developer Policy | No API for it | Done locally from the OS-reported position |

## Spotify

- **Web API, currently-playing endpoint.** It returns `progress_ms`, `is_playing` and `timestamp`, and needs OAuth with the `user-read-currently-playing` scope. Since 27 Nov 2025, redirect URIs must be HTTPS or a loopback IP literal such as `http://127.0.0.1:PORT`.
- **Development Mode (from Feb 2026).** The app owner needs Premium. New apps are limited to 5 users each. Player endpoints aren't listed as removed.
- **Developer Policy, the blocker:**
  - III.6: "Do not synchronize any sound recordings with any visual media".
  - The currently-playing endpoint repeats it: "Do not synchronize Spotify content".
  - III.5: "Do not create any product or service which is integrated with streams or content from another service". That would cover pairing it with LRCLIB lyrics.
  - IV.2: commercial use of an SDA is restricted.
- **Decision:** the Spotify Web API isn't used. The Spotify connector instead recognises the Spotify desktop app (`Spotify.exe`, or the Store package `SpotifyAB.SpotifyMusic_…`) among the Windows media sessions. Windows itself publishes this information in its media flyout. Reading it doesn't use the Spotify Platform, needs no sign-in, and involves no Spotify content beyond what the OS displays.
- **Not verified here:** Spotify isn't installed on the development PC, so the Spotify session ID pattern and the timeline quality come from public reports, not a local test. The selection logic is the same code path tested with a browser session.

Sources: [Developer Policy](https://developer.spotify.com/policy) · [Get Currently Playing Track](https://developer.spotify.com/documentation/web-api/reference/get-the-users-currently-playing-track) · [Feb 2026 Dev Mode migration guide](https://developer.spotify.com/documentation/web-api/tutorials/february-2026-migration-guide) · [Redirect URIs](https://developer.spotify.com/documentation/web-api/concepts/redirect_uri)

## Apple Music

- **Apple Music API.** It needs a developer token (Apple Developer Program, signed JWT) and covers catalog and library data. It doesn't report what the Apple Music app on Windows is playing, and I found no public lyrics endpoint. Community reports say lyrics need a privileged token.
- **Decision:** the Apple Music connector recognises the Apple Music app for Windows (`AppleInc.AppleMusicWin_…`, plus iTunes) among the Windows media sessions. The app supports the Windows media controls.
- **Not verified here:** Apple Music isn't installed on the development PC.

## Windows media session (GSMTC)

`Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager` is the public WinRT API behind the Windows media flyout. It gives, per app session:
- title, artist and album;
- play state;
- timeline: position, start, end, and the last update time;
- play/pause/skip commands.

Broken's Player reads it with a small bundled PowerShell script (`electron/media/gsmtc.ps1`), so no native module has to be compiled.

- **Position.** Apps update the timeline at play, pause, seek and track change. In between, Broken's Player extrapolates from the last update. If an app reports no usable timeline, the UI says timing may drift.
- **Verified on the development PC:** a song playing in Brave was detected, and its title, artist, album, state and duration matched what Windows reported. The position advanced in step with playback, and lyrics were fetched and visualised.

### Artwork

PowerShell 5.1 can't project the WinRT thumbnail stream. It comes back as an untyped COM object that can't be read or cast. Reading artwork would need a compiled native helper, so live songs get a generated cover with their initials instead, and the app says so.

## Lyrics: LRCLIB

[LRCLIB](https://lrclib.net/docs) is a free, open, community lyrics database. It needs no API key.

- **Endpoints used:** `GET /api/get` (exact signature: track, artist, album, duration ±2 s) and `GET /api/search`.
- **Timing levels:**
  - `syncedLyrics` is LRC with line timestamps.
  - `lyricsfile` is YAML. When `hasWordSync` is true, its `lines[].words` carry real per-word timestamps.
  - `plainLyrics` is unsynchronised text.
- **Etiquette:** Broken's Player sends an identifying `User-Agent`, makes requests one after another with a gap between them, honours `429 Retry-After`, and caches results on disk. Found lyrics are kept for 30 days and "not found" for 12 hours.
- **Matching:**
  1. Try the exact lookup.
  2. Retry with a cleaned title (dropping things like "(From …)" and "feat.") and the first artist.
  3. Search, and score candidates by title and artist overlap and duration agreement (within 4 s), preferring word sync, then line sync, then plain.
- **Timing labels in the UI:**
  - "Word-by-word timing" means real word timestamps.
  - "Line timing · word timing estimated" means the line times are real, and words are spread across the line by length.
  - "Only unsynchronised lyrics are available" means the plain text is shown and no visualisation runs.
  - "No lyrics found" and "Instrumental" are shown as such.
- **Copyright:** lyrics are third-party text. LRCLIB's docs state no content licence. Broken's Player shows them for personal use on the user's PC, attributes the source, and never redistributes them. Review this before any commercial distribution.

Other providers considered:
- **Musixmatch:** licensed, but a commercial API, and rich sync is paid. It could be added as another `LyricsProvider`.
- **Genius:** offers no lyrics through its API, and scraping isn't acceptable.
- **Unofficial NetEase or QQ endpoints:** not legitimate.

## Architecture

```
electron/media/WindowsMediaSessionConnector.ts   GSMTC reader (PowerShell process, JSON lines)
electron/media/connectors.ts                     MusicConnector: SpotifyConnector, AppleMusicConnector, AnyAppConnector
electron/media/MusicServiceManager.ts            picks the session for the chosen service -> NowPlaying
electron/lyrics/types.ts                         LyricsProvider interface
electron/lyrics/LrclibProvider.ts                LRCLIB provider + matching
electron/lyrics/LyricsEngine.ts                  provider chain, disk cache, rate-limit handling
src/engine/PlaybackSynchronizer.ts               NowPlaying -> lyrics -> Track; position follows the player
src/engine/VisualizationEngine.ts                lyrics -> Track for all 13 styles; style registry
```

To add a service, add a `MusicConnector` with the app's AppUserModelID pattern. To add a lyrics source, implement `LyricsProvider` and add it to the engine's list.
