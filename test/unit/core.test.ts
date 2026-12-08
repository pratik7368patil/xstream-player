import { describe, expect, it, vi } from 'vitest';
import { defaultLabels } from '../../src/core/labels';
import { Store } from '../../src/core/store';
import { formatTime, spokenProgress, spokenTime } from '../../src/core/time';
import { qualitiesFromLevels } from '../../src/engines/hls';
import { isHlsSource, selectEngine, type SelectDeps } from '../../src/engines/select';
import type { EngineFactory } from '../../src/types';

describe('formatTime', () => {
  it.each([
    [0, '0:00'], [5.9, '0:05'], [65, '1:05'], [3599, '59:59'], [3600, '1:00:00'], [3725, '1:02:05'],
  ])('%s -> %s', (seconds, text) => expect(formatTime(seconds)).toBe(text));

  it('shows hours when the reference duration is an hour or more', () => {
    expect(formatTime(65, 4000)).toBe('0:01:05');
  });

  it('never prints NaN or Infinity', () => {
    expect(formatTime(Number.NaN)).toBe('0:00');
    expect(formatTime(Number.POSITIVE_INFINITY)).toBe('0:00');
    expect(formatTime(-3)).toBe('0:00');
  });
});

describe('spoken time', () => {
  it('reads naturally', () => {
    expect(spokenTime(125, defaultLabels)).toBe('2 minutes 5 seconds');
    expect(spokenTime(3601, defaultLabels)).toBe('1 hour 1 second');
    expect(spokenTime(0, defaultLabels)).toBe('0 seconds');
    expect(spokenProgress(125, 600, defaultLabels)).toBe('2 minutes 5 seconds of 10 minutes');
    expect(spokenProgress(5, Number.POSITIVE_INFINITY, defaultLabels)).toBe('5 seconds');
  });
});

describe('Store', () => {
  it('notifies only changed keys and skips no-op updates', () => {
    const store = new Store({ a: 1, b: [1, 2] as number[] });
    const listener = vi.fn();
    store.subscribe(listener);
    store.set({ a: 1, b: [1, 2] });
    expect(listener).not.toHaveBeenCalled();
    store.set({ a: 2, b: [1, 2] });
    expect(listener).toHaveBeenCalledWith({ a: 2, b: [1, 2] }, ['a']);
  });

  it('unsubscribes when the signal aborts', () => {
    const store = new Store({ a: 1 });
    const listener = vi.fn();
    const ac = new AbortController();
    store.subscribe(listener, ac.signal);
    ac.abort();
    store.set({ a: 2 });
    expect(listener).not.toHaveBeenCalled();
  });

  it('keeps snapshots immutable', () => {
    const store = new Store({ a: 1 });
    const before = store.state;
    store.set({ a: 2 });
    expect(before.a).toBe(1);
    expect(Object.isFrozen(store.state)).toBe(true);
  });
});

describe('isHlsSource', () => {
  it.each([
    ['https://x/a.m3u8', null, true],
    ['https://x/a.m3u8?token=1', null, true],
    ['/a.M3U8', null, true],
    ['https://x/a.mp4', null, false],
    ['https://x/manifest', 'application/vnd.apple.mpegurl', true],
    ['https://x/manifest', 'application/x-mpegURL', true],
    ['https://x/a.m3u8', 'video/mp4', false],
  ])('%s (%s) -> %s', (src, type, expected) => expect(isHlsSource(src, type)).toBe(expected));
});

describe('selectEngine', () => {
  const nativeFactory = (() => ({})) as unknown as EngineFactory;
  const hlsFactory = (() => ({})) as unknown as EngineFactory;
  const deps = (over: Partial<SelectDeps> = {}): SelectDeps => ({
    loadHls: async () => hlsFactory,
    nativeFactory,
    canPlayNativeHls: () => false,
    isOffline: () => false,
    ...over,
  });

  it('uses native for MP4 without loading hls.js', async () => {
    const loadHls = vi.fn(async () => hlsFactory);
    const result = await selectEngine('/a.mp4', null, 'auto', deps({ loadHls }));
    expect(result).toMatchObject({ ok: true, name: 'native' });
    expect(loadHls).not.toHaveBeenCalled();
  });

  it('prefers hls.js for HLS even when native HLS is claimed', async () => {
    const result = await selectEngine('/a.m3u8', null, 'auto', deps({ canPlayNativeHls: () => true }));
    expect(result).toMatchObject({ ok: true, name: 'hls' });
  });

  it('falls back to native HLS when hls.js is unsupported or fails to load', async () => {
    const unsupported = await selectEngine('/a.m3u8', null, 'auto', deps({ loadHls: async () => null, canPlayNativeHls: () => true }));
    expect(unsupported).toMatchObject({ ok: true, name: 'native' });
    const broken = await selectEngine('/a.m3u8', null, 'auto', deps({
      loadHls: async () => { throw new Error('blocked'); }, canPlayNativeHls: () => true,
    }));
    expect(broken).toMatchObject({ ok: true, name: 'native' });
  });

  it('reports offline, rather than falling back, when hls.js cannot be downloaded offline', async () => {
    const result = await selectEngine('/a.m3u8', null, 'auto', deps({
      loadHls: async () => { throw new TypeError('Failed to fetch'); }, canPlayNativeHls: () => true, isOffline: () => true,
    }));
    expect(result).toEqual({ ok: false, reason: 'offline' });
  });

  it('reports unsupported when nothing can play HLS', async () => {
    const result = await selectEngine('/a.m3u8', null, 'auto', deps({ loadHls: async () => null }));
    expect(result).toEqual({ ok: false, reason: 'unsupported' });
  });

  it('honours engine="native" and engine="hls"', async () => {
    expect(await selectEngine('/a.m3u8', null, 'native', deps())).toMatchObject({ name: 'native' });
    expect(await selectEngine('/a.mp4', null, 'hls', deps())).toMatchObject({ name: 'hls' });
    expect(await selectEngine('/a.m3u8', null, 'hls', deps({ loadHls: async () => null, canPlayNativeHls: () => true })))
      .toEqual({ ok: false, reason: 'unsupported' });
  });
});

describe('qualitiesFromLevels', () => {
  it('labels by height, adding bitrate only to tell duplicates apart', () => {
    expect(qualitiesFromLevels([
      { height: 720, bitrate: 3_000_000 },
      { height: 720, bitrate: 1_500_000 },
      { height: 360, bitrate: 600_000 },
      { height: 0, bitrate: 128_000 },
    ]).map((q) => q.label)).toEqual(['720p (3.0 Mbps)', '720p (1.5 Mbps)', '360p', '128 kbps']);
  });
});
