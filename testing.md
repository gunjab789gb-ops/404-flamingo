# Testing and acceptance criteria

Planned checks. Results are recorded in archive.md with the browser, viewport and date.

## Character
- Only head and neck visible; no body, wings, legs or sunglasses; headphones present.
- Idle: breathing, blinking, eye movement. Dancing: on-beat bob. Stopped: expression change plus look at switch.
- Reach: neck extends out of the zero, routes around the heading and supporting text (no overlap with their rects), beak tip touches the switch knob. Beak length is constant; only the neck lengthens.
- Contact: switch flips on the same frame the beak-tip distance falls under the contact radius (logged in debug mode `?debug`).
- Recovery: neck retracts, pleased expression, dance resumes.

## Music and policy
- Initial load silent; switch reads off.
- On, then first off: the flamingo restores music at contact. Second off: stays off and the flamingo sulks.
- Clicking during a reach cancels it and keeps music off. Rapid repeated clicks never desync switch, audio and character.
- Audio failure keeps the switch off. Hidden tab pauses; return resumes only if playing.

## Layout and themes
- Desktop (1440×900, 1280×720), tablet (768×1024), mobile (390×844, 360×640): 404 readable, controls visible, contact accurate after resize (including mid-reach).
- Light and dark via system preference and `?theme=`; contrast of text and controls at least 4.5:1.

## Accessibility and robustness
- Keyboard: Tab order brand → home → switch; Space/Enter toggles; visible focus. Touch works on mobile.
- Accessible names and states; live-region announcement on override.
- Reduced motion: no dance or wobble; override still works.
- WebGL unavailable: static fallback, controls still work. No console errors. Home link navigates on demand only; no automatic redirect.
- Production build succeeds; frame time acceptable (target 60 fps desktop).
- Hosting: serve the page with HTTP 404 when integrated as a real error route (deployment concern; not testable locally).
