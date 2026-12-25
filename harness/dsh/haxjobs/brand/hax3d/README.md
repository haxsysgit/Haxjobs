# Hax in 3D

This is the Hax mascot: one rounded black cube, a blue glowing visor with a white eye, and three small status dots.
It follows Hax as the summit film drew it, not the flat square-with-a-blue-backplate logo.

The summit film's Hax was a CSS cube (`hf-v8/compositions/act5.html`). The mascot here is a real mesh, built in
Blender and exported as glTF, so the app can light it, move it and let it follow the pointer.

| File | What it is |
|---|---|
| `hax3d/build_hax_mascot.py` | Builds the mesh, materials, lights and camera; saves the `.blend`, exports the GLB and renders a transparent still |
| `hax3d/hax-mascot.blend` | The editable Blender source |
| `hax-mascot.glb` | The exported model the app uses (about 207 KB, no textures, standard PBR materials) |
| `hax3d/render_preview.py` | Composes the transparent still into the dark preview picture |
| `hax3d/render/hax-hero-preview.png` | The preview picture |
| `hax3d/render/hax-hero-raw.png` | Transparent Blender render, 1024 x 1024 |
| `hax3d/animate_loop.py`, `hax3d/render_loop.py` | Render and encode the six-second animated preview |
| `hax3d/render/hax-mascot-loop.mp4` | Six-second loop, 512 x 512, 16 fps: float, eye sweep, two blinks, pulsing status dots |
| `hax3d/render/hax-mascot-loop.gif`, `.webm` | The same loop for chat previews and the web |
| `hax3d/render/hax-live-hero.png`, `hax-live-radar.png` | The live For you hero and radar in HaxjobsDev |
| `hax3d/render/hax-live-hero-follow.png` | The live hero with the pointer at the far left: Hax has turned its body |
| `hax3d/render/hax-live-follow.png` | Cursor left, centre and right: the whole body turns, not only the eye |
| `hax3d/render/hax-live-page.png`, `hax-live-mobile.png` | The whole For you page at 1440 wide and the hero at 390 wide |
| `hax3d/render/hax-live-hero-light.png`, `hax-live-page-light.png` | The same hero and page in the light theme |
| `hax-mascot.svg`, `hax-mascot.png` | The cube as a logo mark, for places that need a flat asset |
| `haxjobs-logo.svg`, `haxjobs-logo-on-dark.svg` | The HaxJobs lockup with the new cube mark |

## In the app

`hj-shell/app/v3/HaxMascot3D.jsx` loads the GLB (inlined at build time as bytes, so no extra route or request),
lights it with Three.js and replaces the flat mark at the centre of the For you radar. It floats, its eye drifts
and follows the pointer, and its whole body turns up to about 31 degrees left or right and 15 degrees up or down
toward the cursor anywhere on the page. The turn is eased, with small idle sway when the pointer rests. It blinks,
the three status dots chase while the lead is busy, and a click gives it a little hop. Hovering brightens the visor
glow. The cube is sized to sit inside the inner orbit, including at full turn. Under `prefers-reduced-motion` it
shows a still frame; if WebGL or the model cannot start it falls back to the vector mark. All motion stops when the
canvas is off screen or the tab is hidden.

Around it, the old radar sweep is gone. The hero now shows Hax's reading loop: the live source tokens brighten in
turn while short blue signals travel from the outer ring into Hax, with faint rings drawing inward. When the lead
is working, the feed runs faster. Underneath, the **N things need you** readout is the single Needs you control;
the duplicate "Open Needs you" button beside Talk to Hax was removed. There is no GSAP: the radar motion is CSS and
SVG keyframes, and the mascot is a Three.js frame loop.

The same cube, in flat vector form, is the `Mark` component in `hj-shell/app/v3/icons.jsx`.

Three.js is pinned at `0.187.0` in `hj-shell/package.json`; it is bundled into `client.js`, not loaded from a CDN.

## Rebuilding

```sh
blender --background --python harness/dsh/haxjobs/brand/hax3d/build_hax_mascot.py
python3 harness/dsh/haxjobs/brand/hax3d/render_preview.py
python3 harness/dsh/haxjobs/brand/hax3d/render_loop.py
node harness/dsh/haxjobs/hj-shell/build.mjs
```

The preview scripts need Pillow, numpy and ffmpeg. Blender 5.3.1 with Eevee was used for the current files. The GLB
is self-contained and the app does not need Blender at runtime.

## Model names the runtime uses

`HaxMascot` (root empty), `HaxBody`, `HaxVisor`, `HaxEye`, `HaxDotA`, `HaxDotB`, `HaxDotC`. The Blender file also
keeps the preview camera and the blue `HaxVisorSpill` area light; they are not exported to the GLB.
