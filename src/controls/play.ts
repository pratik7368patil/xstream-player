import type { XStreamPlayer } from '../player';
import type { PlayerState } from '../types';
import { makeButton, setButtonMode, XSControl } from './base';

function mode(state: Readonly<PlayerState>): 'play' | 'pause' | 'replay' {
  if (state.ended) return 'replay';
  return state.paused ? 'play' : 'pause';
}

/** Play/pause toggle. */
export class XSPlay extends XSControl {
  protected buttonPart = 'play-button';
  #button: HTMLButtonElement | null = null;

  override connect(player: XStreamPlayer, signal: AbortSignal): void {
    const button = makeButton(this.buttonPart);
    this.replaceChildren(button);
    this.#button = button;
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      player.togglePlay();
    }, { signal });
  }

  override update(state: Readonly<PlayerState>): void {
    const button = this.#button;
    const player = this.player;
    if (!button || !player) return;
    const m = mode(state);
    setButtonMode(button, m, player.icon(m), player.labels[m]);
  }
}

/** Large centered play button, shown by skins before playback starts and when paused. */
export class XSBigPlay extends XSPlay {
  protected override buttonPart = 'big-play-button';
}
