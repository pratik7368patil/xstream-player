import './default';
import { defineSkin } from './registry';

// A center play button and a thin always-visible progress line. Everything else is removed,
// which shows that controls are optional.
defineSkin('minimal', {
  extends: 'default',
  layout: /* html */ `
<xs-spinner></xs-spinner>
<xs-big-play></xs-big-play>
<div part="controls">
  <xs-timeline></xs-timeline>
</div>
<xs-error></xs-error>
`,
  styles: /* css */ `
[part="controls"] { padding: 0; background: none; }
:host([data-idle]) [part="controls"] { opacity: 1; visibility: visible; }
xs-timeline .xs-range { height: 12px; --xs-track-height: 3px; }
[part="captions"] { --xs-captions-lift: var(--xs-captions-bottom, 4%); }
xs-timeline:hover .xs-range { --xs-track-height: 6px; }
/* With no control bar, the big button is the only play/pause: shown whenever paused, and on hover while playing. */
:host([data-started][data-paused]:not([data-wants-play]):not([data-buffering]):not([data-lifecycle="error"])) xs-big-play { display: block; }
:host([data-started]:not([data-paused]):not([data-idle]):hover) xs-big-play { display: block; opacity: 0.85; }
`,
});
