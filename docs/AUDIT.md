# Visual fidelity audit — Villanova 3D Recreation

Stills: `docs/qa/audit-before/` (desktop 1280×720) and `docs/qa/audit-before/mobile/` (390×844). Captured from the live Vite build at hour 15.15 with `clean=1`. This is a procedural OSM maquette, not photogrammetry; ranking is about what hurts the read of campus first.

## Ranked problems

### 1. Soft shadows barely read (impact: critical)
Shadow maps are enabled, but `PCFShadowMap` ignores `shadow.radius`, so the intended soft penumbra never applies. Aerial and church stills look floating: hard or missing contact under halls and trees. Mobile (1024 map) is worse. Fix: `PCFSoftShadowMap`, tighter bias, and a shadow frustum that follows the framed landmark.

### 2. Flat afternoon light / weak atmosphere (impact: high)
Hemisphere + fill wash the scene. Exposure sits around 1.08 with little contrast between sunlit stone and north faces. Exponential fog density (`0.00013`) is too thin for a ~1 km extract, so aerial depth collapses into one green plane. Sky clouds are faint. Fix: stronger sun/hemi balance, ACES exposure, denser fog tied to horizon color, richer procedural sky.

### 3. Church silhouette is wrong vs public sources (impact: high)
Public references describe **twin** Gothic Revival spires (~137 ft / 42 m), limestone, and a two-tower façade (Wikipedia; parish history: Downingtown limestone). The maquette draws a **single central** spire (~34 m tip). That is the university’s symbol; a one-spire church fails the landmark test even when the nave massing is otherwise fine. Fix: twin façade towers and octagonal spires at documented height; keep limestone family. Do not invent other ornament.

### 4. Too many flat membrane roofs (impact: high)
Only simple rectangular houses/dorms/gothic blocks get hip/gable slate. Most halls stay dark flat lids. From aerial and stadium angles the campus reads as extrusion boxes. Fix: extend pitched slate to more gothic/hall footprints that stay rectangular enough; keep L-shapes flat so gables do not float.

### 5. Materials lack subtle variation (impact: medium–high)
Brick/stone families share one canvas per family. Vertex shade helps a little, but aerial stills show repetitive ashlar and neon lawn. Grass albedo is bright and tiled; path dirt is a soft wear channel without gravel grain. Glass is opaque dark boxes with weak env response. Fix: PBR-ish variance in facade wash, cooler/drier lawn, gravel path detail, slightly stronger glass env and night emissive.

### 6. Trees are identical lollipops (impact: medium)
Instanced spheres + cylinders in two greens. No crown shape variety, no trunk lean, sparse along paths. Walk and Lancaster stills need broader, darker, and conical crowns so vegetation is not one mesh. Fix: mixed canopy shapes (ellipsoid, dual sphere, cone) and trunk/color variance within the existing instance caps.

### 7. Facade openings read as trim stickers at distance (impact: medium)
Near views have modelled sills/jambs; far views lose depth because glass does not catch light and masonry normals are mild. No heavy photo textures (mobile Safari). Fix: stronger normal/roughness contrast, slight emissive map for night, keep geometry openings (no painted window grid).

### 8. Pavilion roof is a simple barrel (impact: medium)
Wikipedia notes a hyperbolic-paraboloid-like exterior. Current strips are a sine barrel. Fix: saddle hypar strips within the same low-poly budget so the silhouette matches public descriptions without a heavy mesh.

### 9. Ground / path seam and stadium lip (impact: medium–low)
Wear map AO grounds walls, but path edges stay soft and asphalt/lawn meetings look painted. Stadium fascia is thick but seats are large treads. Acceptable for a maquette; improve path gravel and curb contact only where cheap.

### 10. LOD / performance / load (impact: low for desktop, watch on iPhone)
No distance LOD; everything draws. Caps already limit trees (~860), shrubs (~520), grass cards (~3800), windows. Keep canvas textures ≤256–512, mobile pixel ratio ≤1.25, shadow maps 1024 on narrow viewports. Avoid new asset packs. Load time is dominated by `villanova.json` + procedural canvas work at boot — keep that path.

## What already works
- OSM footprints, Lancaster cross-sections, stadium bowl, Falvey portico/step-back, law glass bar, station canopy/platform, walk collision, camera presets with framing audits.
- Procedural masonry/asphalt/slate canvases (no purchased packs). GPL-3.0-or-later + OSM ODbL unchanged.

## Plan for this branch
1. Soft shadows, lighting, tone mapping, sky/fog.
2. Twin-spire church + pavilion hypar silhouette from public references only.
3. More pitched roofs; material/grass/path variance; tree variety.
4. Re-shoot stills; `npm test` + `npm run build`; keep mobile Safari constraints.

## After stills
`docs/qa/audit-after/` and `docs/qa/audit-after/mobile/` — same presets after the lighting, landmark, material, and vegetation commits. Twin church steeples and denser fog/sky should read in church/walk frames; soft shadows remain limited under headless SwiftShader but use `PCFSoftShadowMap` in real browsers.
