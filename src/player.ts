import { baseStyles } from './core/base-styles';
import { HTMLElementBase, isBrowser, setAttr, sheet } from './core/dom';
import { CaptionsController } from './core/captions';
import { IdleTimer } from './core/idle';
import { handleKey, type KeyboardTarget } from './core/keyboard';
import { configure, globalOptions } from './core/global';
import { defaultLabels, errorMessage, type Labels } from './core/labels';
import { bindMediaEvents, mediaSnapshot } from './core/media-events';
import { Store } from './core/store';
import { createHlsEngineFactory } from './engines/hls';
import { createNativeEngine } from './engines/native';
import { selectEngine } from './engines/select';
import { isOffline } from './engines/timers';
import type { IconName } from './icons';
import { resolveSkin, SKIN_DEFINED_EVENT, skinSheets, type ResolvedSkin } from './skins/registry';
import type {
  Capabilities, Engine, EngineEmit, EngineEvents, EngineMode, GlobalOptions,
  PlayerConfig, PlayerError, PlayerState, XSEventMap,
} from './types';

const LIVE_EDGE_TOLERANCE_S = 10;
const IDLE_DELAY_MS = 2500;

const OBSERVED = [
  'src', 'type', 'poster', 'loop', 'muted', 'preload', 'crossorigin',
  'autoplay', 'skin', 'engine', 'keyboard', 'label',
] as const;

/** State fields reflected as `data-*` attributes on the host, for skin CSS. */
const REFLECTED: Partial<Record<keyof PlayerState, string>> = {
  lifecycle: 'data-lifecycle',
  started: 'data-started',
  paused: 'data-paused',
  buffering: 'data-buffering',
  ended: 'data-ended',
  seeking: 'data-seeking',
  live: 'data-live',
  fullscreen: 'data-fullscreen',
  idle: 'data-idle',
  recovering: 'data-recovering',
};

function initialState(): PlayerState {
  return {
    lifecycle: 'idle', engine: null,
    started: false, paused: true, ended: false, seeking: false, buffering: false,
    currentTime: 0, duration: 0, buffered: [], seekable: null,
    live: false, atLiveEdge: false,
    volume: 1, muted: false, playbackRate: 1,
    qualities: [], quality: 'auto', activeQuality: null,
    audioTracks: [], audioTrack: null, textTracks: [], textTrack: null,
    fullscreen: false, pip: false, idle: false, recovering: null, error: null,
    can: { quality: false, audioTracks: false, captions: false, volume: true, fullscreen: false, pip: false },
  };
}

interface Deferred {
  promise: Promise<void>;
  resolve: () => void;
  reject: (reason: unknown) => void;
}

function deferred(): Deferred {
  let resolve!: () => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<void>((res, rej) => { resolve = res; reject = rej; });
  promise.catch(() => undefined); // callers who ignore the result must not see unhandled rejections
  return { promise, resolve, reject };
}

function abortError(): DOMException {
  return new DOMException('The load was replaced or the player was removed', 'AbortError');
}

let volumeSettable: boolean | null = null;
function canSetVolume(): boolean {
  if (volumeSettable === null) {
    const probe = document.createElement('video');
    probe.volume = 0.5;
    volumeSettable = probe.volume === 0.5; // iPhone ignores page volume
  }
  return volumeSettable;
}

export class XStreamPlayer extends HTMLElementBase {
  static get observedAttributes(): readonly string[] {
    return OBSERVED;
  }

  /** Changes global defaults, such as where hls.js and its worker come from. */
  static configure(options: Partial<GlobalOptions>): void {
    configure(options);
  }

  readonly #store = new Store<PlayerState>(initialState());
  readonly #shadow: ShadowRoot;
  readonly #video: HTMLVideoElement;
  readonly #container: HTMLDivElement;
  readonly #ui: HTMLDivElement;
  readonly #captionsLayer: HTMLDivElement;
  #captions: CaptionsController | null = null;
  #lastTextTrack: string | null = null;
  #config: PlayerConfig = {};
  #labels: Labels = defaultLabels;
  #skin: ResolvedSkin | null = null;
  #engine: Engine | null = null;
  #generation = 0;
  #lifetime: AbortController | null = null;
  #load: Deferred | null = null;
  #queuedLoad: Deferred | null = null;
  #loadScheduled = false;
  #suppressSrcChange = false;
  #currentSrc: string | null = null;
  #wantsPlay = false;
  #readyPlay: Promise<void> | null = null;
  #lastPosition = 0;
  #wasPlaying = false;
  #destroyed = false;
  #idle: IdleTimer | null = null;

