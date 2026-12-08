import { setAttr } from '../core/dom';
import type { XStreamPlayer } from '../player';
import type { PlayerState } from '../types';
import { makeButton, XSControl } from './base';

/** Loading indicator. Skins show it from `data-buffering`; base styles add a 300 ms delay. */
export class XSSpinner extends XSControl {
  override connect(player: XStreamPlayer): void {
    const el = document.createElement('div');
    el.setAttribute('part', 'spinner');
    el.innerHTML = player.icon('spinner');
    this.replaceChildren(el);
  }
}

/** Error panel with Retry, and a notice while recovering. */
export class XSError extends XSControl {
  #panel: HTMLDivElement | null = null;
  #message: HTMLParagraphElement | null = null;
  #retry: HTMLButtonElement | null = null;

  override connect(player: XStreamPlayer, signal: AbortSignal): void {
    const panel = document.createElement('div');
    panel.setAttribute('part', 'error');
    panel.setAttribute('role', 'alert');
    const message = document.createElement('p');
    message.className = 'xs-error-message';
    const retry = makeButton('retry-button');
    retry.textContent = player.labels.retry;
    retry.addEventListener('click', (event) => {
      event.stopPropagation();
      player.retry().catch(() => undefined);
    }, { signal });
    panel.append(message, retry);
    this.replaceChildren(panel);
    this.#panel = panel;
    this.#message = message;
    this.#retry = retry;
  }

  override update(state: Readonly<PlayerState>): void {
    const player = this.player;
    if (!player || !this.#panel || !this.#message || !this.#retry) return;
    let text = '';
    let kind: string | null = null;
    if (state.lifecycle === 'error' && state.error) {
      text = state.error.message;
      kind = 'error';
    } else if (state.recovering === 'offline') {
      text = player.labels.offline;
      kind = 'recovering';
    } else if (state.recovering === 'network') {
      text = player.labels.recovering;
      kind = 'recovering';
    }
    this.hidden = kind === null;
    setAttr(this, 'data-kind', kind);
    if (this.#message.textContent !== text) this.#message.textContent = text;
    this.#retry.hidden = !(kind === 'error' && state.error?.retryable);
  }
}

/** Flexible empty space for layouts. */
export class XSSpacer extends XSControl {}
