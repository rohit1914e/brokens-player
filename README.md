# Broken's Player

A Windows desktop companion that lights song lyrics one word at a time, in 13 visual styles, for the music you already play.

Broken's Player doesn't play audio and isn't a Spotify or Apple Music client. It works like this:

1. Play a song in Spotify, Apple Music or any other app.
2. Broken's Player detects the song through the Windows media session.
3. It fetches timed lyrics from [LRCLIB](https://lrclib.net).
4. The selected visualisation follows the song.

Built-in demo songs (original placeholder content) are there for trying the styles with no music on.

<p align="center"><img src="docs/screenshots/styles.png" alt="The Styles view previewing the Native Design style, with the player bar at the bottom" width="860" /></p>

The screenshots use the built-in demo songs.

**Get started:** open Settings › Music services, pick Spotify, Apple Music or Any app, then press play in that app.

See [docs/integrations.md](docs/integrations.md) for what each service allows and why the Spotify Web API isn't used: its Developer Policy prohibits syncing its content with visuals.

## What's inside

- **Styles**: a live preview of every style, with Select and Pin, the Size, Font, Display and Aesthetics panels, player status, and an All styles grid.
- **13 styles in three groups**
  - Kinetic type: Ship, Fisheye, Visual, Fisheye Visual
  - Motion scenes: Codestyle, Codestyle Visual, Branches, Web, Constellation
  - Phone screens: Native Design (messages), Money, Map, Notifications
- **Music services**: choose Spotify, Apple Music or any app. The panel shows what Windows really reports and how the lyrics are timed: word-by-word, line timing with estimated words, unsynchronised, or not found.
- **Library**: the detected song with its lyric sheet and source, plus the demo songs.
- **Overlay**: a floating, always-on-top lyrics window that never takes clicks. You can set its position, nudge, size, background opacity and display.
- **Settings**: font, size, colours (or match the album cover), background, animation, timing offset and About. Every change applies live and is saved locally.
- **Full-screen preview**: press `F`; `Esc` exits.
- **System tray**: open the app, play/pause, next track, toggle the overlay, full-screen preview, quit.

Keyboard shortcuts: `Space` play/pause · `←`/`→` previous/next style · `Ctrl+←`/`Ctrl+→` previous/next track · `Ctrl+1–4` switch pages · `F` full screen.

## Cinema: full-screen scenes

Press **F11** (or **Full screen** on the Cinema page) to open a frameless window that covers the monitor of your choice. It has no title bar, sidebar or other app chrome.

There are 13 scenes, each with its own rendering technique:

| Category | Scenes |
| --- | --- |
| Atmospheric | Abyss (raymarched volumetric clouds), Smoke & Silence (a real GPU fluid simulation), After the Rain (storm clouds, rain, red lightning) |
| Cosmic | Crimson Nebula, Eclipse, Black Hole (rays bent around the hole), Stardust (particles that form the lyric) |
| Abstract | Liquid Emotion (raymarched liquid metal), Red Tides, Fracture (a 3D shattered form) |
| Cinematic | Last Light |
| Minimal | Midnight |
| Typography | Monolith |
| Classic | the 13 lyric styles |

- **Lyrics:** three presentations (Minimal, Cinematic, Immersive), with adjustable position and size, plus optional track info.
- **Controls:** they appear on mouse movement and hide again after a few seconds.
- **Keys:** `Esc` exits · `F11` toggles · `←`/`→` scene · `Space` pauses the visuals only (never the music) · `L` lyrics · `H` controls · `R` random.
- **React to the music** (opt-in): analyses Windows system audio through loopback. Nothing is recorded, stored or sent. When it's off, scenes follow lyric timing, and the app says so.
- **Performance:** Auto quality, which steps down when frames run long; a frame-rate cap; render resolution; bloom; pausing when hidden; reduced motion; a plain backdrop when WebGL isn't available.

## Studio: make it yours

The Studio (sidebar › Studio) is a theme engine, not a fixed list of skins.

- **Colours:** 22 roles: background, text, secondary, current, previous and upcoming lyric, accent, glow, border, shadow, particles, stars, primary and ambient light, gradients, clouds, smoke, nebula, waves, liquid and objects. Each role has a full picker: HSV, HEX, RGB, opacity, eyedropper and swatches.
- **Per-visualisation overrides:** every scene and classic style exposes its own colours and controls, for example Abyss cloud density and light intensity, or Eclipse corona size. These never leak into other visualisations, and a switch decides whether the theme overrides them.
- **Typography:** font, weight, size, letter and line spacing, opacity, glow and shadow.
- **Animation:** speed, particle density, glow, blur, motion, visual opacity and reaction strength.
- **Themes:** 10 starter presets, and you can save, rename, duplicate, delete, import and export (`.bptheme.json`) your own, or restore the defaults.

Everything updates live. Colours reach the shaders as uniforms, so no scene restarts. The UI uses CSS variables. Changes sync to the overlay and full-screen windows, and everything persists locally.

## Brand

The logo is an original crimson broken heart. `src/brand/logoSvg.ts` is its single source of truth.

| Asset | File |
| --- | --- |
| Main logo, high-res (transparent) | `assets/logo-1024.png` |
| Logo PNG, 512 px (transparent) | `assets/logo.png` |
| Logo with glow | `assets/logo-glow-1024.png` |
| SVG | `assets/logo.svg`, `assets/logo-small.svg` (simplified for small sizes) |
| Windows icon (16–256 px) | `assets/icon.ico` |
| System tray icon | `assets/tray.png`, `assets/tray@2x.png` |
| Favicon | `public/favicon.png` |
| Animated logo | `src/brand/BrokenHeart.tsx` |

Run `npm run icons` to regenerate every asset after changing the logo geometry or colours.

The animated logo has three modes:

- **Launch**: the splash screen. The heart fades in, its halves part and reconnect, it beats twice with a red glow, and two shards and a few embers drift away.
- **Idle**: a faint double beat every 2.8 s.
- **Playing**: for demo songs, a pulse locked to their tempo; for detected songs, a beat on every sung word. It eases back to idle on pause.

All of this is switched off by Settings › Animation › Reduce motion.

Palette: black `#000`, charcoal `#131315`, white, and crimson `#e0313a` used sparingly.

## Develop

```bash
npm install
npm run dev        # Vite + Electron with hot reload
npm test           # lyrics engine unit tests (offline)
npm run test:e2e   # Electron end-to-end: branding, overlay, live detection, Cinema, Studio
npm run web        # browser only (the overlay opens inside the page)
npm run typecheck
```

## Build for Windows

```bash
npm run dist       # release/Broken's Player Setup 0.1.0.exe + portable .exe
npm run dist:dir   # unpacked app only: release/win-unpacked/Broken's Player.exe
```

The installer creates Desktop and Start-menu shortcuts named **Broken's Player**.

Credits for adapted techniques are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Tech

React 19 · TypeScript · Vite · Tailwind CSS 4 · Framer Motion · Lucide · Three.js / GLSL · Electron. The renderer runs sandboxed with context isolation and talks to the main process only through a small allow-listed preload bridge. Packaged builds ship a strict Content-Security-Policy.
