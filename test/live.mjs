// A simulated live HLS stream built from the 4 committed 2 s TS fixture segments.
// Each session (a path segment, so parallel tests don't share a clock) starts its own clock;
// a new segment appears every 2 s, and the playlist slides, looping the fixture with
// EXT-X-DISCONTINUITY where the timestamps restart.
//
//   /live/<session>/index.m3u8?window=6&rendition=0
//
// window     segments in the playlist (6 = a 12 s DVR window)
// rendition  0, 1 or 2 (360p, 240p, 144p)

const SEGMENT_S = 2;
const FIXTURE_SEGMENTS = 4;
const sessions = new Map();

/** Returns the playlist text for a /live/ path, or null if the path is not a live playlist. */
export function livePlaylist(pathname, searchParams, now = Date.now()) {
  const match = /^\/live\/([\w-]+)\/index\.m3u8$/.exec(pathname);
  if (!match) return null;
  const session = match[1];
  const window = clampInt(searchParams.get('window'), 6, 2, 60);
  const rendition = clampInt(searchParams.get('rendition'), 0, 0, 2);
  if (!sessions.has(session)) sessions.set(session, now);
  const elapsed = Math.floor((now - sessions.get(session)) / (SEGMENT_S * 1000));
  const last = window - 1 + elapsed; // a full window exists from the start
  const first = Math.max(0, last - window + 1);

  const lines = [
    '#EXTM3U',
    '#EXT-X-VERSION:3',
    `#EXT-X-TARGETDURATION:${SEGMENT_S}`,
    `#EXT-X-MEDIA-SEQUENCE:${first}`,
    `#EXT-X-DISCONTINUITY-SEQUENCE:${Math.floor(first / FIXTURE_SEGMENTS)}`,
  ];
  for (let seq = first; seq <= last; seq++) {
    if (seq > first && seq % FIXTURE_SEGMENTS === 0) lines.push('#EXT-X-DISCONTINUITY');
    lines.push(`#EXTINF:${SEGMENT_S.toFixed(3)},`, `/test/fixtures/hls-ts/v${rendition}/seg${seq % FIXTURE_SEGMENTS}.ts`);
  }
  return lines.join('\n') + '\n';
}

function clampInt(value, fallback, min, max) {
  const n = Number.parseInt(value ?? '', 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}
