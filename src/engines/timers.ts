/** setTimeout that is cancelled when `signal` aborts. */
export function delay(ms: number, signal: AbortSignal, fn: () => void): void {
  if (signal.aborted) return;
  const id = setTimeout(() => {
    signal.removeEventListener('abort', cancel);
    if (!signal.aborted) fn();
  }, ms);
  const cancel = () => clearTimeout(id);
  signal.addEventListener('abort', cancel, { once: true });
}

/** Runs `fn` once the browser is back online, unless `signal` aborts first. */
export function whenOnline(signal: AbortSignal, fn: () => void): void {
  if (typeof window === 'undefined') return;
  window.addEventListener('online', () => { if (!signal.aborted) fn(); }, { once: true, signal });
}

export function isOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}
