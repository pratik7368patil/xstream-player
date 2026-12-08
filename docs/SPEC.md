# xstream-player design spec

Status: draft for review · 2026-12-08

## 1. Goal

A video player web component, built on hls.js, that is:

- **Reliable:** every failure ends in recovery or a visible, retryable error.
- **Reusable:** one tag in any page or framework, any number of instances.
- **Skinnable:** restyle and rearrange controls without copying player source.

In a bundled app:

```ts
import 'xstream-player';
```

In a plain page, using the standalone build:

```html
<script type="module" src="/xstream-player/xstream-player.js"></script>
```

Then, in either case:

```html
<xstream-player src="/media/movie/master.m3u8" poster="/media/movie.jpg"></xstream-player>
```

### Out of scope for 1.0

DRM, ads, DASH, low-latency HLS, casting (Chromecast), playlists, timeline thumbnail previews, analytics.

### Constraints

- A Node project written in TypeScript (strict mode), built with Vite.
- Native web components. No UI framework in the player; Vue and React apps use the element directly.
- One runtime dependency: hls.js, pinned to an exact version. Everything else is our code.
- Development tools: Vite, TypeScript, Vitest, Playwright and axe (accessibility checks). Node 22 or newer.
- Browsers: current Chrome, Edge and Firefox; Safari and iOS Safari 16.4+. The Vite build target is set to match. iPhones below iOS 17.1 cannot run hls.js and use native HLS.

## 2. Architecture

```
 page / framework
        │  attributes, properties, methods, events
        ▼
 <xstream-player> ──── skin (layout + styles + icons)
        │                      │
        │                      ▼
        │              controls (<xs-*>)
        ▼                      │ public API only
 core: state store ◄───────────┘
        │
        ▼
 engine: NativeEngine | HlsEngine ──► <video>
```

Rules:

1. State changes only in response to `<video>`, engine or document events. A command (`play()`) never sets UI state itself.
2. Controls and skins use only the public player API. Third-party controls get the same access as ours.
3. Only `engines/hls.ts` knows hls.js exists. No hls.js types appear in the public API, except the optional `config.hls` passthrough.
4. No global side effects: no global CSS, no hard-coded element IDs, and every listener and timer is tied to an instance and removed with it.

## 3. Public API

### 3.1 Attributes

| Attribute | Meaning |
|---|---|
| `src` | Media URL. Changing it loads the new source. |
| `type` | MIME type, for URLs without a usable extension. |
| `poster`, `loop`, `muted`, `preload`, `crossorigin` | As on `<video>`. |
| `autoplay` | Try to play on load. Use with `muted` for dependable autoplay. |
| `skin` | Registered skin name. Default `default`; `none` renders no UI. |
| `engine` | `auto` (default), `hls` or `native`. |
| `keyboard` | `focus` (default) or `off`. |
| `label` | Accessible name of the player. |

Each attribute has a property of the same name (`crossorigin` is `crossOrigin`; `autoplay` and `loop` are booleans), so frameworks can set either.

`playsinline` is always set on the internal video.

Other child elements are shown as an overlay above the video.

Captions can be supplied as child tracks, which the player mirrors onto its internal video:

```html
<xstream-player src="movie.mp4">
  <track kind="captions" srclang="en" label="English" src="movie.en.vtt">
</xstream-player>
```

### 3.2 Properties and methods

