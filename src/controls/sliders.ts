import { setAttr } from '../core/dom';
import { formatTime, spokenProgress, spokenTime } from '../core/time';
import type { XStreamPlayer } from '../player';
import type { PlayerState } from '../types';
import { XSControl } from './base';

function makeRange(part: string, label: string): HTMLInputElement {
  const input = document.createElement('input');
  input.type = 'range';
  input.className = 'xs-range';
  input.setAttribute('part', part);
  input.setAttribute('aria-label', label);
  return input;
}

function setStyleVar(el: HTMLElement, name: string, value: string): void {
  if (el.style.getPropertyValue(name) !== value) el.style.setProperty(name, value);
}

const pct = (n: number) => `${Math.round(Math.min(1, Math.max(0, n)) * 10000) / 100}%`;

/** Volume slider. Hidden where pages cannot set volume (iPhone). */
export class XSVolume extends XSControl {
  #input: HTMLInputElement | null = null;

  override connect(player: XStreamPlayer, signal: AbortSignal): void {
    const input = makeRange('volume-slider', player.labels.volume);
    input.min = '0';
    input.max = '1';
    input.step = '0.05';
    input.addEventListener('input', () => {
      const value = Number(input.value);
      player.volume = value;
      player.muted = value === 0;
    }, { signal });
    input.addEventListener('click', (event) => event.stopPropagation(), { signal });
    this.replaceChildren(input);
    this.#input = input;
  }

  override update(state: Readonly<PlayerState>): void {
    const input = this.#input;
    if (!input) return;
    const hidden = !state.can.volume;
    if (this.hidden !== hidden) this.hidden = hidden;
    const value = state.muted ? 0 : state.volume;
    if (Number(input.value) !== value) input.value = String(value);
    setAttr(input, 'aria-valuetext', `${Math.round(value * 100)}%`);
    setStyleVar(input, '--xs-fill', pct(value));
  }
}

/** Seek bar with the buffered range drawn behind it. Arrow keys step 5 seconds. */
export class XSTimeline extends XSControl {
  #input: HTMLInputElement | null = null;
  #dragging = false;
  #pending: number | null = null;
  #frame = 0;

  override connect(player: XStreamPlayer, signal: AbortSignal): void {
    const input = makeRange('timeline', player.labels.seek);
    input.min = '0';
    input.max = '0';
    input.step = 'any';
    const seek = (time: number) => {
      this.#pending = time;
      if (this.#frame) return;
      this.#frame = requestAnimationFrame(() => {
        this.#frame = 0;
        if (this.#pending !== null) player.currentTime = this.#pending;
        this.#pending = null;
      });
    };
    input.addEventListener('pointerdown', () => { this.#dragging = true; player.holdControls(true); }, { signal });
    const release = () => {
      if (!this.#dragging) return;
      this.#dragging = false;
      player.holdControls(false);
    };
    input.addEventListener('pointerup', release, { signal });
    input.addEventListener('pointercancel', release, { signal });
    input.addEventListener('change', release, { signal });
    input.addEventListener('input', () => {
      const time = Number(input.value);
      this.#paint(time, player.state);
      seek(time);
    }, { signal });
    input.addEventListener('keydown', (event) => {
      const step = event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -5
        : event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 5 : 0;
      if (!step) return;
      event.preventDefault();
      const [min, max] = this.#bounds(player.state);
      player.currentTime = Math.min(max, Math.max(min, player.currentTime + step));
    }, { signal });
    input.addEventListener('click', (event) => event.stopPropagation(), { signal });
    signal.addEventListener('abort', () => {
      if (this.#frame) cancelAnimationFrame(this.#frame);
      this.#frame = 0;
      if (this.#dragging) player.holdControls(false);
      this.#dragging = false;
    }, { once: true });
    this.replaceChildren(input);
    this.#input = input;
  }

  #bounds(state: Readonly<PlayerState>): [number, number] {
    if (state.live && state.seekable) return state.seekable;
    return [0, Number.isFinite(state.duration) ? state.duration : 0];
  }

  #paint(time: number, state: Readonly<PlayerState>): void {
    const input = this.#input;
    const player = this.player;
    if (!input || !player) return;
    const [min, max] = this.#bounds(state);
    const span = max - min;
    let bufferedEnd = time;
    for (const [start, end] of state.buffered) {
      if (time >= start - 0.5 && time <= end) bufferedEnd = end;
    }
    setStyleVar(input, '--xs-fill', span > 0 ? pct((time - min) / span) : '0%');
    setStyleVar(input, '--xs-buffered', span > 0 ? pct((bufferedEnd - min) / span) : '0%');
    const text = state.live
      ? player.labels.behindLive.replace('{time}', spokenTime(max - time, player.labels))
      : spokenProgress(time - min, span, player.labels);
    setAttr(input, 'aria-valuetext', text);
  }

  override update(state: Readonly<PlayerState>): void {
    const input = this.#input;
    if (!input) return;
    const [min, max] = this.#bounds(state);
    if (input.min !== String(min)) input.min = String(min);
    if (input.max !== String(max)) input.max = String(max);
    input.disabled = max <= min;
    if (this.#dragging) return;
    if (Number(input.value) !== state.currentTime) input.value = String(state.currentTime);
    this.#paint(state.currentTime, state);
  }
}

/** Time text: `type="current"` (default), `"duration"` or `"remaining"`. */
export class XSTime extends XSControl {
  #text: HTMLSpanElement | null = null;

  override connect(): void {
    const text = document.createElement('span');
    text.setAttribute('part', 'time');
    text.className = 'xs-time';
    this.replaceChildren(text);
    this.#text = text;
  }

  override update(state: Readonly<PlayerState>): void {
    const text = this.#text;
    if (!text) return;
    const duration = Number.isFinite(state.duration) ? state.duration : 0;
    const type = this.getAttribute('type') ?? 'current';
    let value: string;
    let hidden = false;
    if (state.live) {
      // Positions in a live window mean nothing to viewers; show how far behind live instead.
      const end = state.seekable?.[1] ?? state.currentTime;
      hidden = type !== 'current' || state.atLiveEdge;
      value = `-${formatTime(Math.max(0, end - state.currentTime))}`;
    } else if (type === 'duration') value = formatTime(duration);
    else if (type === 'remaining') value = `-${formatTime(Math.max(0, duration - state.currentTime), duration)}`;
    else value = formatTime(state.currentTime, duration);
    if (this.hidden !== hidden) this.hidden = hidden;
    if (text.textContent !== value) text.textContent = value;
  }
}
