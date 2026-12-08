import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { configure } from 'xstream-player';
import 'xstream-player/skins/theater';
// Serve the hls.js worker from the app, so hls.js does its work off the main thread.
import hlsWorkerUrl from 'hls.js/dist/hls.worker.js?url';
import { App } from './App';
import './styles.css';

configure({ hlsWorkerPath: hlsWorkerUrl });
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
