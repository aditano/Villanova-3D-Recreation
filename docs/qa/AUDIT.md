# Visual fidelity audit

Stills: `docs/qa/before-fidelity/` (pre-change) and `docs/qa/after-fidelity/` (this pass). Captured at 1280×720, `clean=1`, hour 15.15, quality `high` for after frames.

## What looked weak (before)

| Area | Notes |
| --- | --- |
| **Materials / textures** | Facades were MeshStandard with low env response; roofs read as flat dark slabs; gravel paths were a tiny noisy tile; water was a single flat blue plate. |
| **Lighting / shadows** | Afternoon sun existed, but fill was cool and flat; no ground bounce; PCF (not soft) shadows; contact at walls relied only on a modest wear-map AO. |
| **Sky / fog** | Pale gradient + light clouds worked for aerial, but the sun disk was tiny and horizon dust was weak; fog was thin so the extract still looked like a model on a table. |
| **Ground / vegetation** | Lawn albedo was neon-green; grass cards were one tint; trees were single spheres in two colors — readable at distance, toy-like at walk. |
| **Building massing / roofs** | Landmarks (church, Falvey step-back, pavilion barrel, stadium bowl) were already distinctive. Secondary halls shared families; many rectangular halls stayed flat-roofed. |
| **Landmark accuracy** | Church south elevation and Falvey portico read correctly in presets. Stadium bowl and Lancaster curb section were OK. Main Line streets are OSM centerlines with procedural cross-sections, not surveyed curb lines. |
| **Aliasing** | MSAA on by default; thin lamp posts, lane paint, and roof ridges still stairstepped on SwiftShader / lower DPR. |
| **Performance** | Fine on a laptop. No quality gate — phones paid for 1.25–1.75 DPR, 2k shadows, and full tree/tuft counts. |

## What this pass changed

- Soft shadows + ground bounce light; richer PMREM env; stronger baked wall-contact AO; ACES exposure tuned per tier.
- Multi-lobe icosahedron canopies, bark/foliage canvases, instance tint variety; calmer grass albedo and tinted tufts.
- Slate/membrane and gravel detail; water with ripple normals; glass/water as MeshPhysicalMaterial; slightly stronger facade vertical shading; more pitched roofs on compact halls.
- FXAA on `low`/`high` (composer path); native MSAA on `med`.
- `?quality=low|med|high` with mobile-first defaults (lower DPR, 1k shadows, fewer trees/tufts).

## Still short of a game engine

No SSAO pass, no photogrammetry, no unique carved stone. Trees remain instanced lobes. OSM heights stay sparse outside named halls.
