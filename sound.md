# Sound and music

Music is integral to the flamingo's personality.

## Track (approved 2026-12-05: original synth loop)
- Original composition generated live with the Web Audio API (`src/audio/`): "Pink Loop", 112 BPM, 4-bar seamless loop with bouncy bass, plucky marimba-like lead, soft kick, clap and shaker. Major key, light and playful, moderate volume.
- Creator: generated for this project (original). No licence restrictions, no attribution required. No third-party samples.
- Because the loop is scheduled on the AudioContext clock, the exact beat time drives the dance and an AnalyserNode drives the waveform visuals.

## Playback requirements
- Initial page load is silent. The AudioContext is created or resumed only inside a user gesture (switch click or keypress).
- One music controller owns state: switch UI, audio and character all read from it. If `AudioContext.resume()` fails, the switch stays off and shows a short failure message.
- Stop is immediate: a fast fade (about 60 ms) to avoid clicks, then the scheduler halts. Override policy: see interaction.md (always on: the flamingo restores music after every mute).
- Pause on `visibilitychange` (hidden) and resume only if it was playing; close the AudioContext on `pagehide`.
- Do not use or extract Pablo's soundtrack.
