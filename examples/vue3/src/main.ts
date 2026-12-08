import { createApp } from 'vue';
import { configure } from 'xstream-player';
import 'xstream-player/skins/theater';
// Serve the hls.js worker from the app, so hls.js does its work off the main thread.
import hlsWorkerUrl from 'hls.js/dist/hls.worker.js?url';
import App from './App.vue';

configure({ hlsWorkerPath: hlsWorkerUrl });
createApp(App).mount('#app');