  constructor() {
    super();
    this.#shadow = this.attachShadow({ mode: 'open' });
    this.#container = document.createElement('div');
    this.#container.className = 'xs-container';
    this.#container.setAttribute('part', 'container');
    this.#container.setAttribute('role', 'region');
    this.#container.tabIndex = 0;
    this.#video = document.createElement('video');
    this.#video.setAttribute('part', 'video');
    this.#video.playsInline = true;
    this.#video.setAttribute('playsinline', '');
    this.#video.setAttribute('webkit-playsinline', '');
    // Firefox makes <video> a tab stop; the container already takes keyboard focus.
    this.#video.tabIndex = -1;
    this.#video.controls = false;
    this.#captionsLayer = document.createElement('div');
    this.#captionsLayer.className = 'xs-captions';
    this.#captionsLayer.setAttribute('part', 'captions');
    this.#captionsLayer.hidden = true;
    const overlay = document.createElement('div');
    overlay.className = 'xs-overlay';
    overlay.append(document.createElement('slot'));
    this.#ui = document.createElement('div');
    this.#ui.className = 'xs-ui';
    this.#container.append(this.#video, this.#captionsLayer, overlay, this.#ui);
    this.#shadow.append(this.#container);
    this.#shadow.adoptedStyleSheets = [sheet(baseStyles)];
  }

  // ---- lifecycle ---------------------------------------------------------------------------

