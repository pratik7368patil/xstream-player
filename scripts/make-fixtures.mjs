// Generates the small test media in test/fixtures with ffmpeg.
// Usage: npm run fixtures [-- name ...]   (needs ffmpeg with libx264 and ffprobe on PATH)
// Names: mp4, captions, hls-ts, hls-fmp4, hls-tracks, hls-aes. Without names, everything is rebuilt.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve('test/fixtures');
const seconds = 8;

const sources = [
  '-f', 'lavfi', '-i', `testsrc2=size=640x360:rate=30:duration=${seconds}`,
  '-f', 'lavfi', '-i', `sine=frequency=440:sample_rate=48000:duration=${seconds}`,
];

// Keyframe every 2 s so every segment starts with one.
const video = ['-c:v', 'libx264', '-preset', 'veryfast', '-profile:v', 'main', '-pix_fmt', 'yuv420p',
  '-g', '60', '-keyint_min', '60', '-sc_threshold', '0'];
const audio = ['-c:a', 'aac', '-b:a', '64k', '-ac', '2'];

const renditions = [
  { w: 640, h: 360, kbps: 600 },
  { w: 426, h: 240, kbps: 300 },
  { w: 256, h: 144, kbps: 150 },
];

function ffmpeg(args, cwd) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { cwd, stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${args.join(' ')}`);
}

function fresh(dir) {
  const path = join(root, dir);
  // Empty the folder rather than delete it: Windows refuses while a shell has it open.
  mkdirSync(path, { recursive: true });
  for (const entry of readdirSync(path)) rmSync(join(path, entry), { recursive: true, force: true });
  return path;
}

function multiVariantHls(dir, segmentType) {
  const cwd = fresh(dir);
  const split = renditions.map((_, i) => `[v${i}]`).join('');
  const scales = renditions.map((r, i) => `[v${i}]scale=${r.w}:${r.h}[o${i}]`).join(';');
  const maps = renditions.flatMap((_, i) => ['-map', `[o${i}]`, '-map', '1:a']);
  const rates = renditions.flatMap((r, i) => [
    `-b:v:${i}`, `${r.kbps}k`, `-maxrate:v:${i}`, `${Math.round(r.kbps * 1.2)}k`, `-bufsize:v:${i}`, `${r.kbps * 2}k`,
  ]);
  const ext = segmentType === 'fmp4' ? 'm4s' : 'ts';
  ffmpeg([
    ...sources,
    '-filter_complex', `[0:v]split=${renditions.length}${split};${scales}`,
    ...maps, ...video, ...rates, ...audio,
    '-f', 'hls', '-hls_time', '2', '-hls_playlist_type', 'vod',
    '-hls_segment_type', segmentType,
    ...(segmentType === 'fmp4' ? ['-hls_fmp4_init_filename', 'init.mp4'] : []),
    '-hls_segment_filename', `v%v/seg%d.${ext}`,
    '-master_pl_name', 'master.m3u8',
    '-var_stream_map', renditions.map((_, i) => `v:${i},a:${i}`).join(' '),
    'v%v/index.m3u8',
  ], cwd);
}

function mp4() {
  const cwd = fresh('mp4');
  ffmpeg([...sources, '-vf', 'scale=640:360', ...video, '-b:v', '600k', ...audio,
    '-movflags', '+faststart', 'video.mp4'], cwd);
}

function ffprobeStart(file, cwd) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=start_time',
    '-of', 'csv=p=0', file], { cwd, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`ffprobe failed on ${file}`);
  const value = Number(r.stdout.trim().split(/\s+/)[0]); // one line per program
  if (!Number.isFinite(value)) throw new Error(`no start time in ${file}`);
  return value;
}

function tsPlaylist(cwd, args, dir) {
  mkdirSync(join(cwd, dir), { recursive: true });
  ffmpeg([...args, '-f', 'hls', '-hls_time', '2', '-hls_playlist_type', 'vod',
    '-hls_segment_filename', `${dir}/seg%d.ts`, `${dir}/index.m3u8`], cwd);
}

function vtt(cues, timestampMap) {
  const header = timestampMap ? `WEBVTT\nX-TIMESTAMP-MAP=MPEGTS:${timestampMap},LOCAL:00:00:00.000\n` : 'WEBVTT\n';
  return header + cues.map(([from, to, text]) => `\n${from} --> ${to}\n${text}\n`).join('');
}

const englishCues = [['00:00:00.000', '00:00:04.000', 'Hello from the captions'], ['00:00:04.000', '00:00:08.000', 'Second caption line']];
const spanishCues = [['00:00:00.000', '00:00:04.000', 'Hola desde los subtítulos'], ['00:00:04.000', '00:00:08.000', 'Segunda línea']];

// Captions for the MP4, loaded through a child <track>.
function mp4Captions() {
  writeFileSync(join(root, 'mp4', 'captions-en.vtt'), vtt(englishCues));
  writeFileSync(join(root, 'mp4', 'captions-es.vtt'), vtt(spanishCues));
}

// One video rendition, two alternate audio renditions (440 Hz and 660 Hz) and two WebVTT
// subtitle renditions, written as an HLS multi-variant playlist.
function tracks() {
  const cwd = fresh('hls-tracks');
  const picture = ['-f', 'lavfi', '-i', `testsrc2=size=640x360:rate=30:duration=${seconds}`];
  tsPlaylist(cwd, [...picture, ...video, '-b:v', '600k', '-an'], 'video');
  for (const [dir, hz] of [['audio-main', 440], ['audio-commentary', 660]]) {
    tsPlaylist(cwd, ['-f', 'lavfi', '-i', `sine=frequency=${hz}:sample_rate=48000:duration=${seconds}`, ...audio, '-vn'], dir);
  }
  // WebVTT in HLS is timed against the MPEG-TS clock: map cue time 0 to the video's first PTS.
  const mpegts = Math.round(ffprobeStart('video/seg0.ts', cwd) * 90000);
  for (const [dir, cues] of [['subs-en', englishCues], ['subs-es', spanishCues]]) {
    mkdirSync(join(cwd, dir), { recursive: true });
    writeFileSync(join(cwd, dir, 'subs.vtt'), vtt(cues, mpegts));
    writeFileSync(join(cwd, dir, 'index.m3u8'), [
      '#EXTM3U', '#EXT-X-VERSION:3', `#EXT-X-TARGETDURATION:${seconds}`, '#EXT-X-MEDIA-SEQUENCE:0',
      '#EXT-X-PLAYLIST-TYPE:VOD', `#EXTINF:${seconds}.000,`, 'subs.vtt', '#EXT-X-ENDLIST', '',
    ].join('\n'));
  }
  writeFileSync(join(cwd, 'master.m3u8'), [
    '#EXTM3U',
    '#EXT-X-VERSION:4',
    '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="aud",NAME="Main",LANGUAGE="en",DEFAULT=YES,AUTOSELECT=YES,URI="audio-main/index.m3u8"',
    '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="aud",NAME="Commentary",LANGUAGE="en",DEFAULT=NO,AUTOSELECT=NO,URI="audio-commentary/index.m3u8"',
    '#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="subs",NAME="English",LANGUAGE="en",DEFAULT=NO,AUTOSELECT=NO,URI="subs-en/index.m3u8"',
    '#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="subs",NAME="Español",LANGUAGE="es",DEFAULT=NO,AUTOSELECT=NO,URI="subs-es/index.m3u8"',
    '#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=640x360,CODECS="avc1.4d401e,mp4a.40.2",AUDIO="aud",SUBTITLES="subs"',
    'video/index.m3u8',
    '',
  ].join('\n'));
}

