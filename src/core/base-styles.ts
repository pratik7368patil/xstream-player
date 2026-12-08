// Structural styles every skin gets. Skins add looks; these keep the player working.
export const baseStyles = /* css */ `
:host {
  display: block;
  position: relative;
  aspect-ratio: var(--xs-aspect-ratio, 16 / 9);
  background: var(--xs-bg, #000);
  color: var(--xs-color, #fff);
  font-family: var(--xs-font, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif);
  font-size: 14px;
  line-height: 1.3;
  overflow: hidden;
  -webkit-tap-highlight-color: transparent;
  contain: content;
}
:host([hidden]) { display: none; }
:host(:fullscreen) { aspect-ratio: auto; width: 100%; height: 100%; }

.xs-container { position: absolute; inset: 0; container-type: inline-size; }
video {
  position: absolute; inset: 0; width: 100%; height: 100%;
  display: block; object-fit: contain; background: transparent;
}
.xs-overlay, .xs-ui { position: absolute; inset: 0; pointer-events: none; }
.xs-overlay > ::slotted(*) { pointer-events: auto; }
.xs-ui [part], .xs-ui button, .xs-ui input, .xs-ui [role="menu"] { pointer-events: auto; }
[hidden] { display: none !important; }

/* Captions are drawn here (not by the browser) so skins can lift them above the controls:
   a skin sets --xs-captions-lift on [part="captions"] for when its controls are showing. */
.xs-captions {
  position: absolute; left: 5%; right: 5%;
  bottom: var(--xs-captions-bottom, 4%);
  display: flex; flex-direction: column; align-items: center; gap: 0.15em;
  pointer-events: none; text-align: center;
  font-size: var(--xs-captions-size, clamp(14px, 3.4cqw, 40px));
  transition: bottom 0.2s ease;
}
:host([data-started]:not([data-idle])) .xs-captions,
:host([data-paused]) .xs-captions { bottom: var(--xs-captions-lift, var(--xs-captions-bottom, 4%)); }
.xs-cue {
  max-width: 100%; padding: 0.1em 0.45em; border-radius: 2px;
  background: var(--xs-captions-bg, rgb(0 0 0 / 0.78)); color: var(--xs-captions-color, #fff);
  line-height: 1.3; white-space: pre-line;
}

.xs-button {
  display: inline-flex; align-items: center; justify-content: center;
  min-width: 24px; min-height: 24px;
  margin: 0; padding: 0; border: 0; background: none; color: inherit;
  font: inherit; cursor: pointer;
}
.xs-button svg { width: var(--xs-icon-size, 24px); height: var(--xs-icon-size, 24px); }
.xs-button:focus-visible, input:focus-visible {
  outline: var(--xs-focus-ring, 2px solid #fff);
  outline-offset: 2px;
}

/* Spinner: visible only after 300 ms of buffering, so short stalls do not flash. */
xs-spinner {
  position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
  visibility: hidden; pointer-events: none !important;
}
xs-spinner [part="spinner"] { pointer-events: none; }
:host([data-buffering]) xs-spinner,
:host([data-lifecycle="loading"][data-wants-play]) xs-spinner {
  visibility: visible; transition: visibility 0s linear 300ms;
}
:host([data-lifecycle="error"]) xs-spinner { visibility: hidden; }
xs-spinner svg { width: 48px; height: 48px; animation: xs-spin 1s linear infinite; }
@keyframes xs-spin { to { transform: rotate(360deg); } }

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: 0s !important; transition-duration: 0s !important; }
  xs-spinner svg { animation: none; }
}
`;
