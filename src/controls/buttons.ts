import type { XStreamPlayer } from '../player';
import type { PlayerState } from '../types';
import { makeButton, setButtonMode, XSControl } from './base';

/** Base for one-button toggles: subclasses describe the part, the action and the mode. */
abstract class XSToggle extends XSControl {
  protected abstract readonly buttonPart: string;
  protected button: HTMLButtonElement | null = null;

  protected abstract activate(player: XStreamPlayer): void;
  protected abstract mode(state: Readonly<PlayerState>, player: XStreamPlayer): { mode: string; icon: string; label: string };
  protected available(_state: Readonly<PlayerState>): boolean { return true; }

  override connect(player: XStreamPlayer, signal: AbortSignal): void {
    const button = makeButton(this.buttonPart);
    this.replaceChildren(button);
    this.button = button;
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      this.activate(player);
    }, { signal });
  }

  override update(state: Readonly<PlayerState>): void {
    const { button, player } = this;
    if (!button || !player) return;
    const hidden = !this.available(state);
    if (this.hidden !== hidden) this.hidden = hidden;
    const m = this.mode(state, player);
    setButtonMode(button, m.mode, m.icon, m.label);
  }
}

export class XSMute extends XSToggle {
  protected readonly buttonPart = 'mute-button';
  protected activate(player: XStreamPlayer): void {
    if (player.muted || player.volume === 0) {
      player.muted = false;
      if (player.volume === 0) player.volume = 0.5;
    } else {
      player.muted = true;
    }
  }
  protected mode(state: Readonly<PlayerState>, player: XStreamPlayer) {
    if (state.muted || state.volume === 0) return { mode: 'muted', icon: player.icon('mute'), label: player.labels.unmute };
    const low = state.volume < 0.5;
    return { mode: low ? 'low' : 'high', icon: player.icon(low ? 'volume-low' : 'volume'), label: player.labels.mute };
  }
}

export class XSFullscreen extends XSToggle {
  protected readonly buttonPart = 'fullscreen-button';
  protected activate(player: XStreamPlayer): void {
    player.toggleFullscreen().catch(() => undefined);
  }
  protected override available(state: Readonly<PlayerState>): boolean { return state.can.fullscreen; }
  protected mode(state: Readonly<PlayerState>, player: XStreamPlayer) {
    return state.fullscreen
      ? { mode: 'exit', icon: player.icon('fullscreen-exit'), label: player.labels.exitFullscreen }
      : { mode: 'enter', icon: player.icon('fullscreen'), label: player.labels.fullscreen };
  }
}

export class XSPip extends XSToggle {
  protected readonly buttonPart = 'pip-button';
  protected activate(player: XStreamPlayer): void {
    player.togglePictureInPicture().catch(() => undefined);
  }
  protected override available(state: Readonly<PlayerState>): boolean { return state.can.pip && state.lifecycle === 'ready'; }
  protected mode(state: Readonly<PlayerState>, player: XStreamPlayer) {
    return state.pip
      ? { mode: 'exit', icon: player.icon('pip'), label: player.labels.exitPip }
      : { mode: 'enter', icon: player.icon('pip'), label: player.labels.pip };
  }
}
