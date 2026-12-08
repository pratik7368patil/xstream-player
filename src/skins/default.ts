import { defineSkin } from './registry';

export const defaultLayout = /* html */ `
<xs-spinner></xs-spinner>
<xs-big-play></xs-big-play>
<div part="controls">
  <xs-timeline></xs-timeline>
  <div part="bar">
    <xs-play></xs-play>
    <div class="xs-volume-group">
      <xs-mute></xs-mute>
      <xs-volume></xs-volume>
    </div>
    <div class="xs-time-group">
      <xs-time type="current"></xs-time><span class="xs-time-sep" aria-hidden="true">/</span><xs-time type="duration"></xs-time>
    </div>
    <xs-live></xs-live>
    <xs-spacer></xs-spacer>
    <xs-captions></xs-captions>
    <xs-settings></xs-settings>
    <xs-pip></xs-pip>
    <xs-fullscreen></xs-fullscreen>
  </div>
</div>
<xs-error></xs-error>
`;

/*
 * Shared control styles: every built-in skin extends this one. Public tokens are read with
 * fallbacks and never declared on :host, so a value set on any ancestor takes effect.
 */
export const defaultStyles = /* css */ `
.xs-container { container-type: inline-size; }
:host([data-idle]) { cursor: none; }

/* ---- control bar ---- */
[part="controls"] {
  position: absolute; left: 0; right: 0; bottom: 0;
  display: flex; flex-direction: column; gap: 2px;
  padding: 24px 12px 6px;
  background: var(--xs-controls-bg, linear-gradient(transparent, rgb(0 0 0 / 0.75)));
  /* Showing is instant for visibility (so a quick Tab can reach the controls); hiding fades first. */
  transition: opacity 0.25s ease, visibility 0s;
}
:host([data-idle]) [part="controls"],
:host([data-lifecycle="error"]) [part="controls"],
:host(:not([data-started])[data-paused]:not([data-lifecycle="ready"])) [part="controls"] {
  opacity: 0; visibility: hidden;
  transition: opacity 0.25s ease, visibility 0s linear 0.25s;
}
[part="bar"] {
  display: flex; align-items: center; gap: var(--xs-gap, 4px);
  min-height: var(--xs-button-size, 40px);
}
[part="bar"] .xs-button,
[part="controls"] .xs-button {
  width: var(--xs-button-size, 40px); height: var(--xs-button-size, 40px);
  border-radius: var(--xs-radius, 4px); opacity: 0.9;
}
[part="bar"] .xs-button:hover { opacity: 1; background: rgb(255 255 255 / 0.12); }

/* ---- live badge ---- */
[part="bar"] .xs-live {
  width: auto; gap: 6px; padding: 0 10px;
  font-size: 12px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase;
}
.xs-live-dot { width: 8px; height: 8px; border-radius: 50%; background: currentColor; opacity: 0.6; }
.xs-live[data-edge] .xs-live-dot { background: var(--xs-accent, #ff3d57); opacity: 1; }

/* ---- captions: lifted above the bar while it shows ---- */
[part="captions"] { --xs-captions-lift: 80px; }
xs-spacer { flex: 1; }
.xs-volume-group, .xs-time-group { display: flex; align-items: center; }
.xs-time-group { gap: 4px; padding: 0 8px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.xs-time-sep { opacity: 0.7; }
:host([data-live]) .xs-time-sep { display: none; }

/* Volume slider opens on hover or focus where there is room. */
xs-volume { display: flex; width: 0; overflow: hidden; transition: width 0.2s ease; }
.xs-volume-group:hover xs-volume, .xs-volume-group:focus-within xs-volume { width: 72px; overflow: visible; }

/* ---- sliders ---- */
.xs-range {
  -webkit-appearance: none; appearance: none;
  width: 100%; height: 20px; margin: 0; padding: 0;
  background: transparent; cursor: pointer; touch-action: none;
  --xs-track: linear-gradient(to right,
    var(--xs-accent, #ff3d57) 0 var(--xs-fill, 0%),
    rgb(255 255 255 / 0.45) var(--xs-fill, 0%) var(--xs-buffered, var(--xs-fill, 0%)),
    rgb(255 255 255 / 0.2) var(--xs-buffered, var(--xs-fill, 0%)) 100%);
}
.xs-range:disabled { cursor: default; }
.xs-range::-webkit-slider-runnable-track {
  height: var(--xs-track-height, 4px); border-radius: 999px; background: var(--xs-track);
}
.xs-range::-moz-range-track {
  height: var(--xs-track-height, 4px); border-radius: 999px; background: var(--xs-track);
}
.xs-range::-webkit-slider-thumb {
  -webkit-appearance: none; appearance: none;
  width: 14px; height: 14px; margin-top: calc((var(--xs-track-height, 4px) - 14px) / 2);
  border: 0; border-radius: 50%; background: var(--xs-accent, #ff3d57);
  transform: scale(0); transition: transform 0.15s ease;
}
.xs-range::-moz-range-thumb {
  width: 14px; height: 14px; border: 0; border-radius: 50%; background: var(--xs-accent, #ff3d57);
  transform: scale(0); transition: transform 0.15s ease;
}
.xs-range:hover::-webkit-slider-thumb, .xs-range:focus-visible::-webkit-slider-thumb,
.xs-range:active::-webkit-slider-thumb { transform: scale(1); }
.xs-range:hover::-moz-range-thumb, .xs-range:focus-visible::-moz-range-thumb,
.xs-range:active::-moz-range-thumb { transform: scale(1); }
xs-volume .xs-range { --xs-track: linear-gradient(to right,
  var(--xs-color, #fff) 0 var(--xs-fill, 0%), rgb(255 255 255 / 0.3) var(--xs-fill, 0%) 100%); }
xs-volume .xs-range::-webkit-slider-thumb { background: var(--xs-color, #fff); transform: scale(1); }
xs-volume .xs-range::-moz-range-thumb { background: var(--xs-color, #fff); transform: scale(1); }
xs-timeline { display: block; }

/* ---- big play ---- */
xs-big-play { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); }
xs-big-play .xs-button {
  width: 72px; height: 72px; border-radius: 50%;
  background: var(--xs-big-play-bg, rgb(0 0 0 / 0.6));
  transition: transform 0.15s ease, background 0.15s ease;
}
xs-big-play .xs-button:hover { transform: scale(1.06); background: var(--xs-accent, #ff3d57); }
xs-big-play .xs-button svg { width: 40px; height: 40px; }
:host(:not([data-paused])) xs-big-play,
:host([data-lifecycle="error"]) xs-big-play,
:host([data-buffering]) xs-big-play,
:host([data-wants-play]) xs-big-play,
:host([data-seeking]) xs-big-play,
:host([data-started]:not([data-ended])) xs-big-play { display: none; }

/* ---- settings menu ---- */
xs-settings { position: relative; display: flex; }
[part="menu"] {
  position: absolute; right: 0; bottom: calc(100% + 8px); z-index: 2;
  min-width: 220px; max-height: min(320px, 70cqh); overflow-y: auto;
  padding: 6px 0; border-radius: var(--xs-radius, 8px);
  background: var(--xs-menu-bg, rgb(28 28 28 / 0.95)); color: var(--xs-color, #fff);
  box-shadow: 0 4px 24px rgb(0 0 0 / 0.4);
}
.xs-menu-item {
  display: flex; align-items: center; gap: 10px; width: 100%;
  min-height: 36px; padding: 0 14px;
  border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer;
}
.xs-menu-item:hover, .xs-menu-item:focus-visible { background: rgb(255 255 255 / 0.12); outline: none; }
.xs-menu-item:focus-visible { box-shadow: inset 0 0 0 2px var(--xs-accent, #ff3d57); }
.xs-menu-label { flex: 1; }
.xs-menu-value { opacity: 0.75; }
.xs-menu-icon svg, .xs-menu-check svg { width: 18px; height: 18px; display: block; }
.xs-menu-check { width: 18px; visibility: hidden; color: var(--xs-accent, #ff3d57); }
.xs-menu-item[aria-checked="true"] .xs-menu-check { visibility: visible; }
.xs-menu-back { border-bottom: 1px solid rgb(255 255 255 / 0.15); margin-bottom: 4px; font-weight: 600; }

/* ---- error and recovering ---- */
xs-error {
  position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
  padding: 24px; text-align: center;
}
xs-error[data-kind="error"] { background: rgb(0 0 0 / 0.85); }
xs-error[data-kind="recovering"] { inset: auto 0 72px 0; pointer-events: none !important; }
xs-error [part="error"] { max-width: 32em; display: grid; gap: 12px; justify-items: center; }
xs-error[data-kind="recovering"] [part="error"] {
  padding: 6px 12px; border-radius: var(--xs-radius, 4px); background: rgb(0 0 0 / 0.75);
}
xs-error .xs-error-message { margin: 0; }
xs-error [part="retry-button"] {
  padding: 8px 20px; border-radius: var(--xs-radius, 4px);
  background: var(--xs-color, #fff); color: #111; font-weight: 600;
}

/* ---- narrow players ---- */
@container (max-width: 480px) {
  xs-volume, xs-pip, .xs-time-sep, xs-time[type="duration"] { display: none !important; }
  [part="controls"] { padding: 16px 6px 2px; }
}
@container (max-width: 320px) {
  .xs-time-group { display: none; }
}
`;

defineSkin('default', { layout: defaultLayout, styles: defaultStyles });
