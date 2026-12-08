import type { XStreamPlayer } from '../player';
import type { PlayerState } from '../types';
import { makeButton, setButtonMode, XSControl } from './base';

interface Choice {
  value: string;
  label: string;
  checked: boolean;
}

interface Section {
  id: string;
  label: string;
  summary: string;
  choices: Choice[];
  select: (value: string) => void;
}

const DEFAULT_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const WATCHED: ReadonlyArray<keyof PlayerState> = [
  'qualities', 'quality', 'activeQuality', 'playbackRate', 'audioTracks', 'audioTrack', 'textTracks', 'textTrack', 'can',
];

let menuIds = 0;

/**
 * Settings menu: quality and speed (milestone 3 adds audio and captions).
 * `sections="quality speed"` picks and orders the sections; `speeds="0.5,1,2"` sets the speeds.
 */
export class XSSettings extends XSControl {
  #button: HTMLButtonElement | null = null;
  #menu: HTMLDivElement | null = null;
  #open = false;
  #page: string | null = null;
  #menuSignal: AbortController | null = null;

  override connect(player: XStreamPlayer, signal: AbortSignal): void {
    const button = makeButton('settings-button');
    const menu = document.createElement('div');
    menu.setAttribute('part', 'menu');
    menu.setAttribute('role', 'menu');
    menu.id = `xs-menu-${++menuIds}`;
    menu.hidden = true;
    menu.tabIndex = -1;
    button.setAttribute('aria-haspopup', 'menu');
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-controls', menu.id);
    setButtonMode(button, 'settings', player.icon('settings'), player.labels.settings);
    this.replaceChildren(button, menu);
    this.#button = button;
    this.#menu = menu;

    button.addEventListener('click', (event) => {
      event.stopPropagation();
      if (this.#open) this.close(false);
      else this.open(event.detail === 0); // detail 0: keyboard activation
    }, { signal });
    menu.addEventListener('click', (event) => event.stopPropagation(), { signal });
    // On the whole control, not the menu: a menu opened by mouse leaves focus on the button,
    // and Escape and the arrow keys must still work there.
    this.addEventListener('keydown', (event) => this.#onKey(event), { signal });
    signal.addEventListener('abort', () => { if (this.#open) this.close(false); }, { once: true });
  }

  #sections(state: Readonly<PlayerState>): Section[] {
    const player = this.player;
    if (!player) return [];
    const labels = player.labels;
    const wanted = (this.getAttribute('sections') ?? 'quality speed audio captions').split(/\s+/);
    const all: Record<string, Section | null> = {
      quality: state.can.quality ? this.#qualitySection(state, player) : null,
      speed: {
        id: 'speed',
        label: labels.speed,
        summary: state.playbackRate === 1 ? labels.normalSpeed : `${state.playbackRate}×`,
        choices: this.#speeds().map((rate) => ({
          value: String(rate),
          label: rate === 1 ? labels.normalSpeed : `${rate}×`,
          checked: state.playbackRate === rate,
        })),
        select: (value) => { player.playbackRate = Number(value); },
      },
      audio: state.can.audioTracks ? {
        id: 'audio',
        label: labels.audio,
        summary: state.audioTracks.find((t) => t.id === state.audioTrack)?.label ?? '',
        choices: state.audioTracks.map((t) => ({ value: t.id, label: t.label, checked: t.id === state.audioTrack })),
        select: (value) => { player.audioTrack = value; },
      } : null,
      captions: state.can.captions ? {
        id: 'captions',
        label: labels.captions,
        summary: state.textTracks.find((t) => t.id === state.textTrack)?.label ?? labels.captionsOff,
        choices: [
          { value: '', label: labels.captionsOff, checked: state.textTrack === null },
          ...state.textTracks.map((t) => ({ value: t.id, label: t.label, checked: t.id === state.textTrack })),
        ],
        select: (value) => { player.textTrack = value === '' ? null : value; },
      } : null,
    };
    return wanted.map((id) => all[id]).filter((s): s is Section => Boolean(s));
  }

  #qualitySection(state: Readonly<PlayerState>, player: XStreamPlayer): Section {
    const labels = player.labels;
    const active = state.qualities.find((q) => q.id === state.activeQuality);
    const autoLabel = active ? `${labels.auto} (${active.label})` : labels.auto;
    const sorted = [...state.qualities].sort((a, b) => b.height - a.height || b.bitrate - a.bitrate);
    return {
      id: 'quality',
      label: labels.quality,
      summary: state.quality === 'auto' ? autoLabel : state.qualities.find((q) => q.id === state.quality)?.label ?? '',
      choices: [
        { value: 'auto', label: autoLabel, checked: state.quality === 'auto' },
        ...sorted.map((q) => ({ value: q.id, label: q.label, checked: state.quality === q.id })),
      ],
      select: (value) => { player.quality = value; },
    };
  }

