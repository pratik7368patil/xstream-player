# Examples

Each example installs xstream-player the way an app would: from the packed package.

| Example | Shows |
|---|---|
| [plain-html](plain-html) | The standalone build with no bundler: attributes, a `<track>`, the `config` property, events, switching skins. |
| [vue3](vue3) | Vue 3 with Vite: `isCustomElement`, `:config.prop`, `@xs-statechange`, a template ref, the hls.js worker, template types. |
| [react19](react19) | React 19 with Vite: `config` as a property, `onxs-statechange`, a ref, the hls.js worker, JSX types. |

## Run them

From the repository root:

```sh
npm install
npm run examples        # builds the package, packs it, installs and builds each example
```

Then serve the repository root and open an example:

```sh
node test/server.mjs 8080
```

- http://127.0.0.1:8080/examples/plain-html/index.html
- http://127.0.0.1:8080/examples/vue3/dist/index.html
- http://127.0.0.1:8080/examples/react19/dist/index.html

By default they play a public test stream. Add `?src=` to play something else, for example the committed fixture: `?src=/test/fixtures/hls-fmp4/master.m3u8`.

For development with hot reload, run `npm run dev` inside `examples/vue3` or `examples/react19` (after `npm run examples` once).

`npm run test:examples` checks all three in Chrome, Firefox and WebKit.

## In your own app

Replace the `file:` dependency with the published version:

```sh
npm install xstream-player
```
