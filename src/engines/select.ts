import type { EngineFactory, EngineMode, EngineName } from '../types';

const HLS_MIME = /^(application\/(vnd\.apple\.mpegurl|x-mpegurl)|audio\/(x-)?mpegurl)$/i;

export function isHlsSource(src: string, type?: string | null): boolean {
  if (type) return HLS_MIME.test(type.trim());
  let path = src;
  try {
    path = new URL(src, 'http://x/').pathname;
  } catch {
    // keep the raw string
  }
  return /\.m3u8$/i.test(path);
}

export interface SelectDeps {
  /** Resolves to an hls engine factory, or null when hls.js cannot run here. */
  loadHls: () => Promise<EngineFactory | null>;
  nativeFactory: EngineFactory;
  canPlayNativeHls: () => boolean;
  isOffline: () => boolean;
}

export type Selection =
  | { ok: true; name: EngineName; factory: EngineFactory }
  | { ok: false; reason: 'unsupported' | 'offline' };

/** SPEC §4.2. hls.js first for HLS, native otherwise or as fallback. */
export async function selectEngine(
  src: string,
  type: string | null,
  mode: EngineMode,
  deps: SelectDeps,
): Promise<Selection> {
  const native: Selection = { ok: true, name: 'native', factory: deps.nativeFactory };
  if (mode === 'native') return native;
  if (mode === 'auto' && !isHlsSource(src, type)) return native;

  let hls: EngineFactory | null = null;
  try {
    hls = await deps.loadHls();
  } catch {
    // Offline: hls.js could not be downloaded. Falling back to native would fail too, with a
    // misleading "unsupported" error; the caller waits for the connection instead.
    if (deps.isOffline()) return { ok: false, reason: 'offline' };
    hls = null;
  }
  if (hls) return { ok: true, name: 'hls', factory: hls };
  if (mode === 'auto' && deps.canPlayNativeHls()) return native;
  return { ok: false, reason: 'unsupported' };
}
