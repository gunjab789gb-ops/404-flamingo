# Interaction specification

## Approved journey
Visitor arrives at 404, sees the flamingo's head and neck inside the zero, reads the invitation to enjoy music, uses the music control, and chooses when to click Back to home. Never automatically redirect. Two primary actions: music on/off and home navigation.

## Music override policy (revised 2026-12-05: "always on" — supersedes "once per visit")
1. Page loads silent; switch reads "Music off" and gently blinks. Until the first play the flamingo keeps looking down at the switch, then up at the visitor, and repeats.
2. Visitor switches music on: music starts, the flamingo looks happy and dances to the beat. Each time music starts, until the visitor's second mute, the switch ("Turn me off") waits 2 s and then blinks steadily every 1.4 s (pulse, bounce, knob nudge toward off). Blinking pauses during the flamingo's reach. After the second mute the switch stops blinking and the home button blinks instead; only one button blinks at a time.
3. **First time** the visitor switches music off, the music stops immediately. The flamingo stops dancing, looks confused/disappointed, glances at the switch, extends its neck out of the zero, curves down around the copy and presses the switch with its beak. **The switch flips and the music resumes at the exact frame of beak contact.** The flamingo retracts, looks pleased and resumes dancing.
4. **Every mute is undone the same way.** Music is meant to be always on.
5. Pressing the switch while the flamingo is reaching simply turns music on; the flamingo retracts and dances.
6. Switch label reads "Turn me off" while playing and "Music off" while off.

## UX constraints
- Home action is never obstructed by character animation; the neck path is routed around the copy and away from the home button. After the visitor has turned the music off twice, the home button (under the music switch) blinks with the same pulsing ring and bounce as the music switch to suggest leaving.
- Semantic, keyboard-accessible controls (`<button role="switch" aria-checked>`), visible focus and accurate state labels. A polite live region announces the flamingo's override ("The flamingo turned the music back on").
- Eyes follow the pointer subtly when idle (secondary interaction).
- Reduced motion: no dancing or elastic wobble; the override still happens with a slow, damped, non-springy reach.
- No forced dwell time, no countdown. The endless music override is an intentional joke (user decision); the home button always works.