| Member | Notes |
|---|---|
| `play()`, `pause()`, `togglePlay()` | `play()` returns the native promise. Called while loading, it plays once ready. |
| `load(src)` | Resolves when ready. Rejects on fatal error, or with `AbortError` if replaced. |
| `retry()` | Rebuilds the engine after an error. |
| `destroy()` | Releases everything. Safe to call twice, or during loading. |
| `currentTime`, `volume`, `muted`, `playbackRate` | Read and write. |
| `duration`, `paused`, `ended`, `error` | Read only. |
| `seekToLive()` | Live streams only. |
| `qualities`, `quality` | `quality` is `'auto'` or an id from `qualities`. |
| `audioTracks`, `audioTrack`, `textTracks`, `textTrack` | `textTrack = null` turns captions off. |
| `enterFullscreen()`, `exitFullscreen()`, `toggleFullscreen()`, `togglePictureInPicture()` | |
| `state` | Read-only snapshot (3.4). |
| `subscribe(listener, signal?)` | Calls `listener(state, changed)` on every change; returns an unsubscribe function. |
| `config` | Rich options: `{ labels, hls, idleDelayMs, recovery }`. `hls` is passed to hls.js; `recovery` overrides the limits in 5.1. |
| `toggleCaptions()` | Captions off, or on with the last track used (6.2). |
| `labels`, `icon(name)` | Current text table and skin icon, for controls. |
| `holdControls(on)` | Keeps the controls visible while held, for custom controls with their own popups. Calls must be balanced. |
| `media` | The internal `<video>`, for reading only. |

Global setup, only needed to change defaults:

```ts
import { XStreamPlayer } from 'xstream-player';

XStreamPlayer.configure({
  hlsLoader: () => import('hls.js'),      // the default; replace to supply your own
  hlsWorkerPath: '/assets/hls.worker.js',
});
```

In a Vite app, serve the worker with `import hlsWorkerUrl from 'hls.js/dist/hls.worker.js?url'` and pass `hlsWorkerPath: hlsWorkerUrl`. Other bundlers have an equivalent asset import. Without it, hls.js works on the main thread. The standalone build needs no setup.

The package ships types for the element, its events and state, and adds `xstream-player` to `HTMLElementTagNameMap`, so `document.querySelector('xstream-player')` is typed.

### 3.3 Events

Standard media events are re-dispatched from the element under their usual names (`play`, `pause`, `timeupdate`, `volumechange`, `ended` and so on). Extra events:

| Event | `detail` |
|---|---|
| `xs-statechange` | `{ state, changed }` |
| `xs-ready` | `{ engine }` |
| `xs-recovering` | `{ kind, attempt, delayMs }` |
| `xs-error` | `{ code, message, retryable, detail }` |
| `xs-autoplayblocked` | none |
| `xs-qualitychange` | `{ selected, active }` |

### 3.4 State

```js
{
  lifecycle: 'idle' | 'loading' | 'ready' | 'error',
  started, paused, ended, seeking, buffering,
  currentTime, duration, buffered: [[start, end]], seekable: [start, end],
  live, atLiveEdge,
  volume, muted, playbackRate,
  qualities: [{ id, label, height, bitrate }], quality, activeQuality,
  audioTracks, audioTrack, textTracks, textTrack,
  fullscreen, pip, idle,
  recovering: null | 'network' | 'media' | 'offline',
  error: null | { code, message, retryable, detail },
  can: { quality, audioTracks, captions, volume, fullscreen, pip },
}
```

These are independent flags, not one status value, because combinations such as "paused and buffering" are real. A control whose `can` flag is false hides itself. For example, iPhone does not let pages set volume, so the volume slider is hidden there.

The host reflects state for styling: `data-lifecycle`, `data-started`, `data-paused`, `data-buffering`, `data-ended`, `data-seeking`, `data-live`, `data-fullscreen`, `data-idle`, `data-recovering`, and `data-wants-play` (play was requested but has not started).

`error.message` is user-facing text from the labels table; `error.detail` is technical, for logs.

## 4. Engines

### 4.1 Interface

```ts
interface Engine {
  load(url: string, options: { startTime?: number }): void;
  setQuality(id: 'auto' | string): void;
  setAudioTrack(id: string): void;
  getLiveEdge(): number | null;      // seconds: where live playback should sit
  destroy(): void;
}

type EngineFactory = (
  video: HTMLVideoElement,
  context: { emit: EngineEmit; config: PlayerConfig },
) => Engine;

// emits: ready, qualities, quality, audiotracks, live, recovering, recovered, fatal
```

