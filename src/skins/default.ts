import { defineSkin } from './registry';

// Milestone 1 layout: play, spinner and error panel. Milestone 2 adds the full control bar.
export const defaultLayout = /* html */ `
<xs-spinner></xs-spinner>
<xs-big-play></xs-big-play>
<div part="bar">
  <xs-play></xs-play>
  <xs-spacer></xs-spacer>
</div>
<xs-error></xs-error>
`;

export const defaultStyles = /* css */ `
[part="bar"] {
  position: absolute; left: 0; right: 0; bottom: 0;
  display: flex; align-items: center; gap: var(--xs-gap, 8px);
  padding: 8px 12px;
  background: var(--xs-controls-bg, linear-gradient(transparent, rgb(0 0 0 / 0.7)));
}
[part="bar"] .xs-button { width: var(--xs-button-size, 40px); height: var(--xs-button-size, 40px); }
xs-spacer { flex: 1; }

xs-big-play {
  position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%);
}
xs-big-play .xs-button {
  width: 72px; height: 72px; border-radius: 50%;
  background: var(--xs-accent, rgb(0 0 0 / 0.6));
}
xs-big-play .xs-button svg { width: 40px; height: 40px; }
:host(:not([data-paused])) xs-big-play,
:host([data-lifecycle="error"]) xs-big-play,
:host([data-buffering]) xs-big-play,
:host([data-wants-play]) xs-big-play { display: none; }

xs-error {
  position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
  padding: 24px; text-align: center;
}
xs-error[data-kind="error"] { background: rgb(0 0 0 / 0.8); }
xs-error[data-kind="recovering"] { inset: auto 0 64px 0; pointer-events: none !important; }
xs-error [part="error"] { max-width: 32em; display: grid; gap: 12px; justify-items: center; }
xs-error[data-kind="recovering"] [part="error"] {
  padding: 6px 12px; border-radius: var(--xs-radius, 4px); background: rgb(0 0 0 / 0.7);
}
xs-error .xs-error-message { margin: 0; }
xs-error [part="retry-button"] {
  padding: 8px 20px; border-radius: var(--xs-radius, 4px);
  background: var(--xs-accent, #fff); color: #000; font-weight: 600;
}
`;

defineSkin('default', { layout: defaultLayout, styles: defaultStyles });
