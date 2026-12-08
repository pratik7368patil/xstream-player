import { defineElement, HTMLElementBase } from '../core/dom';
import type { PlayerState } from '../types';
import type { XStreamPlayer } from '../player';

const PLAYER_TAG = 'xstream-player';

/** Finds the player that owns `el`, through shadow roots and light DOM alike. */
export function findPlayer(el: Element): XStreamPlayer | null {
  let node: Node | null = el.parentNode;
  while (node) {
    if (node instanceof Element && node.localName === PLAYER_TAG) return node as XStreamPlayer;
    node = node instanceof ShadowRoot ? node.host : node.parentNode;
  }
  return null;
}

/**
 * Base class for player controls. Controls render into their own light DOM and use only
 * the public player API, so third-party controls have the same access as built-in ones.
 */
export class XSControl extends HTMLElementBase {
  protected player: XStreamPlayer | null = null;
  #lifetime: AbortController | null = null;

  connectedCallback(): void {
    void this.#attach();
  }

  disconnectedCallback(): void {
    this.#lifetime?.abort();
    this.#lifetime = null;
    this.player = null;
  }

  async #attach(): Promise<void> {
    const player = findPlayer(this);
    if (!player) return;
    if (!customElements.get(PLAYER_TAG)) await customElements.whenDefined(PLAYER_TAG);
    if (!this.isConnected || this.#lifetime || findPlayer(this) !== player) return;
    const lifetime = new AbortController();
    this.#lifetime = lifetime;
    this.player = player;
    this.connect(player, lifetime.signal);
    player.subscribe((state, changed) => this.update(state, changed), lifetime.signal);
    this.update(player.state, []);
  }

  /** Called once per connection. Add listeners with `{ signal }` so they are removed. */
  connect(_player: XStreamPlayer, _signal: AbortSignal): void {}

  /** Called with every state change, and once after `connect`. Keep DOM writes conditional. */
  update(_state: Readonly<PlayerState>, _changed: ReadonlyArray<keyof PlayerState>): void {}
}

export function defineControl(name: string, control: CustomElementConstructor): void {
  defineElement(name, control);
}

/** A `<button type="button">` with a part name, for use inside controls. */
export function makeButton(part: string): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.setAttribute('part', part);
  button.className = 'xs-button';
  return button;
}

/** Updates icon and accessible label only when the mode changes. */
export function setButtonMode(button: HTMLButtonElement, mode: string, icon: string, label: string): void {
  if (button.dataset.mode === mode && button.getAttribute('aria-label') === label) return;
  button.dataset.mode = mode;
  button.innerHTML = icon;
  button.setAttribute('aria-label', label);
}