  #speeds(): number[] {
    const attr = this.getAttribute('speeds');
    if (!attr) return DEFAULT_SPEEDS;
    const list = attr.split(',').map(Number).filter((n) => Number.isFinite(n) && n > 0);
    return list.length ? list : DEFAULT_SPEEDS;
  }

  open(focusFirst = true): void {
    const player = this.player;
    if (!player || this.#open || !this.#menu || !this.#button) return;
    this.#open = true;
    this.#page = null;
    player.holdControls(true);
    this.#menu.hidden = false;
    this.#button.setAttribute('aria-expanded', 'true');
    this.setAttribute('data-open', '');
    this.#render(player.state, focusFirst ? 0 : null);
    // Opened by mouse: Safari and Firefox don't focus a clicked button, so put focus on the
    // menu itself (no visible ring) so Escape and the arrow keys reach it.
    if (!focusFirst) this.#menu.focus({ preventScroll: true });
    const ac = new AbortController();
    this.#menuSignal = ac;
    // Close on any press outside the control.
    document.addEventListener('pointerdown', (event) => {
      if (!event.composedPath().includes(this)) this.close(false);
    }, { signal: ac.signal, capture: true });
  }

  close(returnFocus = true): void {
    if (!this.#open) return;
    this.#open = false;
    this.#page = null;
    this.#menuSignal?.abort();
    this.#menuSignal = null;
    this.player?.holdControls(false);
    if (this.#menu) {
      this.#menu.hidden = true;
      this.#menu.replaceChildren();
    }
    this.#button?.setAttribute('aria-expanded', 'false');
    this.removeAttribute('data-open');
    if (returnFocus) this.#button?.focus();
  }

  get isOpen(): boolean { return this.#open; }

  #render(state: Readonly<PlayerState>, focusIndex: number | null): void {
    const menu = this.#menu;
    const player = this.player;
    if (!menu || !player) return;
    const sections = this.#sections(state);
    const page = this.#page ? sections.find((s) => s.id === this.#page) : undefined;
    const items: HTMLButtonElement[] = [];
    const item = (role: string, label: string, extra?: string) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'xs-menu-item';
      el.setAttribute('part', 'menu-item');
      el.setAttribute('role', role);
      el.tabIndex = -1;
      const text = document.createElement('span');
      text.className = 'xs-menu-label';
      text.textContent = label;
      el.append(text);
      if (extra !== undefined) {
        const value = document.createElement('span');
        value.className = 'xs-menu-value';
        value.textContent = extra;
        el.append(value);
      }
      items.push(el);
      return el;
    };

    if (!page) {
      this.#page = null;
      menu.setAttribute('aria-label', player.labels.settings);
      for (const section of sections) {
        const el = item('menuitem', section.label, section.summary);
        el.setAttribute('aria-haspopup', 'menu');
        el.insertAdjacentHTML('beforeend', `<span class="xs-menu-icon">${player.icon('chevron')}</span>`);
        el.dataset.section = section.id;
        el.addEventListener('click', () => this.#openPage(section.id));
      }
    } else {
      menu.setAttribute('aria-label', page.label);
      const back = item('menuitem', page.label);
      back.classList.add('xs-menu-back');
      back.insertAdjacentHTML('afterbegin', `<span class="xs-menu-icon">${player.icon('back')}</span>`);
      back.addEventListener('click', () => this.#back());
      for (const choice of page.choices) {
        const el = item('menuitemradio', choice.label);
        el.setAttribute('aria-checked', String(choice.checked));
        el.insertAdjacentHTML('afterbegin', `<span class="xs-menu-check">${player.icon('check')}</span>`);
        el.addEventListener('click', () => {
          page.select(choice.value);
          this.close(true);
        });
      }
    }
    menu.replaceChildren(...items);
    if (focusIndex !== null) items[Math.min(focusIndex, items.length - 1)]?.focus();
  }

  #openPage(id: string): void {
    const player = this.player;
    if (!player) return;
    this.#page = id;
    const section = this.#sections(player.state).find((s) => s.id === id);
    const checked = section ? section.choices.findIndex((c) => c.checked) : -1;
    this.#render(player.state, checked >= 0 ? checked + 1 : 1);
  }

  #back(): void {
    const player = this.player;
    if (!player) return;
    const from = this.#page;
    this.#page = null;
    const index = this.#sections(player.state).findIndex((s) => s.id === from);
    this.#render(player.state, Math.max(0, index));
  }

  #onKey(event: KeyboardEvent): void {
    const menu = this.#menu;
    if (!menu || !this.#open) return;
    const items = [...menu.querySelectorAll<HTMLButtonElement>('.xs-menu-item')];
    const current = items.indexOf(event.composedPath()[0] as HTMLButtonElement);
    const focus = (i: number) => items[(i + items.length) % items.length]?.focus();
    switch (event.key) {
      case 'ArrowDown': focus(current + 1); break;
      case 'ArrowUp': focus(current - 1); break;
      case 'Home': focus(0); break;
      case 'End': focus(items.length - 1); break;
      case 'ArrowRight': {
        const target = items[current];
        if (target?.dataset.section) this.#openPage(target.dataset.section);
        break;
      }
      case 'ArrowLeft':
        if (this.#page) this.#back();
        break;
      case 'Escape':
        if (this.#page) this.#back();
        else this.close(true);
        break;
      case 'Tab':
        this.close(false);
        return;
      default:
        return;
    }
    event.preventDefault();
    event.stopPropagation();
  }

  override update(state: Readonly<PlayerState>, changed: ReadonlyArray<keyof PlayerState>): void {
    const hidden = this.#sections(state).length === 0;
    if (this.hidden !== hidden) this.hidden = hidden;
    if (hidden && this.#open) this.close(false);
    if (!this.#open || !changed.some((key) => WATCHED.includes(key))) return;
    const menu = this.#menu;
    const active = this.player?.shadowRoot?.activeElement;
    const items = menu ? [...menu.querySelectorAll('.xs-menu-item')] : [];
    const index = active ? items.indexOf(active) : -1;
    this.#render(state, index >= 0 ? index : null);
  }
}
