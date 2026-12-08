import { defineControl, defineSkin, XSControl, type PlayerState, type XStreamPlayer } from '../src/index';
import '../src/skins/minimal';
import '../src/skins/theater';

// Level 4: a reusable skin that extends the default one.
defineSkin('brand', {
  extends: 'default',
  styles: /* css */ `
    [part="controls"] { background: linear-gradient(transparent, rgb(30 27 75 / 0.9)); }
    .xs-range { --xs-accent: #a78bfa; }
    xs-big-play .xs-button { background: #7c3aed; border-radius: 16px; }
  `,
  icons: {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2"/><path fill="currentColor" d="M10 8l6 4-6 4z"/></svg>',
  },
});

// Level 5: a custom control using only the public player API.
class SkipIntro extends XSControl {
  #button: HTMLButtonElement | null = null;
  override connect(player: XStreamPlayer, signal: AbortSignal): void {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('part', 'skip-intro');
    button.textContent = 'Skip intro';
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      player.currentTime = 6;
    }, { signal });
    this.replaceChildren(button);
    this.#button = button;
  }
  override update(state: Readonly<PlayerState>): void {
    if (this.#button) this.hidden = !state.started || state.currentTime >= 6;
  }
}
defineControl('demo-skip-intro', SkipIntro);

const source = document.querySelector<HTMLSelectElement>('#source')!;
const applySource = () => {
  for (const player of document.querySelectorAll<XStreamPlayer>('.skin-demo')) player.src = source.value;
};
source.addEventListener('change', applySource);
applySource();

// Failure playground.
const playground = document.querySelector<XStreamPlayer>('#playground-player')!;
const log = document.querySelector('#log')!;
const note = (text: string) => {
  const li = document.createElement('li');
  li.textContent = `${new Date().toLocaleTimeString()} — ${text}`;
  log.prepend(li);
};
playground.config = {
  recovery: { networkDelaysMs: [1000, 2000, 4000] },
  hls: {
    manifestLoadPolicy: { default: { maxTimeToFirstByteMs: 8000, maxLoadTimeMs: 10000,
      timeoutRetry: { maxNumRetry: 0, retryDelayMs: 0, maxRetryDelayMs: 0 },
      errorRetry: { maxNumRetry: 0, retryDelayMs: 0, maxRetryDelayMs: 0 } } },
  },
};
playground.addEventListener('xs-ready', (e) => note(`ready (${e.detail.engine})`));
playground.addEventListener('xs-recovering', (e) => note(`recovering: ${e.detail.kind}, attempt ${e.detail.attempt}, in ${e.detail.delayMs} ms`));
playground.addEventListener('xs-error', (e) => note(`error: ${e.detail.code} — ${e.detail.detail ?? ''}`));
playground.addEventListener('ended', () => note('ended'));
document.querySelector('#load')!.addEventListener('click', async () => {
  const mode = document.querySelector<HTMLInputElement>('input[name="mode"]:checked')!.value;
  await fetch('/fail/reset/test/fixtures/README.md');
  const path = '/test/fixtures/hls-ts/master.m3u8';
  note(`loading with "${mode}"`);
  playground.src = mode === 'none' ? path : `/fail/${mode}${path}`;
  playground.play().catch(() => undefined);
});

Object.assign(window, { players: document.querySelectorAll('xstream-player') });
