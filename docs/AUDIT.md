# Visual & performance audit

**Target:** [https://aditano.github.io/Villanova-3D-Recreation/](https://aditano.github.io/Villanova-3D-Recreation/)  
**Audited:** 2026-12-02  
**Method:** Playwright Chromium headless with ANGLE/SwiftShader (`--use-gl=angle --use-angle=swiftshader`). Desktop **1280×800**, mobile **390×844**. Screenshots via CDP `Page.captureScreenshot` (Playwright’s built-in screenshot timed out on the WebGL canvas). Stills: `docs/screenshots/before/`.

## Summary

The live maquette boots cleanly (no page errors, no serious console errors), matches README claims for camera presets and GPL/ODbL licensing, and keeps a modest JS+JSON footprint (~0.9 MiB transferred). Visual fidelity is already above a flat extrusion, but aerial depth, soft contact shadows, grass tiling, and tree/landmark differentiation still read thin—especially under software GL. Mobile needs a clearer quality tier so Safari stays smooth.

## Load & console

| Viewport | Time to `body[data-ready=1]` | Console errors | Page errors |
| --- | --- | ---: | --- |
| Desktop 1280×800 | ~7.3 s (cold) | none (serious) | none |
| Mobile 390×844 | ~2.0 s (warm cache) | none (serious) | none |

Layers HUD on ready: `142 buildings · 378 roads · 286 paths · 5 tagged heights`.

Ignored noise patterns (filtered): favicon 404s, `GL_CLOSE_PATH_NV`, `THREE.WebGLShadowMap` capability warnings under SwiftShader.

## Bundle size

Production build (`npm run build`) on this checkout:

| Asset | Size |
| --- | ---: |
| `dist/assets/index-*.js` | **608 KB** (165 KB gzip) |
| `dist/assets/index-*.css` | **4.2 KB** (1.6 KB gzip) |
| `public/data/villanova.json` | **316 KB** |
| Live transfer (JS+CSS+JSON+HTML) | **~939 KB** |

Acceptable for a campus WebGL scene. The campus JSON dominates data weight; Three.js dominates JS.

## Frame-rate proxy (SwiftShader)

Not a device FPS number—software GL underplays real iPhone/desktop GPUs.

| Viewport | Avg rAF FPS (2.5 s) | Min | Max |
| --- | ---: | ---: | ---: |
| Desktop | ~32 | ~0.7 (startup hitch) | ~63 |
| Mobile | ~22 | ~0.5 | ~61 |

Implication: keep draw calls low (instancing already used for windows, cars, people, trees). Prefer a **low-quality path** on narrow viewports (shadow map 1024, fewer grass cards/trees, hard PCF) rather than raising pixel ratio.

## Screenshots (before)

Desktop (`docs/screenshots/before/desktop-*.png` and short names):

| View | File | Notes |
| --- | --- | --- |
| Aerial | `desktop-aerial.png` | Pale sky, mottled lawn, roads, halls; distant hills sharp—fog reads weak; grass UV tiling visible |
| Quad | `desktop-quad.png` | Church spire across open lawn; trees as simple spheres |
| Church | `desktop-church.png` | Nave, buttresses, spire, south rose present; stone reads bright/flat |
| Stadium | `desktop-stadium.png` | Bowl / field readable |
| Library | `desktop-library.png` | Falvey portico + stepback |
| Pavilion | `desktop-pavilion.png` | Barrel roof mass |
| Station | `desktop-station.png` | Platform / ballast context |
| Lancaster | `desktop-lancaster.png` | Avenue, cars, verge trees |
| Walk | `desktop-walk.png` | Eye-height lawn + path |

Mobile samples: `mobile-aerial.png`, `mobile-church.png`, `mobile-library.png`, `mobile-walk.png`.

## README accuracy

| Check | Result |
| --- | --- |
| GPL-3.0-or-later in package + README | PASS |
| `npm run dev` / `npm run build` documented | PASS |
| GitHub Pages URL | PASS |
| `public/data/villanova.json` path | PASS |
| OSM ODbL attribution | PASS |
| Admits no SSAO / not photogrammetry | PASS |
| Camera presets list | PASS |
| ACESFilmic + sRGB in `src/main.js` | PASS |
| Hemisphere light | PASS |
| Antialias: true | PASS |
| Mobile pixel-ratio / shadow-map clamp | PASS (partial) |
| Soft shadows | **PARTIAL** — `PCFShadowMap` + `shadow.radius`; Three.js soft radius needs **`PCFSoftShadowMap`** |

Claimed afternoon sun, fill light, pale horizon/clouds, and landmark massing match the source. Height rules for untagged halls match `src/height-rules.js`. Only **5** OSM-tagged heights in the extract—authored defaults carry most halls (as README states).

## Visual fidelity findings

1. **Lighting / shadows.** Directional + hemisphere + fill exist, but soft contact is weak. Soft-shadow radius is ineffective on `PCFShadowMap`. Aerial views need stronger atmospheric fog so the model does not sit on a hard sky plate.
2. **Sky / fog.** Procedural sky + `FogExp2(0.00013)` are present; density is too low for 600 m+ aerial shots.
3. **Materials.** Brick/stone/slate/asphalt are procedural canvases (good license posture). Grass albedo tiles at walk/aerial scale. Glass could take more env intensity; roofs need slightly more slate variation.
4. **Building detail from OSM.** Extract stores `h`/`hs`/`fam`/`kind`, not `roof:shape`. Roof forms must stay rule-based (`MASSING` + footprint heuristics). Landmark kinds for Church, Falvey, Pavilion, Law, Station are special-cased; Mendel/Tolentine use hall/gothic stock.
5. **Landmark accuracy.** Church spire tip uses OSM height ~30 m with authored nave 16.5 m (documented). Pavilion overrides OSM 13.9 m shed tag to 24 m (documented). No invented street facts beyond OSM + height-rules table.
6. **Trees / vegetation.** Instanced sphere canopies + cylinders; readable at aerial, toy-like at walk. Cap ~860 trees / ~520 shrubs.
7. **AO.** No SSAO (correctly disclosed). Ground wear mask darkens wall contact; cornices/reveals add local shade. Still short of game-engine AO.
8. **Antialiasing.** MSAA via `antialias: true`; jagged roof edges remain under SwiftShader / low sample counts. Desktop can raise pixel ratio slightly; mobile must not.

## Asset licenses

| Asset | License |
| --- | --- |
| Original source + procedural textures | GPL-3.0-or-later |
| `public/data/villanova.json` | © OpenStreetMap contributors, ODbL |
| Elevation (Terrarium / USGS 3DEP via AWS) | Source terms (see README) |
| Three.js | MIT |
| No purchased texture packs / paid models | Confirmed (procedural canvases only) |

## Recommended improvements (this PR)

1. Quality tiers (desktop vs narrow/mobile): soft shadows, map size, tree/tuft budgets, pixel ratio.
2. Stronger afternoon sun framing, hemisphere/fill balance, tone-map exposure, denser fog.
3. Grass UV / mottling + contact AO; richer slate/glass/path response.
4. Multi-lobe instanced canopies; denser quad vegetation without blowing draw calls.
5. Gothic stock for Tolentine/Mendel-class halls; keep authored heights only where OSM is absent or implausible.
6. Keep GPL-3.0-or-later; log any new procedural asset as original GPL material.

## After this PR

Stills from the improved build (local production serve under the Pages base path): `docs/screenshots/after/`.

| Change | What to look for |
| --- | --- |
| Soft shadows + bounce fill | Contact under trees/halls on real GPUs; SwiftShader stills may under-show maps |
| Stronger fog / cooler zenith | Aerial horizon softens vs before |
| Grass UV / AO | Less grid tiling; darker wall feet |
| Multi-lobe canopies | Crown clusters instead of single spheres |
| Gothic Mendel / Tolentine | Slate pitched roofs on simple rectangular footprints |
| Low quality tier | Narrow viewport uses fewer instances and hard PCF |

## Verification

- `npm test` — exit 0
- `npm run build` — exit 0 (~612 KB JS)
- Before/after stills under `docs/screenshots/`
- License remains **GPL-3.0-or-later**; no paid assets added (procedural canvases only)
