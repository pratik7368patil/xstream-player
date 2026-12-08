# xstream-player

A video player as one HTML element, `<xstream-player>`. It plays MP4 and HLS (via [hls.js](https://github.com/video-dev/hls.js), loaded only for HLS sources), recovers from network and media errors on its own, and is skinned with plain CSS and HTML. It works in any page or framework: no runtime dependencies besides hls.js.

```html
<script type="module" src="https://cdn.jsdelivr.net/npm/xstream-player@0.1/dist/standalone/xstream-player.js"></script>

<xstream-player src="https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8" muted autoplay></xstream-player>
```

- **Formats:** MP4 and other native files, HLS with fMP4 or MPEG-TS segments, AES-128, live and DVR.
- **Reliable:** bounded, automatic recovery from network, media and offline errors, then a clear error panel with Retry. Fast source changes never cross over.
- **Light:** about 17 kB gzipped plus hls.js, which only HLS pages download.
- **Skinnable:** three skins included; customise with CSS tokens, `::part()`, a per-player layout, your own skin, or your own controls.
- **Accessible:** real buttons and sliders with labels, keyboard shortcuts scoped to the player, captions drawn above the controls.
- **Typed:** TypeScript types for the element, its state and events, plus JSX (React 19) and Vue 3 template types.

Browsers: current Chrome, Edge and Firefox; Safari and iOS Safari 16.4+.

## Install

```sh
npm install xstream-player
```

```ts
import 'xstream-player';                   // defines <xstream-player> with the default skin
import 'xstream-player/skins/theater';     // optional skins
import 'xstream-player/skins/minimal';
```

**The hls.js worker.** hls.js does its work in a web worker when it knows where the worker file is. In a bundled app, give it the URL. With Vite:

```ts
import { configure } from 'xstream-player';
import hlsWorkerUrl from 'hls.js/dist/hls.worker.js?url';

configure({ hlsWorkerPath: hlsWorkerUrl });
```

Other bundlers have an equivalent "import as URL". Without it, hls.js runs on the main thread, which also works.

### Without a bundler

`dist/standalone/` is a folder of ES modules with hls.js and its worker included. Load it from a CDN as above, or copy the folder to your site:

```html
<script type="module" src="/vendor/xstream-player/xstream-player.js"></script>
<script type="module" src="/vendor/xstream-player/skins/theater.js"></script>
```

It needs no setup. The worker is found next to the module, also when the module comes from another origin.

## Use

```html
<xstream-player
  src="movie.m3u8"
  poster="movie.jpg"
  skin="theater"
  label="Product tour">
  <track kind="captions" srclang="en" label="English" src="movie.en.vtt">
</xstream-player>
```

```ts
const player = document.querySelector('xstream-player')!;

// Rich options are a property. Set it before `src` if they affect loading.
player.config = { labels: { play: 'Start' }, idleDelayMs: 3000 };
player.src = 'other.m3u8';

player.addEventListener('xs-statechange', (event) => {
  const { paused, currentTime, quality, live } = event.detail.state;
});
player.addEventListener('xs-error', (event) => console.warn(event.detail.message));

await player.play();
player.quality = player.qualities[0]!.id;       // or 'auto'
player.textTrack = player.textTracks[0]?.id ?? null;
```

The full list of attributes, properties, methods, events and state is in **[docs/API.md](docs/API.md)**.

### Keyboard

When focus is inside the player: Space or K play and pause, ← → seek 5 s, J L seek 10 s, ↑ ↓ volume, M mute, F fullscreen, C captions, Home End and 0–9 jump. Keys with Ctrl, Alt or Meta are left to the browser. Set `keyboard="off"` to turn this off.

## Frameworks

The element works in every framework. Objects such as `config` must be set as a **property**, not an attribute.

**React 19** sets properties and `on<event>` listeners on custom elements itself:

```tsx
import 'xstream-player';
import type {} from 'xstream-player/react';   // JSX types, once in the app

const config = { labels: { play: 'Start' } }; // stable between renders

<xstream-player src={src} skin="theater" config={config} muted
  onxs-statechange={(e) => setState(e.detail.state)} />
```

**Vue 3**: mark the tag as a custom element in `vite.config.ts`, and use `.prop` for objects:

```ts
vue({ template: { compilerOptions: { isCustomElement: (tag) => tag === 'xstream-player' } } })
```

```vue
<script setup lang="ts">
import 'xstream-player';
import type {} from 'xstream-player/vue';      // template types, once in the app
</script>

<template>
  <xstream-player :src="src" :config.prop="config" @xs-statechange="onState" />
</template>
```

Complete, runnable apps are in [`examples/`](examples): plain HTML, Vue 3 and React 19.

**Server rendering:** importing the package on the server is safe; the element is defined only in the browser. Render `<xstream-player>` as plain HTML and it upgrades when the script loads.

## Customise

There are five levels, from a color to new behaviour. Each is shown working in the demo (`npm run dev`).

**1. Colors and sizes:** CSS custom properties, from any ancestor.

```css
xstream-player {
  --xs-accent: #e50914;
  --xs-button-size: 44px;
  --xs-captions-size: 22px;
}
```

**2. One piece:** every control exposes a part.

```css
xstream-player::part(big-play-button) { border-radius: 12px; background: #f59e0b; }
xstream-player::part(timeline) { height: 20px; }
```

**3. Layout for one player:** a `<template data-layout>` child replaces the skin's layout and keeps its styles.

```html
<xstream-player src="movie.m3u8">
  <template data-layout>
    <xs-spinner></xs-spinner>
    <xs-big-play></xs-big-play>
    <div part="controls">
      <div part="bar">
        <xs-play></xs-play>
        <xs-timeline style="flex: 1"></xs-timeline>
        <xs-time type="remaining"></xs-time>
        <xs-fullscreen></xs-fullscreen>
      </div>
    </div>
    <xs-error></xs-error>
  </template>
</xstream-player>
```

**4. A reusable skin:** layout, styles and icons, optionally extending another skin.

```ts
import { defineSkin } from 'xstream-player';

defineSkin('brand', {
  extends: 'default',
  styles: `
    [part="controls"] { background: linear-gradient(transparent, rgb(20 0 40 / 0.85)); }
    xs-play .xs-button { color: #c084fc; }
  `,
  icons: { play: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>' },
});
```

```html
<xstream-player skin="brand" src="movie.m3u8"></xstream-player>
```

**5. New behaviour:** a control is a small custom element that uses the public player API.

```ts
import { XSControl, defineControl, type XStreamPlayer, type PlayerState } from 'xstream-player';

class SkipIntro extends XSControl {
  #button = document.createElement('button');
  override connect(player: XStreamPlayer, signal: AbortSignal) {
    this.#button.textContent = 'Skip intro';
    this.#button.addEventListener('click', () => { player.currentTime = 85; }, { signal });
    this.replaceChildren(this.#button);
  }
  override update(state: Readonly<PlayerState>) {
    this.hidden = state.currentTime > 85;
  }
}
defineControl('skip-intro', SkipIntro);
```

Put `<skip-intro></skip-intro>` in a layout (level 3 or 4), or directly inside `<xstream-player>` as an overlay.

### Built-in controls

| Element | Purpose |
|---|---|
| `xs-play`, `xs-big-play` | Play and pause |
| `xs-mute`, `xs-volume` | Mute, volume slider |
| `xs-timeline` | Seek bar with buffered range; spans the DVR window for live streams |
| `xs-time` | `type="current"`, `"duration"` or `"remaining"`; time behind live for live streams |
| `xs-live` | Live badge; jumps to the live edge |
| `xs-captions` | Captions on and off |
| `xs-settings` | Menu: quality, speed, audio, captions (`sections="quality speed"`, `speeds="0.5,1,2"`) |
| `xs-pip`, `xs-fullscreen` | Picture-in-picture, fullscreen |
| `xs-spinner`, `xs-error` | Loading and error overlays |
| `xs-spacer` | Fills space in a bar |

Skins can also style the host's state attributes: `data-lifecycle`, `data-started`, `data-paused`, `data-buffering`, `data-ended`, `data-seeking`, `data-live`, `data-fullscreen`, `data-idle`, `data-recovering`, `data-wants-play`.

## Reliability

hls.js retries individual requests. On top of that, the player handles fatal errors:

- **Network errors:** wait, then retry, three times (2 s, 5 s, 10 s). Each attempt has 20 s to recover.
- **Media errors:** recover the media pipeline, three times, at least 5 s apart.
- **Offline:** wait for the connection to return, without using attempts.
- **Counters reset** after 10 s of steady playback.
- **Recovery fails:** the error panel offers Retry, which restores position (or the live edge) and the play state.

Change the limits with `config.recovery`. While recovering, `state.recovering` is set and `xs-recovering` fires.

## Develop

```sh
npm install
npm run dev            # demo: skins, the five levels, a failure playground
npm run typecheck
npm test               # unit tests
npm run test:browser   # builds, then runs the browser tests (Chrome, Firefox, WebKit)
npm run check          # builds, then checks the size budget and the package contents
npm run examples       # packs the package and builds the examples against it
npm run test:examples
```

Browser tests need `npx playwright install firefox webkit` once, and an installed Google Chrome. Test media is generated with ffmpeg by `npm run fixtures` and committed. The design and its reasons are in [docs/SPEC.md](docs/SPEC.md).

## License

MIT. The standalone build includes hls.js, which is Apache-2.0; its license is in `dist/standalone/hls.js.LICENSE.txt`.
