# Flamingo animation

## Reference study: Pablo the Flamingo (2026-12-05)
Source: https://github.com/gordonnl/pablotheflamingo (last commit 2019, site 2014). **No licence file; the page metadata says copyright 2014** (credits: Nathan Gordon dev, Pascal van der Haar AD, Jono Yuen illustration). All rights reserved by default, so **no code, model, texture, font or music is reused.** Behaviour was studied only.
- Neck: Matter.js soft body (2×6 particle neck plus 5×2 head) anchored at the base, with Three.js skinned-mesh bones copied from particle positions each tick.
- Dance: world gravity oscillates sinusoidally (fixed 675 ms period) with a sway on the root. It is not analysed from audio.
- Face: 2D eye and mouth sprites (angry, cool, dazed, look, shock, frown, smile) drawn into a canvas texture.
- Sound button: on mute a constraint drags the head along a GSAP timeline to hard-coded coordinates; expressions change on timers; music resumes on a 6.2 s timer, not at contact. It retries forever, so the visitor can never keep it off.
- Lessons: physics gives the organic feel; reaching must target the real control's position; state change must be tied to contact, not time.

## Our implementation (original)
- **Visible character: head and flexible neck only** (no body, wings or legs). Headphones, no sunglasses.
- **Neck:** Verlet particle chain (custom, 34 particles) anchored just below the zero and clipped to the window edge in the shader, rendered as a tapered tube rebuilt each frame. Segment rest length grows during a reach, so the neck extends and the beak never stretches.
- **Head:** procedural Three.js primitives: rounded head, two large eyes (sclera, iris, pupil, highlight), animated eyelids and brows, blush, classic bent flamingo beak (pale base, dark tip), headphones (band plus cups).
- **Expressions:** neutral, happy (smiling closed eyes on beats), curious, confused (one brow up, wide eyes), disappointed (droopy lids, brows down), determined, pleased. Blinks are random every 2–5 s.
- **Eyes:** pupils track a look target (pointer, switch, or wander).

## States
idle → dancing (music on) → stopped (confused, looks at switch) → reaching → contact → recovering → dancing. Also sulking (honoured mute) → idle.
- Idle: breathing sway, blinking, curious glances, pointer tracking.
- Dancing: head bob and neck sway locked to the audio beat clock (AudioContext time), plus side-to-side on half-bars and happy squints.
- Reaching: the head follows a route computed every frame from live DOM rects (zero, heading, supporting text, switch). The route is a gentle question-mark arc out of the zero to the right (always below the top of the zero, far from the home button). It descends beside the copy with a margin of 1.3× the head radius, then comes in horizontally from the right so the face stays visible in profile. The goal is solved for that final beak pose and then corrected closed-loop by the measured beak-tip error.
- Contact: detected when the beak tip (world position of a tip marker; the orthographic camera maps 1 unit to 1 CSS px) is within the contact radius of the switch knob. The switch state flips on that frame.
- Recovery: neck rest length shrinks, the head returns to its home position, pleased expression, dance resumes.
- Reduced motion: no dance, critically damped reach, no wobble.
