// A minimal state container: one immutable snapshot, shallow diffs, synchronous listeners.

export type Listener<T> = (state: Readonly<T>, changed: Array<keyof T>) => void;

function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  // Arrays and small records (buffered ranges, quality lists, capabilities) compare by value.
  return JSON.stringify(a) === JSON.stringify(b);
}

export class Store<T extends object> {
  private current: Readonly<T>;
  private readonly listeners = new Set<Listener<T>>();

  constructor(initial: T) {
    this.current = Object.freeze({ ...initial });
  }

  get state(): Readonly<T> {
    return this.current;
  }

  set(patch: Partial<T>): void {
    const changed: Array<keyof T> = [];
    for (const key of Object.keys(patch) as Array<keyof T>) {
      if (!same(this.current[key], patch[key])) changed.push(key);
    }
    if (changed.length === 0) return;
    const next = { ...this.current } as T;
    for (const key of changed) next[key] = patch[key] as T[keyof T];
    this.current = Object.freeze(next);
    for (const listener of [...this.listeners]) listener(this.current, changed);
  }

  subscribe(listener: Listener<T>, signal?: AbortSignal): () => void {
    if (signal?.aborted) return () => {};
    this.listeners.add(listener);
    const off = () => this.listeners.delete(listener);
    signal?.addEventListener('abort', off, { once: true });
    return off;
  }
}
