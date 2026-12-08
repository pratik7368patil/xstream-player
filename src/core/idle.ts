// Auto-hide (SPEC §6.1): controls hide after a quiet period while playing, unless something
// holds them (an open menu, the pointer over controls, keyboard focus inside them).

export class IdleTimer {
  #timer: ReturnType<typeof setTimeout> | null = null;
  #holds = 0;
  #idle = false;

  constructor(
    private readonly delayMs: () => number,
    private readonly canHide: () => boolean,
    private readonly onChange: (idle: boolean) => void,
  ) {}

  get idle(): boolean { return this.#idle; }

  /** Any input: show controls and restart the countdown. */
  wake(): void {
    this.#set(false);
    this.#arm();
  }

  /** Hide now if allowed (pointer left the player, or a tap on visible controls). */
  sleep(): void {
    this.#clear();
    if (this.#holds === 0 && this.canHide()) this.#set(true);
  }

  hold(on: boolean): void {
    this.#holds = Math.max(0, this.#holds + (on ? 1 : -1));
    if (on) {
      this.#clear();
      this.#set(false);
    } else {
      this.#arm();
    }
  }

  /** Playback state changed: re-evaluate. */
  refresh(): void {
    if (!this.canHide()) {
      this.#clear();
      this.#set(false);
    } else if (!this.#idle) {
      this.#arm();
    }
  }

  dispose(): void {
    this.#clear();
  }

  #arm(): void {
    this.#clear();
    if (this.#holds > 0 || !this.canHide()) return;
    this.#timer = setTimeout(() => {
      this.#timer = null;
      if (this.#holds === 0 && this.canHide()) this.#set(true);
    }, this.delayMs());
  }

  #clear(): void {
    if (this.#timer !== null) clearTimeout(this.#timer);
    this.#timer = null;
  }

  #set(idle: boolean): void {
    if (idle === this.#idle) return;
    this.#idle = idle;
    this.onChange(idle);
  }
}
