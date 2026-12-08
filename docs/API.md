# xstream-player API

Everything here is part of the stable contract and follows semantic versioning: element and control names, attributes, properties, methods, events, state fields, part names, tokens, icon names and host attributes. Internal class names (`.xs-*`) are not.

- [Attributes](#attributes)
- [Properties](#properties)
- [Methods](#methods)
- [Events](#events)
- [State](#state)
- [Config](#config)
- [Global setup](#global-setup)
- [Skins](#skins)
- [Controls](#controls)
- [Styling reference](#styling-reference)
- [Other exports](#other-exports)

## Attributes

Each attribute also has a property of the same name (`crossorigin` is `crossOrigin`).

| Attribute | Values | Meaning |
|---|---|---|
| `src` | URL | Media to play. Changing it loads the new source. |
| `type` | MIME type | For URLs without a usable extension, such as `application/x-mpegurl`. |
| `poster` | URL | Image shown before playback. |
| `autoplay` | boolean | Play once loaded. Browsers allow this reliably only with `muted`; otherwise `xs-autoplayblocked` fires and the big play button shows. |
| `muted` | boolean | Start muted. The `muted` property is the live value. |
| `loop` | boolean | Play again from the start at the end. |
| `preload` | `none`, `metadata`, `auto` | As on `<video>`. |
| `crossorigin` | `anonymous`, `use-credentials` | As on `<video>`. |
| `skin` | name | A registered skin. Default `default`; `none` renders no controls. |
| `engine` | `auto`, `hls`, `native` | `auto` uses hls.js for HLS where Media Source is available, else the browser. |
| `keyboard` | `focus`, `off` | Keyboard shortcuts while focus is inside the player, or none. |
| `label` | text | Accessible name of the player region. Default "Video player". |

Children:

- `<track>` elements are copied onto the internal video, so their captions appear with the others.
- `<template data-layout>` replaces the skin's layout for this player.
- Any other element is shown as an overlay above the video.

## Properties

| Property | Type | |
|---|---|---|
| `currentTime` | `number` | Read and write. Seeks within the duration. |
| `volume` | `number` | 0 to 1. Pages cannot set volume on iPhone; `state.can.volume` says so. |
| `muted` | `boolean` | |
| `playbackRate` | `number` | |
| `duration` | `number` | Read only. `Infinity` for live streams. |
| `paused`, `ended` | `boolean` | Read only. |
| `error` | `PlayerError \| null` | Read only. |
| `qualities` | `Quality[]` | Read only. HLS renditions, lowest first. |
| `quality` | `'auto' \| string` | `'auto'` or an id from `qualities`. |
| `audioTracks` | `TrackInfo[]` | Read only. |
| `audioTrack` | `string \| null` | An id from `audioTracks`. |
| `textTracks` | `TrackInfo[]` | Read only. Subtitles and captions from every source. |
| `textTrack` | `string \| null` | An id from `textTracks`, or `null` for off. |
| `state` | `PlayerState` | Read only snapshot, see [State](#state). |
| `config` | `PlayerConfig` | See [Config](#config). Set it before `src` when it affects loading. |
| `labels` | `Labels` | Read only. The text table in use (defaults merged with `config.labels`). |
| `media` | `HTMLVideoElement` | The internal video, for reading. Changing it directly is not supported. |

## Methods

| Method | |
|---|---|
| `play(): Promise<void>` | The native promise. Called while loading, it resolves once playback starts. |
| `pause()` | |
| `togglePlay()` | |
| `load(src?): Promise<void>` | Loads `src` (or the current one again). Resolves when ready; rejects on a fatal error, or with an `AbortError` if another load replaces it. |
| `retry(): Promise<void>` | After an error: loads again, restoring the position (or the live edge) and the play state. |
| `seekToLive()` | Live streams: jump to the live edge. |
| `enterFullscreen()`, `exitFullscreen()`, `toggleFullscreen()` | Promises. The element goes fullscreen; on iPhone the video does, with system controls. |
| `togglePictureInPicture(): Promise<void>` | |
| `toggleCaptions()` | Off, or on with the last track used (else one in the page language, else the first). |
| `subscribe(listener, signal?): () => void` | Calls `listener(state, changed)` on every change. Returns an unsubscribe function; an `AbortSignal` also works. |
| `holdControls(on: boolean)` | Keeps the controls visible while held, for custom popups. Every `true` needs a matching `false`. |
| `icon(name: IconName): string` | The current skin's SVG for an icon, for custom controls. |
| `destroy()` | Releases everything for good. Safe to call twice, or while loading. Removing the element from the page does the same, unless it is re-inserted in the same task (a move). |
| `XStreamPlayer.configure(options)` | Static; the same as `configure` below. |

## Events

Events are dispatched on the element and do not bubble: listen on the element, or on an ancestor with `capture: true`.

| Event | `detail` | When |
|---|---|---|
| `xs-statechange` | `{ state, changed }` | Any state change. `changed` lists the fields. |
| `xs-ready` | `{ engine }` | A source loaded and can play. |
| `xs-recovering` | `{ kind, attempt, delayMs }` | An automatic recovery started. `kind` is `network`, `media` or `offline`. |
| `xs-error` | `PlayerError` | Recovery failed or was not possible; the error panel shows. |
| `xs-autoplayblocked` | `null` | The browser refused to start playback without a user gesture. |
| `xs-qualitychange` | `{ selected, active }` | The chosen or the playing quality changed. |

The element also re-dispatches the video's own events: `loadstart`, `loadedmetadata`, `loadeddata`, `canplay`, `canplaythrough`, `play`, `playing`, `pause`, `waiting`, `seeking`, `seeked`, `ended`, `timeupdate`, `durationchange`, `progress`, `volumechange`, `ratechange`, `emptied`.

## State

`player.state`, also passed to `subscribe` listeners and `xs-statechange`. A new object on each change; never mutate it.

| Field | Type | |
|---|---|---|
| `lifecycle` | `'idle' \| 'loading' \| 'ready' \| 'error'` | |
| `engine` | `'native' \| 'hls' \| null` | |
| `started` | `boolean` | Playback has started at least once for this source. |
| `paused`, `ended`, `seeking` | `boolean` | |
| `buffering` | `boolean` | Waiting for data. The spinner shows after 300 ms of it. |
| `currentTime`, `duration` | `number` | |
| `buffered` | `[start, end][]` | |
| `seekable` | `[start, end] \| null` | For live streams, the DVR window. |
| `live` | `boolean` | |
| `atLiveEdge` | `boolean` | Within 10 s of the live edge. |
| `volume`, `muted`, `playbackRate` | | |
| `qualities`, `quality`, `activeQuality` | | `activeQuality` is the rendition playing now (useful with `auto`). |
| `audioTracks`, `audioTrack` | | |
| `textTracks`, `textTrack` | | |
| `fullscreen`, `pip` | `boolean` | |
| `idle` | `boolean` | The controls are hidden. |
| `recovering` | `'network' \| 'media' \| 'offline' \| null` | |
| `error` | `PlayerError \| null` | `{ code, message, retryable, detail? }`. `code` is `network`, `media`, `unsupported` or `unknown`; `message` is user-facing text from the labels; `detail` is technical, for logs. |
| `can` | `Capabilities` | `{ quality, audioTracks, captions, volume, fullscreen, pip }`: whether each is available now. Controls hide themselves when not. |

## Config

```ts
player.config = {
  labels: { play: 'Abspielen', pause: 'Pause' },  // any keys of Labels
  idleDelayMs: 2500,                              // controls hide after this long without input
  recovery: {
    networkDelaysMs: [2000, 5000, 10000],         // one entry per attempt
    maxMediaAttempts: 3,
    mediaIntervalMs: 5000,                        // minimum time between media attempts
    stableMs: 10000,                              // steady playback that resets the counters
    attemptTimeoutMs: 20000,                      // an attempt that has not recovered by then fails
  },
  hls: { maxBufferLength: 30 },                   // passed to hls.js unchanged
};
```

The `Labels` table has every piece of text the player shows or announces: `player`, `play`, `pause`, `replay`, `mute`, `unmute`, `volume`, `seek`, `currentTime`, `duration`, `remaining`, `live`, `goLive`, `behindLive` ("{time} behind live"), `captions`, `captionsOff`, `settings`, `quality`, `auto`, `speed`, `normalSpeed`, `audio`, `pip`, `exitPip`, `fullscreen`, `exitFullscreen`, `loading`, `retry`, `errorNetwork`, `errorMedia`, `errorUnsupported`, `errorUnknown`, `recovering`, `offline`, `timeOf` ("{time} of {duration}"), `hours`, `hour`, `minutes`, `minute`, `seconds`, `second`. The defaults are exported as `defaultLabels`.

## Global setup

```ts
import { configure } from 'xstream-player';

configure({
  hlsWorkerPath: '/assets/hls.worker.js',  // where hls.js's worker is served; default none (main thread)
  hlsLoader: () => import('hls.js'),       // how hls.js is loaded; the default
});
```

The standalone build sets both itself.

## Skins

```ts
import { defineSkin, type SkinDefinition } from 'xstream-player';

defineSkin(name: string, definition: SkinDefinition): void

interface SkinDefinition {
  extends?: string;                              // start from another skin
  layout?: string;                               // trusted HTML; replaces the parent's layout
  styles?: string;                               // CSS, added after the parent's
  icons?: Partial<Record<IconName, string>>;     // SVG strings
}
```

Players already showing a skin update when it is defined or redefined. Styles are shared between players. Changing skins never interrupts playback.

Included: `default` (in the main entry), `minimal` and `theater` (`import 'xstream-player/skins/minimal'`).

## Controls

| Element | Attributes | Parts |
|---|---|---|
| `xs-play` | | `play-button` |
| `xs-big-play` | | `big-play-button` |
| `xs-mute` | | `mute-button` |
| `xs-volume` | | `volume-slider` |
| `xs-timeline` | | `timeline` |
| `xs-time` | `type`: `current`, `duration`, `remaining` | `time` |
| `xs-live` | | `live-button` (`data-edge` at the live edge) |
| `xs-captions` | | `captions-button` |
| `xs-settings` | `sections` (default `quality speed audio captions`), `speeds` (default `0.5,0.75,1,1.25,1.5,2`) | `settings-button`, `menu`, `menu-item` |
| `xs-pip` | | `pip-button` |
| `xs-fullscreen` | | `fullscreen-button` |
| `xs-spinner` | | `spinner` |
| `xs-error` | | `error`, `retry-button` |
| `xs-spacer` | | |

Your own controls extend `XSControl`:

```ts
class XSControl extends HTMLElement {
  protected player: XStreamPlayer | null;
  /** Once per connection. Add listeners with { signal }; they are removed on disconnect. */
  connect(player: XStreamPlayer, signal: AbortSignal): void;
  /** On every state change, and once after connect. */
  update(state: Readonly<PlayerState>, changed: ReadonlyArray<keyof PlayerState>): void;
}

defineControl(name: string, control: CustomElementConstructor): void;
findPlayer(element: Element): XStreamPlayer | null;
```

A control finds its player whether it is in a skin layout or in the page's markup inside the player.

## Styling reference

**Parts:** `video`, `container`, `controls` (the panel that auto-hides), `bar`, `captions`, `cue`, and the control parts in the table above.

**Tokens** (set on any ancestor):

| Token | Default |
|---|---|
| `--xs-accent` | `#ff3d57` |
| `--xs-color` | `#fff` |
| `--xs-bg` | `#000` |
| `--xs-controls-bg` | gradient to `rgb(0 0 0 / 0.75)` |
| `--xs-menu-bg` | `rgb(28 28 28 / 0.95)` |
| `--xs-font` | system UI font |
| `--xs-radius` | `4px` (buttons), `8px` (menu) |
| `--xs-gap` | `4px` |
| `--xs-button-size` | `40px` |
| `--xs-icon-size` | `24px` |
| `--xs-track-height` | `4px` |
| `--xs-focus-ring` | `2px solid #fff` |
| `--xs-aspect-ratio` | `16 / 9` |
| `--xs-captions-size` | scales with the player, 14–40 px |
| `--xs-captions-color` | `#fff` |
| `--xs-captions-bg` | `rgb(0 0 0 / 0.78)` |
| `--xs-captions-bottom` | `4%` |
| `--xs-captions-lift` | distance from the bottom while the controls show (set per skin) |

**Host attributes** for state-based styling: `data-lifecycle`, `data-started`, `data-paused`, `data-buffering`, `data-ended`, `data-seeking`, `data-live`, `data-fullscreen`, `data-idle`, `data-recovering`, `data-wants-play` (play was asked for and has not started yet).

**Icons:** `play`, `pause`, `replay`, `volume`, `volume-low`, `mute`, `captions`, `captions-off`, `settings`, `check`, `chevron`, `back`, `pip`, `fullscreen`, `fullscreen-exit`, `spinner`. The defaults are exported as `defaultIcons`.

## Other exports

`formatTime(seconds, reference?)`, `spokenTime(seconds, labels)` and `spokenProgress(time, duration, labels)` format times the way the built-in controls do. All types (`PlayerState`, `PlayerConfig`, `PlayerError`, `Quality`, `TrackInfo`, `XSEventMap`, …) are exported from the package root. `xstream-player/react` and `xstream-player/vue` contain only types: JSX and Vue template support for `<xstream-player>`.
