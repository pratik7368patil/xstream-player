// Maps <video> events to player state. This is the only place playback state is written,
// so the UI always shows what the media element is actually doing.
import type { PlayerState } from '../types';
import type { Store } from './store';

const HAVE_FUTURE_DATA = 3;

export const forwardedMediaEvents = [
  'loadstart', 'loadedmetadata', 'loadeddata', 'canplay', 'canplaythrough',
  'play', 'playing', 'pause', 'waiting', 'seeking', 'seeked', 'ended',
  'timeupdate', 'durationchange', 'progress', 'volumechange', 'ratechange', 'emptied',
] as const;

export function readBuffered(video: HTMLVideoElement): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  for (let i = 0; i < video.buffered.length; i++) {
    ranges.push([round(video.buffered.start(i)), round(video.buffered.end(i))]);
  }
  return ranges;
}

export function readSeekable(video: HTMLVideoElement): [number, number] | null {
  const n = video.seekable.length;
  if (n === 0) return null;
  return [round(video.seekable.start(0)), round(video.seekable.end(n - 1))];
}

function round(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function isBuffered(video: HTMLVideoElement, time: number): boolean {
  for (let i = 0; i < video.buffered.length; i++) {
    if (time >= video.buffered.start(i) && time < video.buffered.end(i) - 0.1) return true;
  }
  return false;
}

export function mediaSnapshot(video: HTMLVideoElement): Partial<PlayerState> {
  return {
    paused: video.paused,
    ended: video.ended,
    currentTime: video.currentTime,
    duration: Number.isNaN(video.duration) ? 0 : video.duration,
    buffered: readBuffered(video),
    seekable: readSeekable(video),
    volume: video.volume,
    muted: video.muted,
    playbackRate: video.playbackRate,
  };
}

export function bindMediaEvents(
  video: HTMLVideoElement,
  store: Store<PlayerState>,
  signal: AbortSignal,
  onEvent?: (event: Event) => void,
): void {
  const set = (patch: Partial<PlayerState>) => store.set(patch);
  const time = () => set({
    currentTime: video.currentTime,
    buffered: readBuffered(video),
    seekable: readSeekable(video),
  });

  const handlers: Record<(typeof forwardedMediaEvents)[number], () => void> = {
    loadstart: () => undefined,
    loadedmetadata: () => set(mediaSnapshot(video)),
    loadeddata: () => time(),
    canplay: () => set({ buffering: false }),
    canplaythrough: () => set({ buffering: false }),
    play: () => set({ paused: false, ended: false }),
    playing: () => set({ paused: false, ended: false, started: true, buffering: false }),
    pause: () => set({ paused: true }),
    waiting: () => set({ buffering: true }),
    seeking: () => set({
      seeking: true,
      currentTime: video.currentTime,
      ended: false,
      buffering: store.state.buffering || !isBuffered(video, video.currentTime),
    }),
    seeked: () => set({
      seeking: false,
      currentTime: video.currentTime,
      buffering: video.readyState < HAVE_FUTURE_DATA,
    }),
    ended: () => set({ ended: true, paused: true, buffering: false }),
    timeupdate: () => time(),
    durationchange: () => set({ duration: Number.isNaN(video.duration) ? 0 : video.duration }),
    progress: () => set({ buffered: readBuffered(video), seekable: readSeekable(video) }),
    volumechange: () => set({ volume: video.volume, muted: video.muted }),
    ratechange: () => set({ playbackRate: video.playbackRate }),
    emptied: () => set({
      currentTime: 0, duration: 0, buffered: [], seekable: null, ended: false, seeking: false, buffering: false,
    }),
  };

  for (const type of forwardedMediaEvents) {
    video.addEventListener(type, (event) => {
      handlers[type]();
      onEvent?.(event);
    }, { signal });
  }
}
