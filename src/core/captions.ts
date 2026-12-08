// Captions for every engine, through the media element's own text tracks (SPEC §6.2).
// Child <track> elements, hls.js subtitle renditions and Safari's in-manifest subtitles all
// appear in video.textTracks, so one model covers them. hls.js follows the track modes itself.
//
// The selected track is kept in mode "hidden" and its active cues are drawn into a layer the
// skin can position, so captions sit above the control bar instead of under it. In iPhone's
// native fullscreen the skin is gone, so the track is switched to "showing" for the system.
import type { TrackInfo } from '../types';

const CAPTION_KINDS = new Set(['subtitles', 'captions']);

export interface CaptionsChange {
  tracks: TrackInfo[];
  selected: string | null;
}

export class CaptionsController {
  readonly #video: HTMLVideoElement;
  readonly #display: HTMLElement;
  readonly #onChange: (change: CaptionsChange) => void;
  readonly #ids = new WeakMap<TextTrack, string>();
  #nextId = 0;
  #selected: TextTrack | null = null;
  /** The viewer's last choice, re-applied when a new source brings matching tracks. */
  #preferred: { language: string; label: string } | null = null;
  #nativeFullscreen = false;
  /** Tracks whose `default` attribute was already honoured, so turning them off sticks. */
  readonly #defaultsApplied = new WeakSet<TextTrack>();
  #cueListener: AbortController | null = null;
  #last = '';

  constructor(
    video: HTMLVideoElement,
    display: HTMLElement,
    onChange: (change: CaptionsChange) => void,
    signal: AbortSignal,
  ) {
    this.#video = video;
    this.#display = display;
    this.#onChange = onChange;
    const tracks = video.textTracks;
    const sync = () => this.#sync();
    tracks.addEventListener('addtrack', sync, { signal });
    tracks.addEventListener('removetrack', sync, { signal });
    tracks.addEventListener('change', sync, { signal });
    // Firefox and Safari don't activate cues while paused until the time changes, so redraw
    // when a <track> finishes loading and after seeks (see #activeCues).
    video.addEventListener('load', () => this.#render(), { capture: true, signal });
    video.addEventListener('seeked', () => this.#render(), { signal });
    video.addEventListener('webkitbeginfullscreen', () => { this.#nativeFullscreen = true; this.#applyModes(); }, { signal });
    video.addEventListener('webkitendfullscreen', () => { this.#nativeFullscreen = false; this.#applyModes(); }, { signal });
    signal.addEventListener('abort', () => { this.#cueListener?.abort(); this.#render(); }, { once: true });
    this.#sync();
  }

  /** Selects a track by id, or turns captions off with null. Unknown ids are ignored. */
  select(id: string | null): void {
    const track = id === null ? null : this.#tracks().find((t) => this.#id(t) === id) ?? null;
    if (id !== null && !track) return;
    this.#preferred = track ? { language: track.language, label: track.label } : null;
    this.#setSelected(track);
    this.#applyModes();
    this.#emit();
  }

  #tracks(): TextTrack[] {
    return Array.from(this.#video.textTracks).filter((t) => CAPTION_KINDS.has(t.kind));
  }

  #id(track: TextTrack): string {
    let id = this.#ids.get(track);
    if (id === undefined) {
      id = `t${this.#nextId++}`;
      this.#ids.set(track, id);
    }
    return id;
  }

  #sync(): void {
    const tracks = this.#tracks();
    if (this.#selected && !tracks.includes(this.#selected)) this.#setSelected(null);
    // Adopt a track that something else turned on (a `default` track, hls.js autoselect, a script).
    const showing = tracks.find((t) => t.mode === 'showing' && t !== this.#selected);
    if (showing && !this.#nativeFullscreen) this.#setSelected(showing);
    else if (this.#selected?.mode === 'disabled') {
      // Turned off from outside (a script): respect it, and forget the preference.
      this.#setSelected(null);
      this.#preferred = null;
    }
    // Honour <track default> ourselves: Safari ignores it in favour of the system setting.
    if (!this.#selected && !this.#preferred) {
      for (const el of this.#video.querySelectorAll('track')) {
        const track = el.track;
        if (!el.default || this.#defaultsApplied.has(track) || !tracks.includes(track)) continue;
        this.#defaultsApplied.add(track);
        this.#setSelected(track);
        break;
      }
    }
    if (!this.#selected && this.#preferred) {
      const { language, label } = this.#preferred;
      const match = tracks.find((t) => t.language === language && t.label === label)
        ?? (language ? tracks.find((t) => t.language === language) : undefined);
      if (match) this.#setSelected(match);
    }
    this.#applyModes();
    this.#emit();
  }

  #setSelected(track: TextTrack | null): void {
    if (track === this.#selected) return;
    this.#selected = track;
    this.#cueListener?.abort();
    this.#cueListener = null;
    if (track) {
      const ac = new AbortController();
      this.#cueListener = ac;
      track.addEventListener('cuechange', () => this.#render(), { signal: ac.signal });
    }
    this.#render();
  }

  #applyModes(): void {
    for (const track of this.#tracks()) {
      const mode: TextTrackMode = track === this.#selected
        ? (this.#nativeFullscreen ? 'showing' : 'hidden')
        : 'disabled';
      if (track.mode !== mode) track.mode = mode;
    }
  }

  #render(): void {
    const display = this.#display;
    const cues = this.#activeCues();
    const lines: Node[] = [];
    if (!this.#nativeFullscreen) {
      for (const cue of cues) {
        const line = document.createElement('div');
        line.className = 'xs-cue';
        line.setAttribute('part', 'cue');
        // getCueAsHTML() builds plain spans from WebVTT markup; nothing from the cue runs.
        if ('getCueAsHTML' in cue) line.append((cue as VTTCue).getCueAsHTML());
        else line.textContent = (cue as { text?: string }).text ?? '';
        lines.push(line);
      }
    }
    display.replaceChildren(...lines);
    display.hidden = lines.length === 0;
  }

  #activeCues(): TextTrackCue[] {
    const track = this.#selected;
    if (!track) return [];
    const active = Array.from(track.activeCues ?? []);
    if (active.length > 0 || !this.#video.paused || !track.cues) return active;
    const time = this.#video.currentTime;
    return Array.from(track.cues).filter((cue) => cue.startTime <= time && time < cue.endTime);
  }

  #emit(): void {
    const tracks = this.#tracks().map((track, index): TrackInfo => ({
      id: this.#id(track),
      label: track.label || track.language || `${index + 1}`,
      language: track.language,
    }));
    const selected = this.#selected ? this.#id(this.#selected) : null;
    const key = JSON.stringify([tracks, selected]);
    if (key === this.#last) return;
    this.#last = key;
    this.#onChange({ tracks, selected });
  }
}
