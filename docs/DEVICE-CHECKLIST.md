# Device checklist

The automated tests run Chrome, Firefox and Playwright's WebKit on a desktop. They cannot cover real phones, Safari's own media stack, touch, AirPlay or system fullscreen. Run this pass by hand before each release, and record the results in the tables below.

## Setup

1. On the computer: `npm install`, then `npm run dev -- --host`. Vite prints a network address such as `http://192.168.1.20:5173/`.
2. Put the device on the same network and open `<that address>/demo/`.
3. For each row, use the source picker at the top of the demo where it applies. The live source is "Live, 60 s DVR window".

Write ✅, ❌ (with a note below the table), or – (not applicable).

## Devices

| | iPhone (iOS 17.1+) | iPhone (iOS 16.4–17.0) | iPad | Android Chrome | macOS Safari |
|---|---|---|---|---|---|
| OS and browser version | | | | | |
| Engine in use (`player.state.engine`; expect `hls` except old iPhones: `native`) | | | | | |

## Checks

| # | Check | iPhone 17.1+ | iPhone 16.4–17.0 | iPad | Android | macOS Safari |
|---|---|---|---|---|---|---|
| 1 | Muted autoplay starts on load (skin gallery) | | | | | |
| 2 | Unmuted autoplay is blocked cleanly: big play button shows, one tap plays | | | | | |
| 3 | Tap on the video shows and hides the controls and never pauses | | | | | |
| 4 | Controls hide after about 2.5 s of playback and come back on tap | | | | | |
| 5 | Timeline drag seeks smoothly; the controls stay while dragging | | | | | |
| 6 | Volume slider is hidden on iPhone (system volume only) and works elsewhere | | | | | |
| 7 | Fullscreen: enters and exits; on iPhone, the system player takes over | | | | | |
| 8 | Rotation in fullscreen keeps the video fitted | | | | | |
| 9 | Picture-in-picture enters and returns | | | | | |
| 10 | Quality menu: switching to 144p and back to Auto works mid-playback | | | | | |
| 11 | Captions (alternate audio and subtitles source): Español shows above the controls | | | | | |
| 12 | Captions in system fullscreen on iPhone (track switches to the system renderer) | | | | | |
| 13 | Alternate audio: switching to Commentary changes the tone (660 Hz) | | | | | |
| 14 | Live: badge shows; seeking back shows "-0:xx"; the badge returns to live | | | | | |
| 15 | AES-128 source plays | | | | | |
| 16 | Failure playground, then Load: "Segment fails twice (500)" recovers; "Manifest missing (404)" ends in the error panel, and Retry works after choosing "None" | | | | | |
| 17 | Airplane mode during playback: "offline" message, then playback resumes when back online | | | | | |
| 18 | AirPlay (Apple devices): the AirPlay picker lists the receiver and playback moves to it | | | | – | |
| 19 | Screen reader (VoiceOver / TalkBack): buttons and sliders are announced with labels and values | | | | | |
| 20 | Theater and minimal skins: everything fits at phone width in portrait | | | | | |

### Notes

<!-- One line per ❌: device, check number, what happened. -->

## Open questions this pass answers

From [SPEC.md §11](SPEC.md#11-to-verify-during-the-build):

- **`preferManagedMediaSource` default on iPhone:** record the engine and whether row 10 works on iOS 17.1+. If ManagedMediaSource misbehaves, the fallback is `engine="native"` on iPhone.
- **AirPlay with ManagedMediaSource (row 18):** if the picker does not offer AirPlay with the `hls` engine, note it. The fix is a native `<source>` alternative or `engine="native"` on Apple devices; decide after this pass.
