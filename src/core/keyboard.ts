// Keyboard shortcuts (SPEC §6.1). Active only while focus is inside the player.

export interface KeyboardTarget {
  togglePlay(): void;
  seekBy(seconds: number): void;
  seekToFraction(fraction: number): void;
  changeVolume(delta: number): void;
  toggleMute(): void;
  toggleFullscreen(): void;
  toggleCaptions(): void;
  wake(): void;
}

const NATIVE_BUTTON_KEYS = new Set([' ', 'Enter']);
const NATIVE_SLIDER_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown']);

/** Whether the focused element should handle `key` itself. */
function ownsKey(origin: Element | null, key: string): boolean {
  if (!origin) return false;
  if (origin.closest('[role="menu"]')) return true;
  if (origin instanceof HTMLInputElement) {
    return origin.type === 'range' ? NATIVE_SLIDER_KEYS.has(key) : true;
  }
  if (origin instanceof HTMLTextAreaElement || (origin as HTMLElement).isContentEditable) return true;
  if (origin instanceof HTMLButtonElement || origin.getAttribute('role') === 'button') return NATIVE_BUTTON_KEYS.has(key);
  return false;
}

/** Returns true if the event was handled. */
export function handleKey(event: KeyboardEvent, target: KeyboardTarget): boolean {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return false;
  const origin = (event.composedPath()[0] ?? null) as Element | null;
  if (ownsKey(origin instanceof Element ? origin : null, event.key)) return false;

  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  switch (key) {
    case ' ':
    case 'k': target.togglePlay(); break;
    case 'ArrowLeft': target.seekBy(-5); break;
    case 'ArrowRight': target.seekBy(5); break;
    case 'j': target.seekBy(-10); break;
    case 'l': target.seekBy(10); break;
    case 'ArrowUp': target.changeVolume(0.1); break;
    case 'ArrowDown': target.changeVolume(-0.1); break;
    case 'm': target.toggleMute(); break;
    case 'f': target.toggleFullscreen(); break;
    case 'c': target.toggleCaptions(); break;
    case 'Home': target.seekToFraction(0); break;
    case 'End': target.seekToFraction(1); break;
    default:
      if (/^[0-9]$/.test(key)) target.seekToFraction(Number(key) / 10);
      else return false;
  }
  target.wake();
  return true;
}
