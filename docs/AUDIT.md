# Visual fidelity audit — Villanova 3D Recreation

Merged from PR #8 (ranked findings + `docs/qa/audit-*` stills) and PR #9 (1280×800 SwiftShader method notes + `docs/screenshots/*`).

## Stills

| Set | Path | Notes |
| --- | --- | --- |
| #8 before | `docs/qa/audit-before/` (+ `mobile/`) | Desktop 1280×720, mobile 390×844, hour 15.15, `clean=1` |
| #8 after | `docs/qa/audit-after/` (+ `mobile/`) | After soft shadows, twin spires, hypar pavilion, pitched roofs, material/tree variety |
| #9 before | `docs/screenshots/before/` | 1280×800 SwiftShader, Pages-base static serve |
| #9 after | `docs/screenshots/after/` | After muted grass/AO, ashlar grit, multi-lobe trees, Falvey/Connelly/Mendel articulation |

This is a procedural OSM maquette, not photogrammetry.

## Method (#9)

- `npm run build`, then static serve of `dist/` at `/Villanova-3D-Recreation/` (plain `vite preview` was **not** used for #9 shots; see tooling note).
- `scripts/shoot.mjs` with `SHOT_WIDTH=1280` `SHOT_HEIGHT=800`.
- Playwright at 1280×800 for console, network, and readiness.

## Console, network, README

| Check | Result |
| --- | --- |
| App console errors (correct base) | None once JS loads. SwiftShader emits `GL_CLOSE_PATH_NV` / ReadPixels stall warnings (filtered by `shoot.mjs`). |
| Network 404s (correct base) | None. HTML, hashed JS, CSS, `data/villanova.json` all 200. |
| `vite preview` + Pages `base` | **Broken locally:** `GET /Villanova-3D-Recreation/assets/*.js` returns SPA HTML. Pages itself serves real files; use a static file server or `npm run dev` for local shots. |
| README / license | Soft-shadow wording updated with #8. License already `GPL-3.0-or-later`. |

## Ranked problems (from #8, status after merge)

### 1. Soft shadows barely read — **addressed on main (#8)**
`PCFSoftShadowMap`, tighter bias, stronger sun/hemi contrast. Soft umbras still limited under headless SwiftShader.

### 2. Flat afternoon light / weak atmosphere — **addressed on main (#8)**
ACES exposure, denser fog, richer procedural sky.

### 3. Church silhouette wrong vs public sources — **addressed on main (#8)**
Twin Gothic Revival façade towers / octagonal spires at documented height.

### 4. Too many flat membrane roofs — **addressed on main (#8)**
More pitched slate on rectangular gothic/hall footprints; L-shapes stay flat.

### 5. Materials lack subtle variation — **partially addressed; #9 continues**
#8: facade wash, cooler lawn, gravel paths, glass env / night emissive. **#9 adds:** darker ashlar/brick with joint bevel grit, membrane roof grit, stronger contact AO, further muting of neon grass blotches.

### 6. Trees are identical lollipops — **partially addressed; #9 continues**
#8: mixed ellipsoid / dual-sphere / cone canopies within instance caps. **#9 adds:** multi-lobe merged canopies, three tone materials, trunk/shrub shadow casting.

### 7. Facade openings read as trim stickers — **partially addressed**
Stronger normals/roughness and night emissive on main; limestone landmarks still need ashlar grit (#9).

### 8. Pavilion roof is a simple barrel — **addressed on main (#8)**
Hypar/saddle strips within the low-poly budget.

### 9. Ground / path seam — **partially addressed; #9 continues**
#8 path gravel; **#9** stronger wall/path contact AO and quieter mottling.

### 10. LOD / performance / load — watch on iPhone
Caps unchanged. Keep canvas textures ≤256–512, mobile pixel ratio ≤1.25, no SSAO/FXAA. Soft-PCF only.

## Landmark articulation still thin (#9 focus)

- Falvey: stepped mass + portico on main; #9 deepens cornice/base and roof mechanical bar.
- Connelly / Mendel: stock stone halls on main; #9 adds stronger cornice/base and a south porch of trim columns.

## What already works

- OSM footprints, Lancaster cross-sections, stadium bowl, law glass bar, station canopy/platform, walk collision, camera presets with framing audits.
- Twin church steeples and hypar pavilion (#8).
- Procedural masonry/asphalt/slate canvases (no purchased packs). GPL-3.0-or-later + OSM ODbL unchanged.

## Remaining after #8 + #9

Still an OSM maquette: no photogrammetry, no SSAO/FXAA (Safari budget), crowns are low-poly lobes not scans, shared bay families on secondary halls, and SwiftShader stills under-represent desktop GPU MSAA/soft-shadow quality. `vite preview` with the Pages `base` still serves HTML for JS.
