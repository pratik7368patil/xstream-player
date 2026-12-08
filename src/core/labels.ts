export interface Labels {
  player: string;
  play: string;
  pause: string;
  replay: string;
  mute: string;
  unmute: string;
  volume: string;
  seek: string;
  currentTime: string;
  duration: string;
  remaining: string;
  live: string;
  goLive: string;
  /** "{time} behind live" */
  behindLive: string;
  captions: string;
  captionsOff: string;
  settings: string;
  quality: string;
  auto: string;
  speed: string;
  normalSpeed: string;
  audio: string;
  pip: string;
  exitPip: string;
  fullscreen: string;
  exitFullscreen: string;
  loading: string;
  retry: string;
  errorNetwork: string;
  errorMedia: string;
  errorUnsupported: string;
  errorUnknown: string;
  recovering: string;
  offline: string;
  /** "{time} of {duration}" */
  timeOf: string;
  hours: string;
  hour: string;
  minutes: string;
  minute: string;
  seconds: string;
  second: string;
}

export const defaultLabels: Labels = {
  player: 'Video player',
  play: 'Play',
  pause: 'Pause',
  replay: 'Replay',
  mute: 'Mute',
  unmute: 'Unmute',
  volume: 'Volume',
  seek: 'Seek',
  currentTime: 'Current time',
  duration: 'Duration',
  remaining: 'Remaining time',
  live: 'Live',
  goLive: 'Go to live',
  behindLive: '{time} behind live',
  captions: 'Captions',
  captionsOff: 'Off',
  settings: 'Settings',
  quality: 'Quality',
  auto: 'Auto',
  speed: 'Speed',
  normalSpeed: 'Normal',
  audio: 'Audio',
  pip: 'Picture in picture',
  exitPip: 'Exit picture in picture',
  fullscreen: 'Fullscreen',
  exitFullscreen: 'Exit fullscreen',
  loading: 'Loading',
  retry: 'Retry',
  errorNetwork: 'The video could not be loaded. Check your connection and try again.',
  errorMedia: 'The video could not be played.',
  errorUnsupported: 'The video could not be loaded, or its format is not supported by this browser.',
  errorUnknown: 'Something went wrong while playing the video.',
  recovering: 'Reconnecting…',
  offline: 'You are offline. Playback resumes when the connection returns.',
  timeOf: '{time} of {duration}',
  hours: 'hours',
  hour: 'hour',
  minutes: 'minutes',
  minute: 'minute',
  seconds: 'seconds',
  second: 'second',
};

export function errorMessage(code: string, labels: Labels): string {
  switch (code) {
    case 'network': return labels.errorNetwork;
    case 'media': return labels.errorMedia;
    case 'unsupported': return labels.errorUnsupported;
    default: return labels.errorUnknown;
  }
}
