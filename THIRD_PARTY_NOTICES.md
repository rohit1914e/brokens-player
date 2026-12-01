# Third-party notices

Broken's Player is built on open-source software. npm packages ship their own licence files under `node_modules/`. The main ones are React, Three.js, Framer Motion, Lucide, Electron, Vite, Tailwind CSS, `yaml`, and the Fontsource font packages, which carry the fonts' SIL Open Font Licence.

The techniques below were adapted from other projects and written independently for this app. No source files from them are included.

## WebGL-Fluid-Simulation (technique)

`src/cinema/fluid.ts` (Smoke & Silence) is an independent Three.js implementation of the stable-fluids pass structure used by:

- Project: https://github.com/PavelDoGreat/WebGL-Fluid-Simulation
- Licence: MIT. Copyright (c) 2017 Pavel Dobryakov.

> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND.

## Resonance (audio-analysis approach)

`src/cinema/reactive.ts` adapts the analysis approach of Resonance (spectral-flux onsets against an adaptive mean + k·σ threshold, attack/release followers, decaying peak normalisers):

- Project: https://github.com/erikkieu/resonance-visualizer
- Licence: MIT. Copyright (c) erikkieu.

## Simplex noise

The 3D simplex noise in `src/cinema/glsl.ts` follows the public implementation by Ian McEwan and Stefan Gustavson (Ashima Arts), MIT licence.

## Researched, not used

- Fosfora (Apache-2.0) confirmed that Windows system-audio loopback is a sound approach. It is Rust/WGSL, so none of its code applies.
- phase-viz (MIT) works only on imported audio files. Nothing was adopted.
- fluid-music-visualizer: GitHub reports no recognised licence (NOASSERTION), so nothing was taken from it.

## Lyrics

Lyrics come from LRCLIB (https://lrclib.net), a community database. They are shown for personal use on your own PC, credited to their source, and never redistributed by Broken's Player.
