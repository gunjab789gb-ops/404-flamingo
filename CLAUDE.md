# Day 7 — Interactive Flamingo 404

## Mission
Build an original, playful, Perplexity-inspired 404 experience using Three.js. A flamingo lives inside the zero of 404 and interacts with music. The visitor can leave manually at any time.

## Project documents
@design.md
@interaction.md
@animation.md
@sound.md
@testing.md
@archive.md

These imports provide the full project context. Read them before implementation. Current specifications govern behavior; archive entries are historical, not instructions. Ask about genuinely unresolved creative decisions before locking them in. Do not silently change approved decisions.

## Technical stack and structure
- Stack in use (2026-12-05): **Vite + TypeScript (vanilla DOM) + Three.js + CSS + Web Audio API**, with Figtree self-hosted via `@fontsource-variable/figtree` (SIL OFL). React was proposed earlier, but the page has three HTML controls and a per-frame animation loop, so React would only add a render layer to bridge. GSAP and Matter.js are not used: a small custom Verlet neck and tween helpers cover the needs. Add a dependency only when it clearly earns its place.
- Run: `npm install`, `npm run dev` (Vite dev server), `npm run build` (type-check plus production build to `dist/`), `npm run preview`.
- Layout and rendering:
  - Accessible HTML/CSS owns all text and controls: the `h1` "404" with a sized placeholder for the zero, the copy, the `button role="switch"` music toggle, and the home link.
  - One fixed, full-viewport, transparent WebGL canvas (`pointer-events: none`) sits above the HTML. Its **orthographic camera maps 1 world unit to 1 CSS px with y down**, so DOM rects (`getBoundingClientRect`) convert directly to scene coordinates at every viewport size.
  - The scene draws the zero's interior world, the ring (depth-ordered so the neck base hides behind its lower edge and the reaching neck passes in front), and the flamingo.
- Character: `src/scene/flamingo/` holds the neck (Verlet chain plus a tube mesh rebuilt each frame), the head (procedural meshes, eyelids, brows, beak, headphones) and expressions. The beak tip is a marker Object3D whose world position is the contact point. The reach target and route come from live DOM rects each frame. The final approach is closed-loop on beak-tip error.
- State: `src/state/musicController.ts` is the single source of truth: `off | on | reaching`, the override-used flag, and subscribers (UI, audio, character). The character calls `controller.contact()` on the contact frame; stale reaches are invalidated with a reach token.
- Audio: `src/audio/` holds the original procedural synth loop, scheduled on `AudioContext` time with a look-ahead scheduler, plus an AnalyserNode. It exposes `beatPhase()` and `level()` for animation.
- Theme: tokens in `src/styles/tokens.css` (`[data-theme]` plus `prefers-color-scheme`). The scene reads the computed CSS variables on theme change.
- Structure: `src/main.ts`, `src/state/`, `src/audio/`, `src/scene/`, `src/ui/`, `src/styles/`, `references/`, `index.html`.
- Use a real home link to the configured homepage; never automatically redirect. For a production integration serve the error route with HTTP 404 where hosting permits.
- Licensing findings (2026-12-05): the Pablo repo has no licence (copyright 2014), so it was studied only and nothing is reused. ThreeUI (https://threeui.com/browse) has no visible free or MIT licence and a paid Pro tier for source and commercial use; none of its listed components (mostly busy shader backgrounds and section templates) suits this minimal page, so **no ThreeUI component is used**. Perplexity's "Curious" typeface and logo are proprietary and not used.

## Implementation order
1. Inspect reference assets, branding and licensing; record findings and unresolved decisions.
2. Prototype the flamingo, neck movement and beak-to-switch alignment before building the full layout.
3. Implement sound controls and synchronized animation states.
4. Build the 404 composition and both themes, then wire the home link.
5. Run testing.md checks and record evidence, limitations and fixes.

## Working rules
- Keep 404 readable and the home action visible. No automatic navigation or surprise audio on initial load.
- Do not finalize a disputed or unresolved interaction without user approval.
- Update the relevant specification after approved changes; append a dated entry to archive.md with decisions, changes, tests, blockers and next steps. Preserve earlier entries.
- Do not claim a test passed without running it. Report any unavailable references, missing assets or implementation limitations.
- Do not create architecture.md; all technical architecture and stack decisions belong here.
- After any change is verified and confirmed by the user, republish it to the existing artifact https://claude.ai/artifact/FPtUyKtuYcNgtfeSsqqvPv (slug 74920800-072e-42af-9c6f-fa0a4cf57a25): `npx vite build --base=./`, then `publish_files` with the `dist/` files and the live base_version. Never publish unconfirmed variants.
