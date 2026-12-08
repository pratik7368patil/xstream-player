import type { Labels } from './labels';

function finite(seconds: number): number {
  return Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
}

/** 0:05, 12:34, 1:02:03. Hours are shown when `seconds` or `reference` reaches an hour. */
export function formatTime(seconds: number, reference = seconds): string {
  const total = Math.floor(finite(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, '0');
  if (h > 0 || finite(reference) >= 3600) {
    return `${h}:${String(m).padStart(2, '0')}:${ss}`;
  }
  return `${m}:${ss}`;
}

/** "2 minutes 5 seconds", for screen readers. */
export function spokenTime(seconds: number, labels: Labels): string {
  const total = Math.floor(finite(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const parts: string[] = [];
  if (h) parts.push(`${h} ${h === 1 ? labels.hour : labels.hours}`);
  if (m) parts.push(`${m} ${m === 1 ? labels.minute : labels.minutes}`);
  if (s || parts.length === 0) parts.push(`${s} ${s === 1 ? labels.second : labels.seconds}`);
  return parts.join(' ');
}

/** "2 minutes 5 seconds of 10 minutes". Without a usable duration, just the time. */
export function spokenProgress(current: number, duration: number, labels: Labels): string {
  const time = spokenTime(current, labels);
  if (!Number.isFinite(duration) || duration <= 0) return time;
  return labels.timeOf.replace('{time}', time).replace('{duration}', spokenTime(duration, labels));
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