  connectedCallback(): void {
    if (this.#destroyed || this.#lifetime) return; // a DOM move keeps the running instance
    for (const name of [
      'config', 'src', 'type', 'poster', 'preload', 'crossOrigin', 'skin', 'engine', 'keyboard', 'label',
      'autoplay', 'loop', 'muted', 'volume', 'playbackRate', 'currentTime',
    ] as const) {
      this.#upgradeProperty(name);
    }
    this.#setup();
  }

  disconnectedCallback(): void {
    // Wait a microtask: a move (remove + insert) reconnects before it runs.
    queueMicrotask(() => {
      if (!this.isConnected) this.#teardown();
    });
  }

  attributeChangedCallback(name: (typeof OBSERVED)[number], _old: string | null, value: string | null): void {
    const video = this.#video;
    switch (name) {
      case 'src':
        if (!this.#suppressSrcChange) this.#scheduleLoad();
        break;
      case 'type':
      case 'engine':
        this.#scheduleLoad();
        break;
      case 'poster':
        if (value === null) video.removeAttribute('poster');
        else video.poster = value;
        break;
      case 'loop':
        video.loop = value !== null;
        break;
      case 'muted':
        video.defaultMuted = value !== null;
        video.muted = value !== null;
        break;
      case 'preload':
        if (value === null) video.removeAttribute('preload');
        else video.preload = value as HTMLVideoElement['preload'];
        break;
      case 'crossorigin':
        if (value === null) video.removeAttribute('crossorigin');
        else video.crossOrigin = value;
        break;
      case 'skin':
        if (this.#lifetime) this.#renderSkin();
        break;
      case 'label':
        this.#applyLabel();
        break;
      default:
        break;
    }
  }

  #upgradeProperty(name: string): void {
    // A property set before the element was defined shadows the class setter; re-apply it.
    if (Object.prototype.hasOwnProperty.call(this, name)) {
      const self = this as unknown as Record<string, unknown>;
      const value = self[name];
      delete self[name];
      self[name] = value;
    }
  }

  #setup(): void {
    const lifetime = new AbortController();
    this.#lifetime = lifetime;
    const { signal } = lifetime;
    const video = this.#video;

    this.#store.set(mediaSnapshot(video));
    bindMediaEvents(video, this.#store, signal, (event) => this.#onMediaEvent(event));
    this.#store.subscribe((state, changed) => this.#onStateChange(state, changed), signal);

    document.addEventListener('fullscreenchange', () => {
      this.#store.set({ fullscreen: document.fullscreenElement === this });
    }, { signal });
    video.addEventListener('webkitbeginfullscreen', () => this.#store.set({ fullscreen: true }), { signal });
    video.addEventListener('webkitendfullscreen', () => this.#store.set({ fullscreen: false }), { signal });
    video.addEventListener('enterpictureinpicture', () => this.#store.set({ pip: true }), { signal });
    video.addEventListener('leavepictureinpicture', () => this.#store.set({ pip: false }), { signal });
    this.#bindInteraction(signal);
    this.#captions = new CaptionsController(video, this.#captionsLayer, ({ tracks, selected }) => {
      if (selected !== null) this.#lastTextTrack = selected;
      this.#store.set({ textTracks: tracks, textTrack: selected });
    }, signal);
    signal.addEventListener('abort', () => { this.#captions = null; }, { once: true });
    // The live edge moves on while paused, when no timeupdate fires.
    const liveTimer = setInterval(() => { if (this.#store.state.live) this.#updateLiveEdge(); }, 1000);
    signal.addEventListener('abort', () => clearInterval(liveTimer), { once: true });

    document.addEventListener(SKIN_DEFINED_EVENT, (event) => {
      const name = (event as CustomEvent<{ name: string }>).detail.name;
      if (name === this.#skinName || this.#skin === null || this.#skin.name !== this.#skinName) this.#renderSkin();
    }, { signal });

    const observer = new MutationObserver(() => {
      this.#mirrorTracks();
      this.#renderSkin();
    });
    observer.observe(this, { childList: true });
    signal.addEventListener('abort', () => observer.disconnect(), { once: true });

    this.#mirrorTracks();
    this.#applyLabel();
    this.#store.set({ can: this.#capabilities(this.#store.state) });
    this.#onStateChange(this.#store.state, Object.keys(REFLECTED) as Array<keyof PlayerState>);
    this.#renderSkin();
    if (this.getAttribute('src')) this.#scheduleLoad();
  }

  #bindInteraction(signal: AbortSignal): void {
    const video = this.#video;
    const idle = new IdleTimer(
      () => this.#config.idleDelayMs ?? IDLE_DELAY_MS,
      () => {
        const s = this.#store.state;
        return !s.paused && !s.ended && s.lifecycle === 'ready' && !this.#focusInControls();
      },
      (value) => this.#store.set({ idle: value }),
    );
    this.#idle = idle;
    signal.addEventListener('abort', () => { idle.dispose(); this.#idle = null; }, { once: true });

    let lastPointer = 'mouse';
    this.addEventListener('pointerdown', (event) => { lastPointer = event.pointerType; }, { signal });
    this.addEventListener('pointermove', (event) => {
      if (event.pointerType !== 'mouse') return;
      // Hovering a control keeps the controls up; hovering the picture starts the countdown.
      this.#holdHover(event.composedPath()[0] !== video);
      idle.wake();
    }, { signal });
    this.addEventListener('pointerleave', (event) => {
      if (event.pointerType !== 'mouse') return;
      this.#holdHover(false);
      idle.sleep();
    }, { signal });
    this.addEventListener('focusin', () => idle.wake(), { signal });

    video.addEventListener('click', () => {
      if (lastPointer === 'touch' || lastPointer === 'pen') {
        // A tap shows or hides the controls; it never pauses (SPEC §6.1).
        if (this.#store.state.idle) idle.wake();
        else idle.sleep();
        return;
      }
      this.togglePlay();
      idle.wake();
    }, { signal });
    video.addEventListener('dblclick', () => {
      if (lastPointer === 'mouse') this.toggleFullscreen().catch(() => undefined);
    }, { signal });

    this.addEventListener('keydown', (event) => {
      // Any key shows the controls first, so a Tab from the hidden-controls state lands on them.
      idle.wake();
      if (this.getAttribute('keyboard') === 'off') return;
      if (handleKey(event, this.#keyboardTarget)) event.preventDefault();
    }, { signal });
  }

  #hoverHeld = false;
  #holdHover(on: boolean): void {
    if (on === this.#hoverHeld) return;
    this.#hoverHeld = on;
    this.#idle?.hold(on);
  }

  #focusInControls(): boolean {
    const active = this.#shadow.activeElement;
    return Boolean(active && this.#ui.contains(active) && active.matches(':focus-visible'));
  }

  readonly #keyboardTarget: KeyboardTarget = {
    togglePlay: () => this.togglePlay(),
    seekBy: (seconds) => {
      const { seekable } = this.#store.state;
      const end = seekable ? seekable[1] : this.#video.duration;
      const start = seekable ? seekable[0] : 0;
      this.currentTime = Math.min(end, Math.max(start, this.#video.currentTime + seconds));
    },
    seekToFraction: (fraction) => {
      const { seekable, live } = this.#store.state;
      if (live && seekable) this.currentTime = seekable[0] + (seekable[1] - seekable[0]) * fraction;
      else if (Number.isFinite(this.#video.duration)) this.currentTime = this.#video.duration * fraction;
    },
    changeVolume: (delta) => {
      this.muted = false;
      this.volume = Math.round((this.#video.volume + delta) * 100) / 100;
    },
    toggleMute: () => { this.muted = !this.muted; },
    toggleFullscreen: () => { this.toggleFullscreen().catch(() => undefined); },
    toggleCaptions: () => this.toggleCaptions(),
    wake: () => this.#idle?.wake(),
  };

  /**
   * Keeps the controls visible while `on` (for example while a menu is open). Calls must be
   * balanced: every `holdControls(true)` needs a matching `holdControls(false)`.
   */
  holdControls(on: boolean): void {
    this.#idle?.hold(on);
  }

  #teardown(): void {
    this.#unload(abortError());
    this.#lifetime?.abort();
    this.#lifetime = null;
    this.#ui.replaceChildren();
    this.#store.set({ lifecycle: 'idle', error: null, recovering: null });
  }

  /** Releases everything. The element stays inert afterwards. Safe to call more than once. */
  destroy(): void {
    if (this.#destroyed) return;
    this.#destroyed = true;
    this.#queuedLoad?.reject(abortError());
    this.#queuedLoad = null;
    this.#teardown();
    this.#video.removeAttribute('src');
    this.#video.load();
  }

  // ---- loading -----------------------------------------------------------------------------

  #scheduleLoad(): void {
    if (this.#loadScheduled || !this.#lifetime) return;
    this.#loadScheduled = true;
    queueMicrotask(() => {
      this.#loadScheduled = false;
      if (!this.#lifetime) return;
      const src = this.getAttribute('src');
      if (src) {
        this.#startLoad(src, {}).catch(() => undefined);
      } else {
        this.#unload(abortError());
        this.#currentSrc = null;
        this.#store.set({ lifecycle: 'idle', error: null, recovering: null, engine: null });
      }
    });
  }

  /**
   * Loads `src` (default: the `src` attribute). Resolves when ready to play; rejects on a
   * fatal error, or with an AbortError if another load replaces it.
   */
  load(src?: string): Promise<void> {
    const target = src ?? this.getAttribute('src');
    if (!target) return Promise.reject(new DOMException('No source to load', 'NotFoundError'));
    if (target !== this.getAttribute('src')) {
      this.#suppressSrcChange = true;
      this.setAttribute('src', target);
      this.#suppressSrcChange = false;
    }
    if (!this.#lifetime) {
      this.#queuedLoad?.reject(abortError());
      this.#queuedLoad = deferred();
      return this.#queuedLoad.promise;
    }
    return this.#startLoad(target, {});
  }

  /** Rebuilds the engine, restoring position and play state. */
  retry(): Promise<void> {
    const src = this.#currentSrc ?? this.getAttribute('src');
    if (!src) return Promise.reject(new DOMException('No source to load', 'NotFoundError'));
    const state = this.#store.state;
    const startTime = state.live ? undefined : this.#lastPosition;
    return this.#startLoad(src, { startTime, resume: this.#wasPlaying || !state.paused });
  }

  #startLoad(src: string, options: { startTime?: number; resume?: boolean }): Promise<void> {
    this.#unload(abortError());
    const generation = ++this.#generation;
    const load = deferred();
    this.#load = load;
    if (this.#queuedLoad) {
      const queued = this.#queuedLoad;
      this.#queuedLoad = null;
      load.promise.then(queued.resolve, queued.reject);
    }
    this.#currentSrc = src;
    this.#wantsPlay = options.resume ?? this.hasAttribute('autoplay');
    this.#readyPlay = null;
    this.#lastPosition = options.startTime ?? 0;
    this.#store.set({
      lifecycle: 'loading', engine: null, error: null, recovering: null, started: false,
      live: false, atLiveEdge: false, qualities: [], quality: 'auto', activeQuality: null,
      audioTracks: [], audioTrack: null,
    });
    this.#reflectWantsPlay();

    const video = this.#video;
    const select = (): void => {
      void selectEngine(src, this.getAttribute('type'), this.#engineMode, {
        loadHls: async () => {
          const mod = (await globalOptions.hlsLoader()) as { default?: unknown } | undefined;
          const Hls = (mod && 'default' in mod ? mod.default : mod) as
            | (Parameters<typeof createHlsEngineFactory>[0])
            | undefined;
          if (!Hls || typeof Hls.isSupported !== 'function' || !Hls.isSupported()) return null;
          return createHlsEngineFactory(Hls, globalOptions.hlsWorkerPath);
        },
        nativeFactory: createNativeEngine,
        canPlayNativeHls: () => video.canPlayType('application/vnd.apple.mpegurl') !== '',
        isOffline,
      }).then((selection) => {
        if (generation !== this.#generation) return;
        if (!selection.ok && selection.reason === 'offline') {
          this.#onEngineEvent('recovering', { kind: 'offline', attempt: 0, delayMs: 0 });
          window.addEventListener('online', () => {
            if (generation === this.#generation) select();
          }, { once: true, ...(this.#lifetime ? { signal: this.#lifetime.signal } : {}) });
          return;
        }
        if (!selection.ok) {
          this.#fail({ code: 'unsupported', message: '', retryable: false, detail: 'No engine can play this source' });
          return;
        }
        this.#store.set({ recovering: null });
        const emit: EngineEmit = (type, detail) => {
          if (generation === this.#generation) this.#onEngineEvent(type, detail);
        };
        const engine = selection.factory(video, { emit, config: this.#config });
        this.#engine = engine;
        this.#store.set({ engine: selection.name });
        engine.load(src, options.startTime !== undefined ? { startTime: options.startTime } : {});
      });
    };
    select();
    return load.promise;
  }

  #unload(reason: unknown): void {
    this.#generation++;
    this.#engine?.destroy();
    this.#engine = null;
    this.#load?.reject(reason);
    this.#load = null;
  }

  get #engineMode(): EngineMode {
    const value = this.getAttribute('engine');
    return value === 'hls' || value === 'native' ? value : 'auto';
  }

  #onEngineEvent<K extends keyof EngineEvents>(type: K, detail: EngineEvents[K]): void {
    const store = this.#store;
    switch (type) {
      case 'ready': {
        store.set({ lifecycle: 'ready', ...mediaSnapshot(this.#video) });
        this.#dispatch('xs-ready', detail as EngineEvents['ready']);
        this.#load?.resolve();
        if (this.#wantsPlay && this.#video.paused) this.#readyPlay = this.#playNow();
        break;
      }
      case 'qualities':
        store.set({ qualities: (detail as EngineEvents['qualities']).qualities });
        break;
      case 'quality': {
        const d = detail as EngineEvents['quality'];
        const before = store.state;
        store.set({ quality: d.selected, activeQuality: d.active });
        if (before.quality !== d.selected || before.activeQuality !== d.active) this.#dispatch('xs-qualitychange', d);
        break;
      }
      case 'audiotracks': {
        const d = detail as EngineEvents['audiotracks'];
        store.set({ audioTracks: d.tracks, audioTrack: d.selected });
        break;
      }
      case 'live':
        store.set({ live: (detail as EngineEvents['live']).live });
        if (store.state.live) this.#updateLiveEdge();
        break;
      case 'recovering': {
        const d = detail as EngineEvents['recovering'];
        store.set({ recovering: d.kind });
        this.#dispatch('xs-recovering', d);
        break;
      }
      case 'recovered': {
        store.set({ recovering: null });
        // A live stream that recovered after its position slid out of the window resumes at the edge.
        const { live, seekable } = store.state;
        if (live && seekable && this.#video.currentTime < seekable[0]) this.seekToLive();
        break;
      }
      case 'fatal':
        this.#fail(detail as EngineEvents['fatal']);
        break;
      default:
        break;
    }
  }

  #fail(error: PlayerError): void {
    const video = this.#video;
    if (video.currentTime > 0) this.#lastPosition = video.currentTime;
    this.#wasPlaying = this.#wantsPlay || !video.paused;
    this.#generation++;
    this.#engine?.destroy();
    this.#engine = null;
    const shown: PlayerError = {
      code: error.code,
      message: errorMessage(error.code, this.#labels),
      retryable: error.retryable,
      ...(error.message ? { detail: error.message } : {}),
    };
    this.#store.set({ lifecycle: 'error', error: shown, recovering: null, buffering: false });
    this.#dispatch('xs-error', shown);
    this.#load?.reject(Object.assign(new Error(shown.message), { code: shown.code, detail: shown.detail }));
    this.#load = null;
  }

  // ---- playback ----------------------------------------------------------------------------

  play(): Promise<void> {
    this.#wantsPlay = true;
    this.#reflectWantsPlay();
    const lifecycle = this.#store.state.lifecycle;
    if (lifecycle === 'loading' && !this.#engine && this.#load) {
      const load = this.#load;
      return load.promise.then(() => this.#readyPlay ?? this.#playNow());
    }
    return this.#playNow();
  }

  pause(): void {
    this.#wantsPlay = false;
    this.#reflectWantsPlay();
    this.#video.pause();
  }

  togglePlay(): void {
    const state = this.#store.state;
    if (state.lifecycle === 'error') return;
    if (this.#video.paused || this.#video.ended) this.play().catch(() => undefined);
    else this.pause();
  }

  #playNow(): Promise<void> {
    const attempt = this.#video.play();
    attempt.catch((error: unknown) => {
      const name = (error as { name?: string } | null)?.name;
      if (name === 'NotAllowedError') {
        this.#wantsPlay = false;
        this.#reflectWantsPlay();
        this.#dispatch('xs-autoplayblocked', null);
      }
    });
    return attempt;
  }

  seekToLive(): void {
    const edge = this.#engine?.getLiveEdge();
    if (edge !== null && edge !== undefined) this.#video.currentTime = edge;
  }

  // ---- properties --------------------------------------------------------------------------

  get src(): string { return this.getAttribute('src') ?? ''; }
  set src(value: string) { this.setAttribute('src', value); }

  // Properties that mirror attributes, so frameworks and scripts can use either.
  get type(): string { return this.getAttribute('type') ?? ''; }
  set type(value: string) { this.#reflect('type', value); }
  get poster(): string { return this.getAttribute('poster') ?? ''; }
  set poster(value: string) { this.#reflect('poster', value); }
  get preload(): string { return this.getAttribute('preload') ?? ''; }
  set preload(value: string) { this.#reflect('preload', value); }
  get crossOrigin(): string | null { return this.getAttribute('crossorigin'); }
  set crossOrigin(value: string | null) { this.#reflect('crossorigin', value); }
  get skin(): string { return this.getAttribute('skin') || 'default'; }
  set skin(value: string) { this.#reflect('skin', value); }
  get engine(): EngineMode { return this.#engineMode; }
  set engine(value: EngineMode) { this.#reflect('engine', value); }
  get keyboard(): 'focus' | 'off' { return this.getAttribute('keyboard') === 'off' ? 'off' : 'focus'; }
  set keyboard(value: 'focus' | 'off') { this.#reflect('keyboard', value); }
  get label(): string { return this.getAttribute('label') ?? ''; }
  set label(value: string) { this.#reflect('label', value); }
  get autoplay(): boolean { return this.hasAttribute('autoplay'); }
  set autoplay(value: boolean) { this.toggleAttribute('autoplay', Boolean(value)); }
  get loop(): boolean { return this.hasAttribute('loop'); }
  set loop(value: boolean) { this.toggleAttribute('loop', Boolean(value)); }

  #reflect(name: string, value: string | null | undefined): void {
    if (value === null || value === undefined) this.removeAttribute(name);
    else this.setAttribute(name, String(value));
  }

  get currentTime(): number { return this.#video.currentTime; }
  set currentTime(value: number) {
    if (!Number.isFinite(value)) return;
    const { duration } = this.#video;
    this.#video.currentTime = Math.max(0, Number.isFinite(duration) && duration > 0 ? Math.min(value, duration) : value);
  }

  get volume(): number { return this.#video.volume; }
  set volume(value: number) {
    if (Number.isFinite(value)) this.#video.volume = Math.min(1, Math.max(0, value));
  }

  get muted(): boolean { return this.#video.muted; }
  set muted(value: boolean) { this.#video.muted = Boolean(value); }

  get playbackRate(): number { return this.#video.playbackRate; }
  set playbackRate(value: number) {
    if (Number.isFinite(value) && value > 0) this.#video.playbackRate = value;
  }

  get duration(): number { return this.#store.state.duration; }
  get paused(): boolean { return this.#video.paused; }
  get ended(): boolean { return this.#video.ended; }
  get error(): PlayerError | null { return this.#store.state.error; }

  get qualities(): PlayerState['qualities'] { return this.#store.state.qualities; }
  get quality(): 'auto' | string { return this.#store.state.quality; }
  set quality(id: 'auto' | string) { this.#engine?.setQuality(id); }

  get audioTracks(): PlayerState['audioTracks'] { return this.#store.state.audioTracks; }
  get audioTrack(): string | null { return this.#store.state.audioTrack; }
  set audioTrack(id: string | null) { if (id !== null) this.#engine?.setAudioTrack(id); }

  get textTracks(): PlayerState['textTracks'] { return this.#store.state.textTracks; }
  get textTrack(): string | null { return this.#store.state.textTrack; }
  set textTrack(id: string | null) { this.#captions?.select(id); }

  /**
   * Turns captions off, or back on with the last track used (else one in the page's
   * language, else the first).
   */
  toggleCaptions(): void {
    const { textTracks, textTrack } = this.#store.state;
    if (textTrack !== null) {
      this.textTrack = null;
      return;
    }
    if (textTracks.length === 0) return;
    const language = (navigator.language || '').split('-')[0]?.toLowerCase() ?? '';
    const pick = textTracks.find((t) => t.id === this.#lastTextTrack)
      ?? textTracks.find((t) => language !== '' && t.language.toLowerCase().split('-')[0] === language)
      ?? textTracks[0];
    if (pick) this.textTrack = pick.id;
  }

  /** Read-only snapshot of the player state. */
  get state(): Readonly<PlayerState> { return this.#store.state; }

  /** Calls `listener` on every state change until `signal` aborts. Returns an unsubscribe function. */
  subscribe(
    listener: (state: Readonly<PlayerState>, changed: Array<keyof PlayerState>) => void,
    signal?: AbortSignal,
  ): () => void {
    return this.#store.subscribe(listener, signal);
  }

  get config(): PlayerConfig { return this.#config; }
  set config(value: PlayerConfig) {
    this.#config = value ?? {};
    this.#labels = { ...defaultLabels, ...this.#config.labels };
    this.#applyLabel();
    if (this.#lifetime) this.#renderSkin();
  }

  get labels(): Readonly<Labels> { return this.#labels; }

  /** SVG markup for `name` from the current skin. */
  icon(name: IconName): string {
    return this.#skin?.icons[name] ?? '';
  }

  /** The internal media element. Read from it; control playback through the player. */
  get media(): HTMLVideoElement { return this.#video; }

  // ---- fullscreen and picture in picture ---------------------------------------------------

  async enterFullscreen(): Promise<void> {
    if (document.fullscreenEnabled && this.requestFullscreen) {
      await this.requestFullscreen({ navigationUI: 'hide' });
      return;
    }
    const video = this.#video as HTMLVideoElement & { webkitEnterFullscreen?: () => void };
    video.webkitEnterFullscreen?.();
  }

  async exitFullscreen(): Promise<void> {
    if (document.fullscreenElement === this) await document.exitFullscreen();
    const video = this.#video as HTMLVideoElement & { webkitExitFullscreen?: () => void };
    if (this.#store.state.fullscreen) video.webkitExitFullscreen?.();
  }

  async toggleFullscreen(): Promise<void> {
    return this.#store.state.fullscreen ? this.exitFullscreen() : this.enterFullscreen();
  }

  async togglePictureInPicture(): Promise<void> {
    if (document.pictureInPictureElement === this.#video) await document.exitPictureInPicture();
    else await this.#video.requestPictureInPicture();
  }

  // ---- rendering ---------------------------------------------------------------------------

  get #skinName(): string {
    return this.getAttribute('skin') || 'default';
  }

  #renderSkin(): void {
    if (!this.#lifetime) return;
    const name = this.#skinName;
    let skin: ResolvedSkin | null = null;
    if (name !== 'none') {
      skin = resolveSkin(name);
      if (!skin && name !== 'default') {
        console.warn(`[xstream-player] Unknown skin "${name}"; using "default" until it is defined.`);
        skin = resolveSkin('default');
      }
    }
    this.#skin = skin;
    this.#shadow.adoptedStyleSheets = [sheet(baseStyles), ...(skin ? skinSheets(skin) : [])];
    const template = this.querySelector<HTMLTemplateElement>(':scope > template[data-layout]');
    if (template) this.#ui.replaceChildren(template.content.cloneNode(true));
    else this.#ui.innerHTML = skin?.layout ?? '';
  }

  #mirrorTracks(): void {
    const video = this.#video;
    for (const old of video.querySelectorAll('track[data-xs-mirror]')) old.remove();
    for (const track of this.querySelectorAll(':scope > track')) {
      const copy = track.cloneNode(true) as HTMLTrackElement;
      copy.setAttribute('data-xs-mirror', '');
      video.append(copy);
    }
  }

  #applyLabel(): void {
    this.#container.setAttribute('aria-label', this.getAttribute('label') || this.#labels.player);
  }

  #reflectWantsPlay(): void {
    setAttr(this, 'data-wants-play', this.#wantsPlay ? '' : null);
  }

  #capabilities(state: Readonly<PlayerState>): Capabilities {
    const video = this.#video as HTMLVideoElement & { webkitEnterFullscreen?: unknown };
    return {
      quality: state.qualities.length > 1,
      audioTracks: state.audioTracks.length > 1,
      captions: state.textTracks.length > 0,
      volume: isBrowser ? canSetVolume() : true,
      fullscreen: Boolean(document.fullscreenEnabled || typeof video.webkitEnterFullscreen === 'function'),
      pip: Boolean(document.pictureInPictureEnabled) && !video.disablePictureInPicture,
    };
  }

  #onStateChange(state: Readonly<PlayerState>, changed: ReadonlyArray<keyof PlayerState>): void {
    for (const key of changed) {
      const attribute = REFLECTED[key];
      if (!attribute) continue;
      const value = state[key];
      setAttr(this, attribute, typeof value === 'string' ? value : value ? '' : null);
    }
    if (changed.includes('paused') || changed.includes('ended') || changed.includes('lifecycle')) this.#idle?.refresh();
    this.#dispatch('xs-statechange', { state, changed: [...changed] });
    if (changed.includes('qualities') || changed.includes('audioTracks') || changed.includes('textTracks')) {
      this.#store.set({ can: this.#capabilities(state) });
    }
  }

  #onMediaEvent(event: Event): void {
    const video = this.#video;
    if (event.type === 'timeupdate') {
      if (video.currentTime > 0) this.#lastPosition = video.currentTime;
      if (this.#store.state.live) this.#updateLiveEdge();
    }
    if (event.type === 'playing' || event.type === 'pause') {
      this.#wantsPlay = event.type === 'playing';
      this.#reflectWantsPlay();
    }
    this.dispatchEvent(new Event(event.type));
  }

  #updateLiveEdge(): void {
    const edge = this.#engine?.getLiveEdge() ?? null;
    this.#store.set({ atLiveEdge: edge === null || edge - this.#video.currentTime < LIVE_EDGE_TOLERANCE_S });
  }

  #dispatch<K extends keyof XSEventMap>(type: K, detail: XSEventMap[K]['detail']): void {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }
}

export interface XStreamPlayer {
  addEventListener<K extends keyof XSEventMap>(
    type: K, listener: (this: XStreamPlayer, event: XSEventMap[K]) => void, options?: boolean | AddEventListenerOptions,
  ): void;
  addEventListener<K extends keyof HTMLElementEventMap>(
    type: K, listener: (this: XStreamPlayer, event: HTMLElementEventMap[K]) => void, options?: boolean | AddEventListenerOptions,
  ): void;
  addEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions): void;
  removeEventListener<K extends keyof XSEventMap>(
    type: K, listener: (this: XStreamPlayer, event: XSEventMap[K]) => void, options?: boolean | EventListenerOptions,
  ): void;
  removeEventListener<K extends keyof HTMLElementEventMap>(
    type: K, listener: (this: XStreamPlayer, event: HTMLElementEventMap[K]) => void, options?: boolean | EventListenerOptions,
  ): void;
  removeEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | EventListenerOptions): void;
}

declare global {
  interface HTMLElementTagNameMap {
    'xstream-player': XStreamPlayer;
  }
}
