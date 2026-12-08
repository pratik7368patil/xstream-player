# Changelog

All notable changes are listed here. The project follows [semantic versioning](https://semver.org): the contract is listed at the top of [docs/API.md](docs/API.md).

## 0.1.0 (unreleased)

First release of the rewrite: `<xstream-player>`, a web component built on hls.js. It replaces the earlier demo player entirely; nothing is carried over.

### Playback
- MP4 and other native formats through the browser; HLS (fMP4 and MPEG-TS) through hls.js 1.7.4, loaded only for HLS sources. Native HLS where hls.js cannot run (older iPhones).
- Captions from child `<track>` elements, HLS subtitle renditions and Safari's built-in tracks, drawn by the player above the controls. The viewer's choice carries over to the next source.
- Alternate audio tracks, quality selection with "Auto (360p)" feedback, playback speed.
- Live streams and DVR windows: live badge, time behind live, return to the live edge.
- AES-128 encrypted HLS.

### Reliability
- Bounded automatic recovery from network, media and offline errors; each attempt has a time limit. An error panel with Retry restores position and play state.
- Load generations, so fast source changes never cross over. `destroy()` and removal release every listener.
- Blocked autoplay is detected and shows the big play button.

### Customisation
- Skins `default`, `minimal` and `theater`; `defineSkin()` with `extends`, styles and icons.
- CSS tokens, `::part()` names, host state attributes, per-player `<template data-layout>`.
- `XSControl` and `defineControl()` for custom controls.
- Overridable text through `config.labels`.

### Packaging
- npm package (ES modules, hls.js as a dependency) and a standalone folder with hls.js and its worker, which also works from another origin.
- TypeScript types, plus JSX (React 19) and Vue 3 template types at `xstream-player/react` and `xstream-player/vue`.
- About 17 kB gzipped (standalone, excluding hls.js).
