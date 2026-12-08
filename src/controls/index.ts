import { defineControl } from './base';
import { XSBigPlay, XSPlay } from './play';
import { XSError, XSSpacer, XSSpinner } from './status';

export { XSBigPlay, XSPlay } from './play';
export { XSError, XSSpacer, XSSpinner } from './status';

export function defineBuiltInControls(): void {
  defineControl('xs-play', XSPlay);
  defineControl('xs-big-play', XSBigPlay);
  defineControl('xs-spinner', XSSpinner);
  defineControl('xs-error', XSError);
  defineControl('xs-spacer', XSSpacer);
}
