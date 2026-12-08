import { useRef, useState } from 'react';
import type { PlayerConfig, PlayerState, XStreamPlayer } from 'xstream-player';

// ?src= overrides the source; the default is a public test stream.
const src = new URLSearchParams(location.search).get('src') ?? 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8';
// Keep objects stable between renders: a new object each render would reset the config.
const config: PlayerConfig = { labels: { play: 'Start' } };

export function App() {
  const player = useRef<XStreamPlayer>(null);
  const [skin, setSkin] = useState<'default' | 'theater'>('default');
  const [state, setState] = useState<PlayerState | null>(null);

  return (
    <main>
      <h1>React 19</h1>
      {/* React 19 sets `config` as a property and adds `onxs-statechange` as an event listener. */}
      <xstream-player
        ref={player}
        src={src}
        skin={skin}
        config={config}
        muted
        autoplay
        label="Example video"
        onxs-statechange={(event) => setState(event.detail.state)}
      />
      <div className="row">
        <label>
          Skin{' '}
          <select data-testid="skin" value={skin} onChange={(e) => setSkin(e.target.value as 'default' | 'theater')}>
            <option value="default">default</option>
            <option value="theater">theater</option>
          </select>
        </label>
        <button type="button" data-testid="toggle" onClick={() => player.current?.togglePlay()}>Play / pause</button>
        <output data-testid="status">
          {state ? `${state.lifecycle}, ${state.engine ?? '-'}, ${state.paused ? 'paused' : 'playing'}, ${state.currentTime.toFixed(1)} s` : 'loading'}
        </output>
      </div>
    </main>
  );
}
