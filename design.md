# Design and art direction

## Brief
Inspired by Perplexity's visual language, not a copy of an existing page. Minimal, intelligent, sophisticated and playful. No generic futuristic styling: no neon, heavy glow, blue-purple haze, glassmorphism or decorative clutter.

## Brand research (2026-12-05)
Source: Perplexity Brand Hub, https://perplexity.ai/hub/brand (official). Pinterest search was not accessible to automated fetching.
- Principles: "Curious, not conventional", "Crafted, not decorated", restraint: one confident image, one type family, colour only where it means something. Avoid robots, glowing brains, futuristic dashboards, heavy glow, blur or glass effects.
- Palette: Off Black `#121516`, Off White `#FAF8F5`, Turquoise 500 `#20808D` (anchor), ramp 100 `#DEF7F9` … 700 `#114F56`, 800 `#0B363C`, 900 `#081F22`. Warm accents gold `#9B6C22`, orange `#B2582D`.
- Type: proprietary "Curious" (Grilli Type), internal-only, not usable here. Substitute: Figtree (SIL OFL, self-hosted), a clean geometric grotesk close to the reference images.
- Logo: Perplexity's symbol and wordmark must not be used or imitated. The top-left mark is an original, generic asterisk-style spark.
- Motion principle: "moves like a precision instrument held by a curious mind". Interpreted as calm, deliberate UI motion; the flamingo supplies the playfulness.

## Current concept (supersedes earlier concepts)
- Large, legible 404. The zero is a window into the flamingo's little world: a deep teal interior with a soft spotlight and subtle audio-responsive waveform bars, framed by a ring matching the digits' stroke.
- **Only the flamingo's head and flexible neck are visible**, rising from the bottom of the zero window. No body, wings or legs.
- **No sunglasses.** Large expressive eyes, eyelids and brows carry the emotion. **Headphones are retained.**
- **Music toggle sits below the supporting text** (as in `references/Playful Flamingo Music 404 UI.png`). The flamingo extends its neck out of the zero, curves down around the copy (never across it) and presses the toggle with its beak.
- Minimal brand mark top-left; clearly labelled Back to home control top-right.
- Approved copy: **Feeling lost?** / **Might as well enjoy some music.**
- Background: faint orbital line work and dots (as in the references) that breathe slightly with the music. No gradients beyond very soft vignettes.

## Light and dark themes
Same composition, typography, character and interactions in both. All colours come from shared CSS custom properties (`src/styles/tokens.css`) that are also read by the Three.js scene for lighting and ring colour.
- Light (warm, clean, editorial): Off White/ivory background, Off Black-teal type, Turquoise controls.
- Dark (calm, immersive): Turquoise 900/800 background, Off White type, Turquoise 300–400 controls.
- The zero interior stays a deep teal in both themes; the pink flamingo is the single warm accent.
- Follows the system theme by default (and live changes to it). A round light/dark toggle (moon icon in light mode; sun icon on an inverted off-white fill in dark mode) sits top-right; the choice is remembered in localStorage. `?theme=light` or `?theme=dark` forces a theme for testing.
- Layout (style B, chosen 2026-12-05): Back to home sits under the music switch; `?home=top` shows the old top-right layout.

## References
- `references/Playful Flamingo Music 404 UI.png`: **primary composition guide (designated by the user on 2026-12-05).** Shows:
  - head and S-curved neck rising from the bottom of the zero, with the neck cut cleanly at the frame edge;
  - three-quarter profile, beak pointing right and down;
  - large half-lidded expressive eye with a lash, a pink feather tuft and over-ear headphones with a pink-lit cup;
  - a thin rim with a near-black teal interior in both themes;
  - pink-white waveform bars on both sides of the neck and three short spark dashes outside the zero's upper right;
  - a soft floor shadow under 404 and the toggle ("Music on") below the copy.
- `references/404-initial.png`: earlier concept (toggle below copy, but sunglasses and body/wings). Superseded.
- `references/404-revised.png`: toggle beside the zero. Superseded.
- https://perplexity.ai/hub/brand
- https://pablotheflamingo.com/
