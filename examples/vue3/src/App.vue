<script setup lang="ts">
import { ref, shallowRef } from 'vue';
import type { PlayerConfig, PlayerState, XStreamPlayer } from 'xstream-player';

// ?src= overrides the source; the default is a public test stream.
const src = new URLSearchParams(location.search).get('src') ?? 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8';
const skin = ref<'default' | 'theater'>('default');
const config: PlayerConfig = { labels: { play: 'Start' } };
const player = ref<XStreamPlayer | null>(null);
const state = shallowRef<PlayerState | null>(null);

function onStateChange(event: CustomEvent<{ state: PlayerState }>) {
  state.value = event.detail.state;
}
</script>

<template>
  <main>
    <h1>Vue 3</h1>
    <!-- Objects go in as properties: use .prop (or the `.config` shorthand). -->
    <xstream-player
      ref="player"
      :src="src"
      :skin="skin"
      :config.prop="config"
      muted
      autoplay
      label="Example video"
      @xs-statechange="onStateChange"
    />
    <div class="row">
      <label>
        Skin
        <select v-model="skin" data-testid="skin">
          <option value="default">default</option>
          <option value="theater">theater</option>
        </select>
      </label>
      <button type="button" data-testid="toggle" @click="player?.togglePlay()">Play / pause</button>
      <output data-testid="status">
        {{ state ? `${state.lifecycle}, ${state.engine ?? '-'}, ${state.paused ? 'paused' : 'playing'}, ${state.currentTime.toFixed(1)} s` : 'loading' }}
      </output>
    </div>
  </main>
</template>

<style>
body { margin: 0; padding: 24px; font: 15px/1.5 system-ui, sans-serif; background: #111; color: #eee; }
main { max-width: 860px; margin: 0 auto; display: grid; gap: 16px; }
xstream-player { --xs-accent: #42b883; border-radius: 12px; }
.row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
output { font-family: ui-monospace, monospace; }
</style>
