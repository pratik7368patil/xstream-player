import './default';
import { defineSkin } from './registry';

// A floating rounded panel with large controls in a different order: proves layouts can be
// rearranged, not just restyled.
defineSkin('theater', {
  extends: 'default',
  layout: /* html */ `
<xs-spinner></xs-spinner>
<xs-big-play></xs-big-play>
<div part="controls">
  <div part="bar">
    <xs-play></xs-play>
    <xs-time type="current"></xs-time>
    <xs-timeline></xs-timeline>
    <xs-time type="remaining"></xs-time>
    <xs-live></xs-live>
    <xs-mute></xs-mute>
    <xs-captions></xs-captions>
    <xs-settings></xs-settings>
    <xs-fullscreen></xs-fullscreen>
  </div>
</div>
<xs-error></xs-error>
`,
  styles: /* css */ `
[part="controls"] {
  left: 50%; right: auto; bottom: 20px; transform: translateX(-50%);
  width: min(92%, 760px); padding: 6px 14px;
  border-radius: 999px;
  background: var(--xs-controls-bg, rgb(18 18 22 / 0.82));
  backdrop-filter: blur(12px);
  box-shadow: 0 8px 32px rgb(0 0 0 / 0.45);
}
[part="bar"] { gap: 10px; --xs-button-size: 48px; --xs-icon-size: 28px; }
[part="bar"] .xs-button { border-radius: 50%; }
xs-play .xs-button { background: var(--xs-accent, #ff3d57); }
xs-timeline { flex: 1; min-width: 80px; }
xs-time { font-variant-numeric: tabular-nums; font-size: 13px; min-width: 3.5em; text-align: center; }
[part="menu"] { bottom: calc(100% + 18px); }
[part="captions"] { --xs-captions-lift: 96px; }
@container (max-width: 480px) {
  [part="controls"] { bottom: 8px; width: calc(100% - 16px); padding: 2px 8px; }
  [part="bar"] { gap: 4px; --xs-button-size: 40px; --xs-icon-size: 24px; }
  xs-time[type="current"] { display: none; }
}
@container (max-width: 400px) {
  [part="bar"] { gap: 2px; --xs-button-size: 36px; --xs-icon-size: 22px; }
  xs-time[type="remaining"] { display: none; }
}
`,
});
