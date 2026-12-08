// hls.js engine. The only module that knows hls.js exists (SPEC §2 rule 3).
// hls.js retries requests itself through its load policies; this layer only acts on fatal errors.
import type HlsType from 'hls.js';
import type { ErrorData, HlsConfig } from 'hls.js';
import { RecoveryPolicy } from '../core/recovery';
import type { Engine, EngineFactory, Quality } from '../types';
import { delay, isOffline, whenOnline } from './timers';

type HlsClass = typeof HlsType;

export function qualitiesFromLevels(levels: ReadonlyArray<{ height: number; bitrate: number }>): Quality[] {
  const heights = new Map<number, number>();
  for (const level of levels) heights.set(level.height, (heights.get(level.height) ?? 0) + 1);
  return levels.map((level, index) => {
    const mbps = (level.bitrate / 1_000_000).toFixed(1);
    const kbps = Math.round(level.bitrate / 1000);
    let label: string;
    if (level.height > 0) {
      label = `${level.height}p`;
      if ((heights.get(level.height) ?? 0) > 1) label += ` (${mbps} Mbps)`;
    } else {
      label = kbps >= 1000 ? `${mbps} Mbps` : `${kbps} kbps`;
    }
    return { id: String(index), label, height: level.height || 0, bitrate: level.bitrate };
  });
}

export function createHlsEngineFactory(Hls: HlsClass, workerPath?: string): EngineFactory {
  return (video, { emit, config }) => {
    const ac = new AbortController();
    const { signal } = ac;
    const policy = new RecoveryPolicy(config.recovery);
    let hls: HlsType | null = null;
    let url = '';
    let startTime: number | undefined;
    let manifestParsed = false;
    let ready = false;
    let recovering = false;
    let live = false;

    const on = (type: string, fn: () => void) => video.addEventListener(type, fn, { signal });
    on('loadedmetadata', () => {
      if (!ready) {
        ready = true;
        emit('ready', { engine: 'hls' });
      }
    });
    on('playing', () => {
      policy.notePlaying();
      if (recovering) {
        recovering = false;
        emit('recovered', {});
      }
    });
    on('timeupdate', () => { if (!video.paused) policy.notePlaying(); });
    on('pause', () => policy.noteInterrupted());
    on('waiting', () => policy.noteInterrupted());

    function build(start?: number) {
      const options: Partial<HlsConfig> = {
        ...(workerPath ? { workerPath } : {}),
        ...(start !== undefined && start > 0 ? { startPosition: start } : {}),
        ...config.hls,
      };
      const instance = new Hls(options);
      hls = instance;
      manifestParsed = false;
      const E = Hls.Events;
      instance.on(E.MANIFEST_PARSED, () => {
        manifestParsed = true;
        emit('qualities', { qualities: qualitiesFromLevels(instance.levels) });
        emitQuality();
      });
      instance.on(E.LEVEL_SWITCHED, () => emitQuality());
      instance.on(E.LEVEL_LOADED, (_event, data) => {
        if (data.details.live !== live) {
          live = data.details.live;
          emit('live', { live });
        }
      });
      instance.on(E.FRAG_BUFFERED, () => {
        if (recovering && !video.paused) return; // 'playing' reports it
        if (recovering) {
          recovering = false;
          emit('recovered', {});
        }
      });
      instance.on(E.ERROR, (_event, data) => onError(data));
      instance.attachMedia(video);
      instance.loadSource(url);
    }

    function teardownHls() {
      hls?.destroy();
      hls = null;
    }

    function emitQuality() {
      if (!hls) return;
      emit('quality', {
        selected: hls.autoLevelEnabled ? 'auto' : String(hls.manualLevel),
        active: hls.currentLevel >= 0 ? String(hls.currentLevel) : null,
      });
    }

    function onError(data: ErrorData) {
      if (!data.fatal || signal.aborted) return;
      policy.noteInterrupted();
      const detail = `${data.type}: ${data.details}${data.error?.message ? ` (${data.error.message})` : ''}`;
      if (data.type === Hls.ErrorTypes.NETWORK_ERROR) recoverNetwork(detail);
      else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) recoverMedia(detail);
      else fail('unknown', detail);
    }

    function recoverNetwork(detail: string) {
      recovering = true;
      if (isOffline()) {
        emit('recovering', { kind: 'offline', attempt: 0, delayMs: 0 });
        whenOnline(signal, restartLoading);
        return;
      }
      const attempt = policy.nextNetwork();
      if (!attempt) return fail('network', detail);
      emit('recovering', { kind: 'network', ...attempt });
      delay(attempt.delayMs, signal, restartLoading);
    }

    function restartLoading() {
      if (!hls || !manifestParsed) {
        // The manifest never loaded: start over with a fresh instance.
        teardownHls();
        build(startTime);
        return;
      }
      hls.startLoad(video.currentTime > 0 ? video.currentTime : -1);
    }

    function recoverMedia(detail: string) {
      const attempt = policy.nextMedia();
      if (!attempt) return fail('media', detail);
      recovering = true;
      emit('recovering', { kind: 'media', ...attempt });
      delay(attempt.delayMs, signal, () => hls?.recoverMediaError());
    }

    function fail(code: 'network' | 'media' | 'unknown', detail: string) {
      recovering = false;
      teardownHls();
      emit('fatal', { code, message: detail, retryable: true });
    }

    const engine: Engine = {
      name: 'hls',
      load(src, options) {
        url = src;
        startTime = options.startTime;
        build(startTime);
      },
      setQuality(id) {
        if (!hls) return;
        hls.nextLevel = id === 'auto' ? -1 : Number(id);
        emitQuality();
      },
      setAudioTrack(id) {
        if (hls) hls.audioTrack = Number(id);
      },
      setTextTrack(id) {
        if (hls) hls.subtitleTrack = id === null ? -1 : Number(id);
      },
      getLiveEdge() {
        if (!live) return null;
        return hls?.liveSyncPosition ?? null;
      },
      destroy() {
        if (signal.aborted) return;
        ac.abort();
        teardownHls();
      },
    };
    return engine;
  };
}
