// A bundled app consuming the npm package output, the way users will.
import * as XS from 'xstream-player';
// The documented way for a Vite app to serve the hls.js worker (SPEC §4.3).
import hlsWorkerUrl from 'hls.js/dist/hls.worker.js?url';

XS.XStreamPlayer.configure({ hlsWorkerPath: hlsWorkerUrl });

declare global {
  interface Window {
    XS: typeof XS;
    __xsReady: boolean;
  }
}

window.XS = XS;
window.__xsReady = true;
document.dispatchEvent(new Event('xs-test-ready'));
