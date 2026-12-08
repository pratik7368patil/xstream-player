// Native playback: MP4/WebM files, and HLS where the browser plays it itself (Safari, iPhone).
import { RecoveryPolicy } from '../core/recovery';
import type { Engine, EngineFactory } from '../types';
import { delay, isOffline, whenOnline } from './timers';

const MEDIA_ERR_NETWORK = 2;
const MEDIA_ERR_DECODE = 3;
const MEDIA_ERR_SRC_NOT_SUPPORTED = 4;

export const createNativeEngine: EngineFactory = (video, { emit, config }) => {
  const ac = new AbortController();
  const { signal } = ac;
  const policy = new RecoveryPolicy(config.recovery);
  let url = '';
  let ready = false;
  let recovering = false;
  let resumeAt: number | undefined;
  let resumePlaying = false;
  let failed = false;

  const on = (type: string, fn: () => void) => video.addEventListener(type, fn, { signal });

  on('loadedmetadata', () => {
    if (resumeAt !== undefined && resumeAt > 0 && Number.isFinite(video.duration)) {
      video.currentTime = Math.min(resumeAt, video.duration);
    }
    resumeAt = undefined;
    emit('live', { live: video.duration === Infinity });
    if (!ready) {
      ready = true;
      emit('ready', { engine: 'native' });
    } else if (recovering) {
      recovering = false;
      emit('recovered', {});
      if (resumePlaying) video.play().catch(() => undefined);
    }
  });
  on('playing', () => policy.notePlaying());
  on('timeupdate', () => { if (!video.paused) policy.notePlaying(); });
  on('pause', () => policy.noteInterrupted());
  on('waiting', () => policy.noteInterrupted());
  on('error', () => {
    const error = video.error;
    if (!error || failed) return;
    policy.noteInterrupted();
    const detail = `MediaError ${error.code}${error.message ? `: ${error.message}` : ''}`;
    if (error.code === MEDIA_ERR_NETWORK) recoverNetwork(detail);
    else if (error.code === MEDIA_ERR_DECODE) fail('media', detail);
    else if (error.code === MEDIA_ERR_SRC_NOT_SUPPORTED) fail('unsupported', detail);
  });

  function fail(code: 'network' | 'media' | 'unsupported', detail: string) {
    failed = true;
    emit('fatal', { code, message: detail, retryable: true });
  }

  function recoverNetwork(detail: string) {
    resumeAt = video.currentTime;
    resumePlaying = !video.paused;
    recovering = true;
    if (isOffline()) {
      emit('recovering', { kind: 'offline', attempt: 0, delayMs: 0 });
      whenOnline(signal, reload);
      return;
    }
    const attempt = policy.nextNetwork();
    if (!attempt) return fail('network', detail);
    emit('recovering', { kind: 'network', ...attempt });
    delay(attempt.delayMs, signal, reload);
  }

  function reload() {
    video.src = url;
    video.load();
  }

  const engine: Engine = {
    name: 'native',
    load(src, { startTime }) {
      url = src;
      resumeAt = startTime;
      video.src = src;
    },
    setQuality() {},
    setAudioTrack() {},
    setTextTrack() {},
    getLiveEdge() {
      if (video.duration !== Infinity || video.seekable.length === 0) return null;
      return video.seekable.end(video.seekable.length - 1);
    },
    destroy() {
      if (signal.aborted) return;
      ac.abort();
      video.removeAttribute('src');
      video.load();
    },
  };
  return engine;
};
