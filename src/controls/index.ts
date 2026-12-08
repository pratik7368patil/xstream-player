import { defineControl } from './base';
import { XSCaptions, XSFullscreen, XSLive, XSMute, XSPip } from './buttons';
import { XSBigPlay, XSPlay } from './play';
import { XSSettings } from './settings';
import { XSTime, XSTimeline, XSVolume } from './sliders';
import { XSError, XSSpacer, XSSpinner } from './status';

export { XSCaptions, XSFullscreen, XSLive, XSMute, XSPip } from './buttons';
export { XSBigPlay, XSPlay } from './play';
export { XSSettings } from './settings';
export { XSTime, XSTimeline, XSVolume } from './sliders';
export { XSError, XSSpacer, XSSpinner } from './status';

export function defineBuiltInControls(): void {
  defineControl('xs-play', XSPlay);
  defineControl('xs-big-play', XSBigPlay);
  defineControl('xs-mute', XSMute);
  defineControl('xs-volume', XSVolume);
  defineControl('xs-timeline', XSTimeline);
  defineControl('xs-time', XSTime);
  defineControl('xs-live', XSLive);
  defineControl('xs-captions', XSCaptions);
  defineControl('xs-settings', XSSettings);
  defineControl('xs-pip', XSPip);
  defineControl('xs-fullscreen', XSFullscreen);
  defineControl('xs-spinner', XSSpinner);
  defineControl('xs-error', XSError);
  defineControl('xs-spacer', XSSpacer);
}