Engines do not handle captions: every engine's text tracks appear in `video.textTracks`, and the player manages them there (6.2). The hls.js engine sets `liveDurationInfinity: true`, so a live window is reported through `video.seekable` with an infinite duration, as native HLS does.

### 4.2 Selection (`engine="auto"`)

1. Not HLS (no `.m3u8` path or HLS MIME type): **native**.
2. HLS: dynamically import hls.js. If `Hls.isSupported()`: **hls**.
3. Otherwise, or if the import fails, and the video can play HLS: **native**. Exception: if the import fails while the browser is offline, wait for the `online` event and select again, rather than falling back.
4. Otherwise: fatal `unsupported` error.

hls.js is checked before native support because `canPlayType` alone is not a good guide: desktop Chrome claims native HLS but offers no quality control. MP4 pages never download hls.js.

Each load gets a generation number. Results from an older generation are ignored, so fast `src` changes cannot cross over.

### 4.3 hls.js packaging

- An npm dependency pinned to exactly **1.7.4** (no `^`), with the lockfile committed. Upgrades are deliberate and run the full test suite.
- Use the **full** build. The light build drops subtitles and alternate audio, which milestone 3 needs.
- Loaded with a dynamic `import()` in both outputs (8.2), so it is a separate download.
- The ESM build does not include the web worker. The standalone build copies `hls.worker.js` next to its files and sets `workerPath` itself; when its files come from another origin, it fetches the worker and starts it from a blob URL, because browsers refuse cross-origin worker URLs. Bundled apps set `hlsWorkerPath` (3.2). Without a worker, hls.js still plays but does more work on the main thread.
- Start from hls.js default settings. Change a value only with a test or measurement that justifies it. Do not carry over the current tuning (it uses deprecated retry options and forces the lowest starting quality).
- Manual quality selection uses `hls.nextLevel` to avoid flushing the buffer. "Auto" is `-1`, and the auto flag is read from `hls.autoLevelEnabled`.

## 5. Reliability

### 5.1 Error recovery

hls.js retries requests itself through its load policies. Our layer acts only on **fatal** errors. Non-fatal errors never change the UI.

| Failure | Action | Limit |
|---|---|---|
| Fatal network error, manifest not loaded | Wait, then load the source again | 3 attempts: 2 s, 5 s, 10 s |
| Fatal network error during playback | Wait, then `startLoad()` | Same |
| Browser offline | Wait for the `online` event; use no attempts | none |
| Fatal media error | `recoverMediaError()` | 3 attempts, at least 5 s apart |
| Any other fatal error | Destroy the engine, show the error | none |
| Native engine network error | Reload and restore position | As network |
| Native decode or unsupported error | Show the error | none |

- Never restart immediately after a fatal network error; that can loop.
- Do not use `swapAudioCodec()`; hls.js no longer recommends it.
- Attempt counts reset after 10 seconds of continuous playback.
- Each attempt must recover within 20 s (`recovery.attemptTimeoutMs`), or it counts as failed. hls.js can keep retrying quietly after a restart (a missing AES key does this); without the limit the player would show "Reconnecting…" forever.
- An attempt has recovered when new media is buffered or playback resumes. A short playlist outage may never stop playback, so waiting for `playing` alone is not enough.
- A live stream whose position slid out of the window during recovery resumes at the live edge.
- When attempts run out, show the error panel with **Retry**. Retry restores position (or the live edge) and the paused state.
- Recovery timing lives in a pure module (`core/recovery.ts`) so it can be unit tested with a fake clock.

### 5.2 Buffering and autoplay

- `buffering` turns on with `waiting`, or a seek into unbuffered media; off with `playing`, `canplay` or `seeked`.
- The spinner appears only after 300 ms of buffering, including during playback.
- A rejected `play()` is caught. It is not an error: emit `xs-autoplayblocked` and show the large play button. Never mute without being asked.

