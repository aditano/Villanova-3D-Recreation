/**
 * Runtime quality tier for mobile Safari / narrow viewports.
 * Keep draw-call and shadow cost down without changing campus data.
 */

export function detectQuality(width = typeof window !== 'undefined' ? window.innerWidth : 1280) {
  const narrow = width < 800;
  const coarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)')?.matches;
  const saveData = typeof navigator !== 'undefined' && !!navigator.connection?.saveData;
  const low = narrow || saveData;
  return {
    id: low ? 'low' : 'high',
    low,
    narrow,
    coarse,
    /** Max device pixel ratio. */
    pixelRatio: low ? 1.15 : Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 1.85),
    antialias: !low,
    softShadows: !low,
    shadowMapSize: low ? 1024 : 2048,
    shadowRadius: low ? 1.5 : 4.2,
    treeCap: low ? 420 : 860,
    shrubCap: low ? 220 : 520,
    tuftCap: low ? 1600 : 3800,
    canopySegments: low ? 5 : 8,
    fogDensity: low ? 0.00022 : 0.00028,
    toneExposure: low ? 1.02 : 1.05,
  };
}
