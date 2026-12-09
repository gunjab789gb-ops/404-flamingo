# Project archive — chronological history

This is a consolidated history of the available Day 7 conversation, not a verbatim transcript. Append new dated entries; do not erase earlier decisions. Current specifications supersede historical proposals.

## 2026-12-04 — Brief and brainstorming
- Mission #007: create a highly interactive 404 inspired by Perplexity; study Pinterest branding, explore free Three UI components, use Three.js, then record and share on X or LinkedIn tagging Shai and Rajat. The mission text says Day 6 in its greeting and uses Mission #003 in its sample post; the user identifies the task as Day 7 / Mission #007.
- An initial generic futuristic teal 404 image was generated before the user shared their concept; it is not the adopted visual direction.
- User proposed Pablo the Flamingo (https://pablotheflamingo.com/) as the interaction reference, a flamingo inside the zero of 404, a music switch, and an independent home control.
- Assistant initially misinterpreted a phrase as automatic redirection. User clarified that the visitor chooses to return home after enjoying music. Automatic redirection is rejected; no countdown or forced navigation.
- User approved the copy direction “Feeling lost?”; subsequent working copy is “Might as well enjoy some music.”
- Initial light/dark concept placed the music switch below the copy. User questioned how the flamingo would physically reach it. Placement rejected. Assistant proposed a flexible neck and a switch near the zero; revised image places it toward the upper right of the zero.
- Assistant proposed allowing the flamingo to override mute once, then honor a subsequent off request. This is not approved. User's desired playful restart is established; exact repeated-toggle behavior needs discussion.
- Assistant identified a possible original source repository (https://github.com/gordonnl/pablotheflamingo), cautioned that reuse licensing needs verification and older implementation may need modernization. Neither source audit nor asset licensing has been completed in this handoff.
- Documentation structure discussed: CLAUDE.md, archive.md, design.md, interaction.md, animation.md, sound.md, testing.md. User explicitly rejected architecture.md and directed that all technical architecture/stack live in CLAUDE.md, with supporting text documents tagged/imported there.

## Handoff at end of 2026-12-04
Markdown files and two visual references assembled. No app, code prototype, sound asset, branding research or functional testing completed. Stack and implementation details are proposals; exact animation, music track, override rules and final art direction remain open.

## 2026-12-05 — Design revision, research and decisions
**User design decisions (supersede earlier ones):**
- Only the flamingo's head and flexible neck are shown inside the zero; no body, wings or legs. *Reason: keeps the zero a clean window and focuses attention on the face and the neck's reach.*
- Sunglasses removed. *Reason: eyes and facial expressions are essential to telling the story of the interaction (confusion, disappointment, determination, delight).*
- Headphones retained, to keep the music personality.
- Music toggle moves **below the supporting text**, which reverses the 2026-12-04 "near the zero" placement. The flamingo must extend its neck out of the zero, bend downward and press the switch with its beak. *Reason: a conventional, discoverable control position, while the long reach becomes the joke itself.* Note: the brief cites "the latest reference image"; the only image with this placement in `references/` is `404-initial.png`, so it is now the composition guide. No newer image is in the folder.
- Both light and dark themes are required.
- Update later the same day: the user added `references/Playful Flamingo Music 404 UI.png` and designated it **the composition guide instead** of `404-initial.png`. It matches all of today's decisions: head and S-neck only, headphones, no sunglasses, expressive eyes, toggle below the copy. It also adds a thin rim, a dark window in both themes, waveform bars on both sides of the neck, spark dashes and a feather tuft.

**Decisions approved by the user today:**
- Override policy: **once per visit.** The first mute is undone by the flamingo at beak contact; later mutes are honoured; operating the switch during a reach cancels it. This resolves the open question from 2026-12-04.
- Music: **an original procedural Web Audio loop** (no licensing risk, exact beat clock for sync).

**Research findings:**
- Perplexity Brand Hub (perplexity.ai/hub/brand): palette Off Black #121516, Off White #FAF8F5, Turquoise #20808D plus ramp; proprietary "Curious" typeface; art direction stresses restraint and avoids glow, glass and futuristic clichés. Pinterest was not accessible to automated fetching. Details are in design.md.
- Pablo repo: no licence (copyright 2014), so it was studied only. Matter.js soft-body neck, sinusoidal gravity dance, sprite expressions, timer-based music restart to hard-coded coordinates. Details are in animation.md.
- ThreeUI: no verifiable free licence (paid Pro tier); no suitable component, so none is used.

**Implementation (2026-12-05):**
- Vite + TypeScript + Three.js app in `src/`. Accessible HTML for the 404, copy, switch and home link. One full-viewport transparent WebGL canvas with a 1 px = 1 unit orthographic camera.
- Flamingo (all original, procedural):
  - Verlet neck (34 particles) rendered as a tapered tube; the base is clipped to the zero window in a shader.
  - Head with eyes, eyelids, lashes, feather brows, blush, beak-corner smile line, bent black-tipped beak, feather tuft with spring wobble, and headphones with a pink-lit cup.
  - 10 expressions.
- States: idle, dancing (locked to the AudioContext beat), reacting (surprised → confused → disappointed → determined), reaching, pressing, recovering, sulking, cancelled.
- Reach:
  - The route is computed every frame from live DOM rects: a question-mark arc out of the zero, down beside the copy, then horizontally in to the switch.
  - The goal is solved for the final beak pose, with a closed-loop beak-tip correction.
  - The switch flips on the contact frame via `controller.flamingoContact()`.
- Audio: original procedural loop "Pink Loop" (112 BPM, 4 bars) on the Web Audio clock, with an analyser driving the waveform bars, spark dashes, window glow and orbit lines.

**Problems found in browser testing and fixed:**
- The neck base was not clipped: Three.js shared one shader program between two patched materials. Fixed with a distinct `customProgramCacheKey` per material.
- Reach goal solved against the idle head pose: the route ended over the copy and the head arrived upside-down. Fixed by solving for a fixed final approach pose.
- At contact the face pointed away. The approach is now horizontal from the right, so the face shows in left-facing profile.
- Head could overlap the supporting text at large sizes. The switch margin now scales with the 404 size.
- Sharp neck hairpin inside the zero during the reach. The route was replaced with a gentle arc.
- The far-eye brow floated in profile; it is now hidden when the head is turned. The window glow was washed out and has been toned down.
- Three.js logged console errors when WebGL was missing. WebGL is now pre-checked and the static fallback starts with a single warning.

**Tests run (Playwright driving headless Microsoft Edge 158, Windows 11; GPU runs on ANGLE D3D11 with Intel UHD; also SwiftShader):**
- Full policy flow at 1440×900, 1280×720, 768×1024, 390×844 and 360×640 in light and dark. Each run went idle → on (dance) → first off → reaction → reach → contact → recovery → dance → second off (honoured, sulk, stays off). Contact distance at the contact frame was 0.4–2.9 px, never forced.
- Head, neck and home-button overlap with the heading and supporting text, sampled every frame during reaches: 0 px at 1440×900, 768×1024 and 390×844.
- Cancel during the reaction and mid-reach (p = 0.64): retracts, music stays off. Afterwards, on plays normally and off is honoured.
- Rapid clicking (9 clicks at 90 ms, then 6 at 400 ms): switch, audio engine and character state always consistent.
- Resize from 1280×800 to 900×760 mid-reach: contact still accurate (0.38 px).
- Keyboard: Tab order home → switch; Space turns on; Enter mutes; Escape cancels the reach; focus ring visible. Attributes: role=switch, aria-checked, live-region messages, `h1` label "404, page not found". Mobile tap toggles.
- Reduced motion: no dance or wobble; damped reach still makes contact (0.6 px).
- No WebGL: static SVG fallback inside the zero; controls work.
- Audio: analyser levels pulse 0.27–0.68 while playing; silent on load; stops immediately on mute.
- Contrast: light ink 14.7:1, muted 5.7:1; dark ink 14.6:1, muted 7.8:1; switch track at least 5.3:1.
- Production build: 151 kB gzip JS. GPU run: average frame 16.8 ms (about 60 fps). Console empty during ordinary use. SwiftShader-only GL readback warnings are harness artifacts.
- Home link navigates only when clicked; no automatic redirect.

**Known limitations and next steps:**
- The music was verified through analyser data, not by ear. Listen and adjust tempo, volume or melody to taste.
- Not tested in Safari/iOS, Firefox, on a physical touch device or with a real screen reader (only the ARIA attributes were checked).
- During the reach the neck crosses the right "4" for about 2 s by design; the copy is never covered.
- The WebGL-off fallback is a simple static SVG.
- HTTP 404 status depends on hosting (deployment step).
- The screencast for the X/LinkedIn post (tagging Shai and Rajat) still needs to be recorded.

**Technical decisions (assistant, recorded in CLAUDE.md):** vanilla TypeScript + Vite + Three.js instead of React; custom Verlet neck instead of Matter.js; no GSAP; Figtree (OFL) instead of the unavailable Curious; an original asterisk-style brand mark (not Perplexity's logo); themes tested via `?theme=` instead of an added visible control.

## 2026-12-05 (later) — Policy revised: music always on
- **User decision:** the flamingo turns the music back on after *every* mute; music is meant to be always on. This replaces the "once per visit" policy and the earlier "reliable way to keep music off" requirement. The user accepted that visitors can no longer keep the page silent (only leaving the page or muting the tab/device stops it).
- Removed: the honoured second mute, cancel-by-click and Escape-to-cancel, and the "Press again to keep it off" hint. A click during the flamingo's reach now simply turns the music on (flamingo retracts and dances).
- Switch label: "Turn me off" while playing (invites the joke), "Music off" while off. Music icon and everything else unchanged.
- Tested (Edge headless, D3D11, 1440×900): first and second mute both overridden at beak contact (2.3 px), copy overlap 0 px; rapid clicking keeps switch/audio/character consistent.

## 2026-12-05 (later) — Invitation before first play
- **User request:** while music is off on arrival, the flamingo alternates looking down at the "Music off" switch and up at the visitor (screen), and the switch blinks gently to invite a click. After the first play, behaviour is unchanged.
- Implemented: `inviting` idle sub-state in the flamingo, a 2.6 s cycle: 1.3 s looking at the switch (head tipped down, curious) and 1.3 s facing the screen. The switch gets `is-inviting` (pulsing turquoise ring, blinking label and knob); reduced motion uses a static ring and a slow blink. Both end on the first `started` event.
- Tested in Edge (D3D11): both gaze phases captured, the class is removed after the first click, console clean.

## 2026-12-05 (later) — Gaze fix and home glow
- **User request:** during the first-arrival invitation the flamingo must keep facing the screen and only look down at the switch, then up at the visitor, with no sideways head turn. The invitation happens only before the first play. The Back to home button stays top-right and starts glowing once the visitor has turned the music off at least twice.
- Implemented: in both invitation phases the head yaw is fixed facing the screen. The down phase tips the head forward and moves the pupils to the switch; the up phase looks at the viewer. `.home.is-glowing` (soft flamingo-pink pulse; static ring under reduced motion) is added on the second user mute and stays until the page is left. The button's position is unchanged.
- Tested in Edge (D3D11, 1440×900): both gaze phases face the screen; no glow after the first off, glow after the second; console clean.

## 2026-12-05 (later) — Stronger switch prompts and home layout variants
- **User requests:** make the switch invitation more prominent; prompt the visitor to switch the music off after it starts; compare two home-button positions on localhost before publishing; publish confirmed changes to the existing artifact (rule added to CLAUDE.md).
- Implemented:
  - Before first play: stronger invitation (pulsing pink/teal ring, bounce, knob nudge). A hint text was tried and removed at the user's request.
  - While playing, until the first mute: `is-prompting-off`, a 7.2 s cycle (about 4.5 s pause, then two blinks). It stops for good after the first mute; the flamingo's reaction, reach and restore are unchanged.
  - Layout variants for review: A, home button top-right (default; pink glow after two mutes); B, `?home=below`, home button under the switch, which blinks like the invitation after two mutes.
- Theme question: there is no visible theme control by design; themes follow the system setting or `?theme=`. A visible toggle has been offered but not decided.
- Tested (Edge headless, 1440×900, variant B, light): invite on load, prompt animation active about 5 s after on, gone after the first mute; home blink after the second mute; no console errors.
- Pending: the user's choice of A or B, then publish.

## 2026-12-05 (later) — Style 1 chosen
- **User decision:** keep style 1 (Back to home top-right). The switch blinking (before first play and the off prompt while playing) is the same as in style 2. After two mutes, the top-right home button blinks like the switch (pulsing ring and bounce), replacing the pink glow. The `?home=below` review variant remains in code but is not the design.
- Tested (Edge headless, 1440×900, light): invite on load; off prompt about 5 s after on; gone after the first mute; home blinks top-right after the second mute; no console errors. Published to the artifact.

## 2026-12-05 (later) — Style B adopted and theme toggle added (localhost, not yet published)
- **User decisions:** keep style B (Back to home under the music switch) and add a light/dark toggle icon at the top right; the toggle changes colour in dark mode. This reverses the earlier "no visible theme control" decision. The published artifact still shows style 1 until the user confirms.
- Implemented: style B is now the default (`?home=top` keeps the old layout for comparison). `#theme-toggle` is a round 44 px button: moon icon in light mode, inverted off-white fill with a sun icon in dark mode. It sets `data-theme`, stores the choice in localStorage and fires `themechange`, which the scene uses to re-read its colours. The button's aria-label states the action.
- Tested (Edge headless, 1440×900): the toggle switches light to dark and back, the scene ring and window update, the choice persists after reload, labels are correct, Tab order is toggle → switch → home; the full music flow and the home blink after two mutes still work; no console errors.
- Follow-ups (localhost): the switch-to-home gap is reduced to 14 px (the empty hint line collapses); Back to home matches the music switch width via a ResizeObserver (230 px desktop, 226 px at 390 px); Back to home is now a filled turquoise primary button (new tokens `--on-accent` and `--accent-hover`). Contrast: light 6.43:1 (white on #1a6872), dark 5.34:1 (#0c2124 on #2ca0ab).
- Switch blink revised (user): each time the music starts, the switch waits 2 s, then blinks steadily every 1.4 s (same as the arrival invitation) until the second mute. Then it stops and Back to home blinks. Tested: arrival steady blink; after on, a 2 s delay then 1.4 s blink; none during reaches; it returns after the first restore; it stops after the second mute while home blinks; no errors.
- Published to the artifact (version 1796453431-cce3) after user confirmation.