### 5.3 Lifecycle

- One `AbortController` per instance and one per loaded source.
- Moving the element in the DOM must not restart playback: on disconnect, wait a microtask and tear down only if it is still disconnected.
- Importing the modules in Node (server rendering) must not throw.

## 6. Controls

Custom elements without their own shadow root. They render inside the player's shadow root, so skins style them with ordinary CSS and `::part()` works from the page.

| Element | Purpose |
|---|---|
| `xs-play`, `xs-big-play` | Play and pause |
| `xs-mute`, `xs-volume` | Mute, volume slider |
| `xs-timeline` | Seek bar with buffered ranges |
| `xs-time` | `type="current"`, `"duration"` or `"remaining"`, with hours when needed |
| `xs-live` | Live badge; jumps to the live edge |
| `xs-captions` | Captions on and off |
| `xs-settings` | Menu: quality, speed, audio, captions |
| `xs-pip`, `xs-fullscreen` | Picture-in-picture, fullscreen |
| `xs-spinner`, `xs-error` | Loading and error overlays |
| `xs-spacer` | Layout helper |

Custom controls extend a small base class. Standalone-build users import the same names from `xstream-player.js`.

```ts
import { XSControl, defineControl, type XStreamPlayer, type PlayerState } from 'xstream-player';

class SkipIntro extends XSControl {
  connect(player: XStreamPlayer, signal: AbortSignal) {
    this.innerHTML = '<button type="button" part="skip-intro">Skip intro</button>';
    this.addEventListener('click', () => { player.currentTime = 85; }, { signal });
  }
  update(state: PlayerState) { this.hidden = state.currentTime > 85; }
}
defineControl('my-skip-intro', SkipIntro);
```

The base class finds the owning player, whether the control sits in the skin layout or in the page's own markup inside the player.

### 6.1 Interaction

