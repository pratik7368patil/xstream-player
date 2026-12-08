// Pure recovery policy: how often, and how soon, to retry after a fatal error.
// Engines own the timers; this module only decides. Testable with a fake clock.

export interface RecoveryOptions {
  /** Delay before each network attempt. Its length is the attempt limit. */
  networkDelaysMs: number[];
  /** Media error attempts before giving up. */
  maxMediaAttempts: number;
  /** Minimum time between media error attempts. */
  mediaIntervalMs: number;
  /** Continuous playback that resets the counters. */
  stableMs: number;
  /**
   * How long one attempt may take to recover before it counts as failed. hls.js can keep
   * retrying quietly after a restart; this keeps recovery bounded.
   */
  attemptTimeoutMs: number;
}

export const defaultRecoveryOptions: RecoveryOptions = {
  networkDelaysMs: [2000, 5000, 10000],
  maxMediaAttempts: 3,
  mediaIntervalMs: 5000,
  stableMs: 10000,
  attemptTimeoutMs: 20000,
};

export interface Attempt {
  attempt: number;
  delayMs: number;
}

export class RecoveryPolicy {
  readonly options: RecoveryOptions;
  private network = 0;
  private media = 0;
  private lastMediaAt: number | null = null;
  private playingSince: number | null = null;

  constructor(options: Partial<RecoveryOptions> = {}, private readonly now: () => number = Date.now) {
    this.options = { ...defaultRecoveryOptions, ...options };
  }

  /** Next network attempt, or null when attempts are used up. */
  nextNetwork(): Attempt | null {
    const delayMs = this.options.networkDelaysMs[this.network];
    if (delayMs === undefined) return null;
    this.network += 1;
    this.playingSince = null;
    return { attempt: this.network, delayMs };
  }

  /** Next media attempt, or null when attempts are used up. */
  nextMedia(): Attempt | null {
    if (this.media >= this.options.maxMediaAttempts) return null;
    const now = this.now();
    const since = this.lastMediaAt === null ? Infinity : now - this.lastMediaAt;
    const delayMs = Math.max(0, this.options.mediaIntervalMs - since);
    this.media += 1;
    this.lastMediaAt = now + delayMs;
    this.playingSince = null;
    return { attempt: this.media, delayMs };
  }

  /** Call when playback is running (`playing`, `timeupdate` while not paused). */
  notePlaying(): void {
    const now = this.now();
    if (this.playingSince === null) {
      this.playingSince = now;
      return;
    }
    if (now - this.playingSince >= this.options.stableMs) this.reset();
  }

  /** Call when playback stops for any reason (pause, waiting, error). */
  noteInterrupted(): void {
    this.playingSince = null;
  }

  reset(): void {
    this.network = 0;
    this.media = 0;
    this.lastMediaAt = null;
    this.playingSince = null;
  }

  get attempts(): { network: number; media: number } {
    return { network: this.network, media: this.media };
  }
}
