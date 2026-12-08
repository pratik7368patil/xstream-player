import type { HlsConfig } from 'hls.js';
import type { Labels } from './core/labels';
import type { RecoveryOptions } from './core/recovery';

export type Lifecycle = 'idle' | 'loading' | 'ready' | 'error';
export type EngineName = 'native' | 'hls';
export type EngineMode = 'auto' | EngineName;

export type ErrorCode = 'network' | 'media' | 'unsupported' | 'unknown';

export interface PlayerError {
  code: ErrorCode;
  /** User-facing text, from the labels table. */
  message: string;
  retryable: boolean;
  /** Technical detail for logs; not for display. */
  detail?: string;
}

export type RecoveringKind = 'network' | 'media' | 'offline';

export interface Quality {
  id: string;
  label: string;
  height: number;
  bitrate: number;
}

export interface TrackInfo {
  id: string;
  label: string;
  language: string;
}

export interface Capabilities {
  quality: boolean;
  audioTracks: boolean;
  captions: boolean;
  volume: boolean;
  fullscreen: boolean;
  pip: boolean;
}

export interface PlayerState {
  lifecycle: Lifecycle;
  engine: EngineName | null;
  started: boolean;
  paused: boolean;
  ended: boolean;
  seeking: boolean;
  buffering: boolean;
  currentTime: number;
  duration: number;
  buffered: Array<[number, number]>;
  seekable: [number, number] | null;
  live: boolean;
  atLiveEdge: boolean;
  volume: number;
  muted: boolean;
  playbackRate: number;
  qualities: Quality[];
  quality: 'auto' | string;
  activeQuality: string | null;
  audioTracks: TrackInfo[];
  audioTrack: string | null;
  textTracks: TrackInfo[];
  textTrack: string | null;
  fullscreen: boolean;
  pip: boolean;
  idle: boolean;
  /** Set while an automatic recovery is in progress. */
  recovering: RecoveringKind | null;
  error: PlayerError | null;
  can: Capabilities;
}

export interface PlayerConfig {
  labels?: Partial<Labels>;
  /** Passed to hls.js unchanged. */
  hls?: Partial<HlsConfig>;
  idleDelayMs?: number;
  recovery?: Partial<RecoveryOptions>;
}

export interface GlobalOptions {
  /** Loads the hls.js module. Default: dynamic import of 'hls.js'. */
  hlsLoader: () => Promise<unknown>;
  /** URL of hls.worker.js. Without it hls.js does its work on the main thread. */
  hlsWorkerPath: string | undefined;
}

export interface RecoveringDetail {
  kind: RecoveringKind;
  attempt: number;
  delayMs: number;
}

export interface QualityChangeDetail {
  selected: 'auto' | string;
  active: string | null;
}

export interface EngineEvents {
  ready: { engine: EngineName };
  qualities: { qualities: Quality[] };
  quality: QualityChangeDetail;
  audiotracks: { tracks: TrackInfo[]; selected: string | null };
  texttracks: { tracks: TrackInfo[]; selected: string | null };
  live: { live: boolean };
  recovering: RecoveringDetail;
  recovered: Record<string, never>;
  fatal: PlayerError;
}

export type EngineEmit = <K extends keyof EngineEvents>(type: K, detail: EngineEvents[K]) => void;

export interface Engine {
  readonly name: EngineName;
  load(url: string, options: { startTime?: number }): void;
  setQuality(id: 'auto' | string): void;
  setAudioTrack(id: string): void;
  setTextTrack(id: string | null): void;
  /** Seconds, or null when not live or unknown. */
  getLiveEdge(): number | null;
  destroy(): void;
}

export interface EngineContext {
  emit: EngineEmit;
  config: PlayerConfig;
}

export type EngineFactory = (video: HTMLVideoElement, context: EngineContext) => Engine;

export interface XSEventMap {
  'xs-statechange': CustomEvent<{ state: PlayerState; changed: Array<keyof PlayerState> }>;
  'xs-ready': CustomEvent<{ engine: EngineName }>;
  'xs-recovering': CustomEvent<RecoveringDetail>;
  'xs-error': CustomEvent<PlayerError>;
  'xs-autoplayblocked': CustomEvent<null>;
  'xs-qualitychange': CustomEvent<QualityChangeDetail>;
}
