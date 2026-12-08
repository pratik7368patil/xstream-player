import './default';
import { defineSkin } from './registry';

// Center play button and nothing else; milestone 2 adds the thin timeline.
defineSkin('minimal', {
  extends: 'default',
  layout: /* html */ `
<xs-spinner></xs-spinner>
<xs-big-play></xs-big-play>
<xs-error></xs-error>
`,
});