// AES-128 encrypted single rendition. The key is a fixed test key, committed on purpose.
function aes() {
  const cwd = fresh('hls-aes');
  writeFileSync(join(cwd, 'key.bin'), Buffer.from('000102030405060708090a0b0c0d0e0f', 'hex'));
  writeFileSync(join(cwd, 'keyinfo.txt'), 'key.bin\nkey.bin\n00000000000000000000000000000001\n');
  ffmpeg([...sources, '-vf', 'scale=426:240', ...video, '-b:v', '300k', ...audio,
    '-f', 'hls', '-hls_time', '2', '-hls_playlist_type', 'vod', '-hls_key_info_file', 'keyinfo.txt',
    '-hls_segment_filename', 'seg%d.ts', 'index.m3u8'], cwd);
  rmSync(join(cwd, 'keyinfo.txt'));
}

const builders = {
  'mp4': mp4,
  'captions': mp4Captions,
  'hls-ts': () => multiVariantHls('hls-ts', 'mpegts'),
  'hls-fmp4': () => multiVariantHls('hls-fmp4', 'fmp4'),
  'hls-tracks': tracks,
  'hls-aes': aes,
};

const wanted = process.argv.slice(2);
for (const name of wanted) if (!(name in builders)) throw new Error(`unknown fixture "${name}"`);
mkdirSync(root, { recursive: true });
for (const [name, build] of Object.entries(builders)) {
  if (wanted.length === 0 || wanted.includes(name)) build();
}
writeFileSync(join(root, 'README.md'),
  `Generated by \`npm run fixtures\` (scripts/make-fixtures.mjs). ${seconds} s test pattern with a 440 Hz tone.\n` +
  'hls-tracks adds a 660 Hz commentary track and English and Spanish WebVTT subtitles. ' +
  'hls-aes is AES-128 encrypted with a fixed test key (key.bin).\n');
console.log('fixtures written to', root);
