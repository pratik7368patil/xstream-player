import './default';
import { defineSkin } from './registry';

// Floating control panel; milestone 2 fills it out.
defineSkin('theater', {
  extends: 'default',
  styles: /* css */ `
[part="bar"] {
  left: 50%; right: auto; bottom: 16px; transform: translateX(-50%);
  border-radius: 999px; padding: 6px 16px;
  background: var(--xs-controls-bg, rgb(20 20 20 / 0.85));
}
xs-spacer { display: none; }
`,
});