- **Auto-hide:** after 2.5 s (`config.idleDelayMs`) without input while playing, even with the pointer over the video. Stay visible while paused, while a menu is open, while the pointer is on the controls, while keyboard focus with a visible focus ring is inside them, or while a control calls `holdControls(true)`. Any key press inside the player shows them before focus moves, so Tab always lands on a visible control. Showing is instant; hiding fades. Hidden controls ignore the pointer.
- **Mouse:** click video toggles play; double-click toggles fullscreen.
- **Touch:** tap shows or hides controls and does not pause. No function depends on hover.
- **Keyboard,** only when focus is inside the player (the player's container takes focus; the `<video>` is not a separate tab stop): Space/K play, ←/→ 5 s, J/L 10 s, ↑/↓ volume (also unmutes), M mute, F fullscreen, C captions. Ignore events with Ctrl, Meta or Alt. Do not override Space on a focused button or arrows on a focused slider or menu.
- **Fullscreen:** the player element goes fullscreen and drops its aspect ratio. On iPhone, fall back to `video.webkitEnterFullscreen()`; the system controls replace the skin there.

### 6.2 Captions, audio and live

**Captions** come from `video.textTracks`, whatever created them: child `<track>` elements, hls.js subtitle renditions, or Safari's in-manifest subtitles. Only `subtitles` and `captions` kinds are listed. Ids (`t0`, `t1`, …) are stable for a track's life, not across sources.

- The selected track is set to mode `hidden`; the others to `disabled`. The player draws the active cues in `[part="captions"]` (lines are `[part="cue"]`, built with `getCueAsHTML()`), so skins can lift captions above the controls with `--xs-captions-lift`.
- In iPhone's native fullscreen the skin is gone, so the track switches to `showing` and the system draws it.
- A track turned on from outside (a `default` attribute, hls.js autoselect, a script) is adopted. `<track default>` is honoured by the player once per track, because Safari ignores it in favour of the system setting.
- The viewer's choice is remembered by language and label, and re-applied when the next source has a matching track. Choosing Off clears it.
- While paused, Firefox and Safari do not activate cues until the time changes, so the player works out the active cues itself in that case.
- `toggleCaptions()`, the `xs-captions` button and the C key turn captions off, or on with the last track (else one in the page language, else the first).

**Audio tracks:** hls.js audio renditions, or `video.audioTracks` in Safari. The settings menu lists them when there are two or more.

**Live:** `state.live`, `state.atLiveEdge` (within 10 s of the edge; checked every second, also while paused) and `seekToLive()`. The timeline spans `video.seekable`. `xs-time` shows how far behind live playback is (`-0:18`) and hides at the edge. `xs-live` shows a badge with `data-edge` at the edge; pressing it jumps to the edge and plays.

### 6.3 Accessibility (WCAG 2.2 AA)

- Real `<button type="button">` elements with labels that follow state.
- Sliders are native `<input type="range">` with `aria-valuetext` such as "2 minutes 5 seconds of 10 minutes"; buffered ranges are drawn behind.
- Menus support arrows, Home/End, Escape (back one page, then close) and focus return. Opened by keyboard, focus goes to the first item; opened by mouse, focus goes to the menu itself, so Escape and arrows work in browsers that don't focus clicked buttons. A press outside closes the menu.
- Visible focus, 3:1 control contrast, targets at least 24 px.
- Honour `prefers-reduced-motion`.
- All text comes from an overridable `labels` table.
- Captions must not be hidden behind the control bar.

## 7. Skins

A skin is layout, styles and icons. It contains no player logic.

```ts
import { defineSkin } from 'xstream-player';

defineSkin('brand', {
  extends: 'default',          // optional; override only what differs
  layout: `
    <xs-spinner></xs-spinner>
    <xs-big-play></xs-big-play>
    <div part="bar">
      <xs-play></xs-play>
      <xs-timeline></xs-timeline>
      <xs-time type="remaining"></xs-time>
      <xs-fullscreen></xs-fullscreen>
    </div>
    <xs-error></xs-error>
  `,
  styles: `[part="bar"] { display: flex; gap: var(--xs-gap, 8px); }`,
  icons: { play: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>' },
});
```

### 7.1 Five levels of customisation

| Level | How |
|---|---|
| 1. Colors and sizes | `xstream-player { --xs-accent: #e50914; }` |
| 2. One piece | `xstream-player::part(play-button) { border-radius: 50%; }` |
| 3. Layout for one player | A `<template data-layout>` child replaces the skin's layout and keeps its styles |
| 4. Reusable skin | `defineSkin()` |
| 5. New behaviour | `XSControl` |

### 7.2 Tokens

`--xs-accent`, `--xs-color`, `--xs-bg`, `--xs-controls-bg`, `--xs-menu-bg`, `--xs-font`, `--xs-radius`, `--xs-gap`, `--xs-button-size`, `--xs-icon-size`, `--xs-track-height`, `--xs-focus-ring`, `--xs-aspect-ratio` (default `16 / 9`), `--xs-captions-size`, `--xs-captions-color`, `--xs-captions-bg`, `--xs-captions-bottom`, `--xs-captions-lift` (distance from the bottom while the controls show; skins set it on `[part="captions"]`).

Skins read tokens with a fallback, `var(--xs-accent, #f00)`, and never declare public tokens on `:host`. This lets a value set on any ancestor take effect.

### 7.3 Stable contract

Control element names, part names, tokens, icon names, host data attributes and the public API follow semantic versioning. Renaming any of them is a breaking change. Internal class names are not part of the contract.

- **Parts:** `video`, `container`, `controls` (the panel that auto-hides), `bar`, `captions`, `cue`, `play-button`, `big-play-button`, `mute-button`, `volume-slider`, `timeline`, `time`, `live-button`, `captions-button`, `settings-button`, `menu`, `menu-item`, `pip-button`, `fullscreen-button`, `spinner`, `error`, `retry-button`.
- **Icons:** `play`, `pause`, `replay`, `volume`, `volume-low`, `mute`, `captions`, `captions-off`, `settings`, `check`, `chevron`, `back`, `pip`, `fullscreen`, `fullscreen-exit`, `spinner`.

### 7.4 Rendering

- The `<video>` sits outside the skin's subtree, so changing skins never interrupts playback.
- Styles are applied with `adoptedStyleSheets`, shared between instances.
- Skin layout and icons are trusted developer HTML. Text from streams (quality and track names) is only ever set with `textContent`.

### 7.5 Skins shipped in 1.0

| Skin | Character | What it proves |
|---|---|---|
| `default` | Full bottom bar | Every control works |
| `minimal` | Center play, thin always-visible timeline; the big button shows whenever paused, since there is no bar | Controls can be removed |
| `theater` | Floating panel, large controls | Layout can be rearranged |

`default` is included in the main entry. The others are separate imports, so apps pay only for what they use: `import 'xstream-player/skins/minimal'`.

## 8. Project and build

### 8.1 Layout

```
src/
  index.ts            registers the element, controls and default skin
  player.ts           <xstream-player>
  types.ts            public types
  core/               store, media-events, recovery, keyboard, idle, fullscreen, time
  engines/            select, native, hls
  controls/           base, one file per control
  skins/              registry, default, minimal, theater
  icons.ts
demo/                 skin gallery and failure playground (Vite dev server)
examples/             plain HTML, Vue 3, React 19
test/unit/            Vitest
test/browser/         Playwright
test/fixtures/        tiny HLS (TS and fMP4) and MP4 samples
docs/
package.json
tsconfig.json
vite.config.ts        package build
vite.standalone.config.ts
```

The current `src/`, `css/`, `assets/` and root `index.html` are replaced during milestone 1; git history keeps them. The existing icons move into `icons.ts`. `dist/` is added to `.gitignore`.

### 8.2 Outputs

| Output | For | hls.js |
|---|---|---|
| `dist/package/` | npm and bundled apps: ES modules plus `.d.ts` | Left external; the app's bundler resolves it |
| `dist/standalone/` | Plain pages and CDNs: minified ES modules | Bundled as a separate chunk, with its worker and license |

- The standalone build is loaded with `<script type="module">` and is a small folder, not a single file. A classic single-file script would have to include hls.js, so MP4-only pages would download it. We do not ship one.
- Vite builds the JavaScript. `tsc --emitDeclarationOnly` produces the declarations.
- `package.json` has an `exports` map for the main entry and each skin, and lists the registering modules in `sideEffects` so bundlers do not drop them.
- Styles are strings inside the modules, so consumers need no CSS loader or separate stylesheet.

### 8.3 Scripts

| Command | Does |
|---|---|
| `npm run dev` | Demo with live reload |
| `npm run build` | Both outputs and declarations |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Unit tests |
| `npm run test:browser` | Playwright, against the built outputs |

### 8.4 Framework use

Vue 3 needs one compiler setting, then uses the tag directly:

```ts
vue({ template: { compilerOptions: { isCustomElement: (tag) => tag === 'xstream-player' } } })
```

Pass objects such as `config` as properties (`.config.prop` in Vue). The Vue example also shows the type declaration for template checking. Framework wrapper packages are not part of 1.0.

## 9. Testing

- **Unit (Vitest):** state transitions, engine selection, recovery timing, time formatting.
- **Browser (Playwright):** installed Chrome (the bundled Chromium may lack H.264 and AAC), Firefox and WebKit. WebKit on Windows is not a substitute for real Safari, and its test build may not play every format. Known quirks of that build, reproduced with a plain `<video>`: no MediaSource (HLS tests skip there), `loop` stops at the loop point, and seeks made right after playback starts can be dropped. Tests work around these instead of treating them as player bugs.
- **Fixtures:** small committed samples, generated with ffmpeg by a script. Tests do not rely on public streams.
- **Failure injection:** intercept requests to return 404s and 500s, delay segments, drop the connection, and serve corrupt data.
- **Live:** `test/live.mjs` builds a sliding playlist from the TS fixture's segments, looping them with discontinuities; each test gets its own clock through a session path (`/live/<session>/index.m3u8?window=15`). The test server and the demo both serve it.
- **Built outputs:** browser tests load what `npm run build` produces, including a check in both outputs that an MP4 page does not request hls.js.
- **Devices, by hand before release:** iPhone, iPad, Android Chrome, macOS Safari. Check autoplay, fullscreen, captions, touch and AirPlay.

### 9.1 Current bugs that need a regression test

| Current behaviour | Required |
|---|---|
| Autoplay leaves the "play" icon showing | Icon follows video events |
| External pause is not reflected | Same |
| Auto quality shows as a fixed level | "Auto (720p)" |
| Media error recovery loops forever | Bounded, then error panel |
| No spinner while rebuffering | Spinner after 300 ms |
| Second player removes the first | Instances are independent |
| Hiding a control breaks setup | Any layout works, including empty |
| Ctrl+F is captured | Modified keys pass through |
| Volume change while muted stays silent | Unmutes |
| `destroy()` leaves listeners behind | Nothing remains |
| CSS restyles the host page | All styles are in the shadow root |

## 10. Milestones

**1. Core.** Project setup and both builds, element, state store, both engines, recovery, buffering, lifecycle, and a bare play button with error panel.
Done when: type check and both builds pass; TS, fMP4 and MP4 fixtures play in Chrome and Firefox, and in WebKit where its test build supports the format; failure tests end in recovery or an error panel; two players run independently; `destroy()` leaves nothing behind.

**2. Controls and skins.** All controls except live and captions, settings limited to quality and speed, `default` and `minimal` and `theater` skins, five customisation levels.
Done when: all three skins are keyboard and touch usable, an automated accessibility check passes, and the demo shows each customisation level.

**3. Streaming features.** Captions, audio tracks, live and DVR, AES-128 playback.
Done when: fixture tests cover each, including switching during playback.

**4. Release.** README and API docs, examples for plain HTML, Vue 3 and React 19, size check, package contents check, device pass.
Done when: each example works from the packed package by following the README alone, and its types check. Target for our code, excluding hls.js: under 30 kB gzipped.

## 11. To verify during the build

| Question | Milestone | Answer |
|---|---|---|
| How do bundled apps get the hls.js worker? | 1 | The app sets `hlsWorkerPath`, for example from a Vite `?url` import (3.2). A package cannot resolve another package's file URL portably. Tested in `test/consumer`. |
| Does the standalone worker load from another origin? | 1 | Not directly: Chrome refuses it and hls.js silently uses the main thread. Fixed with the blob-URL fallback (4.3). Tested. |
| Does loading the source again recover a failed manifest, or must the instance be recreated? | 1 | The engine recreates the hls.js instance when the manifest never loaded, and calls `startLoad()` after that. Both paths tested. |
| What is the effective default of `preferManagedMediaSource`? | 1 → 4 | Needs an iPhone: open; the "Engine in use" row of `docs/DEVICE-CHECKLIST.md` answers it. |
| Does changing a native text track's mode switch the hls.js subtitle track? | 3 | Yes. hls.js follows `textTracks` mode changes, and counts `hidden` as selected. The player selects captions through modes for every engine (6.2). Tested. |
| Does AirPlay work with ManagedMediaSource, or does it need `engine="native"` or an extra `<source>`? | 4 | Needs Apple hardware: open; row 18 of `docs/DEVICE-CHECKLIST.md`. |

## 12. Open decisions

The spec assumes these defaults.

| Decision | Default |
|---|---|
| Element and package name | `<xstream-player>`, `xstream-player` (npm availability not checked) |
| Distribution | One npm package containing both outputs |
| Package manager | npm |
| Old code | Replaced, not migrated |
| License | MIT for our code; hls.js stays Apache-2.0 |
