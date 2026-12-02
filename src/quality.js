/**
 * Visual quality tiers for mobile Safari and laptop targets.
 * Override with ?quality=low|med|high (aliases: medium, mobile, desktop).
 */

export const TIERS = {
  low: {
    id: 'low',
    pixelRatio: 1,
    maxPixelRatio: 1.15,
    // Composer FXAA replaces MSAA; keep the default framebuffer cheap on phones.
    antialias: false,
    shadowEnabled: true,
    shadowMapSize: 1024,
    softShadows: false,
    shadowRadius: 1.5,
    treeCap: 420,
    shrubCap: 260,
    tuftCap: 1600,
    tuftStep: 3.4,
    lampCap: 120,
    anisotropy: 2,
    fogDensity: 0.00016,
    exposure: 1.02,
    fxaa: true,
  },
  med: {
    id: 'med',
    pixelRatio: 1.5,
    maxPixelRatio: 1.75,
    antialias: true,
    shadowEnabled: true,
    shadowMapSize: 2048,
    softShadows: true,
    shadowRadius: 3.2,
    treeCap: 860,
    shrubCap: 520,
    tuftCap: 3800,
    tuftStep: 2.55,
    lampCap: 220,
    anisotropy: 8,
    fogDensity: 0.00014,
    exposure: 1.06,
    // Native MSAA; EffectComposer would discard it.
    fxaa: false,
  },
  high: {
    id: 'high',
    pixelRatio: 1.75,
    maxPixelRatio: 2,
    antialias: false,
    shadowEnabled: true,
    shadowMapSize: 3072,
    softShadows: true,
    shadowRadius: 4,
    treeCap: 1100,
    shrubCap: 680,
    tuftCap: 5200,
    tuftStep: 2.15,
    lampCap: 280,
    anisotropy: 12,
    fogDensity: 0.00012,
    exposure: 1.08,
    fxaa: true,
  },
};

function coarsePointer() {
  try {
    return typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
  } catch {
    return false;
  }
}

function saveData() {
  try {
    return typeof navigator !== 'undefined' && !!(navigator.connection && navigator.connection.saveData);
  } catch {
    return false;
  }
}

function hardwareHint() {
  if (typeof navigator === 'undefined') return { cores: 4, mem: 4 };
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || 4;
  return { cores, mem };
}

export function detectQuality(search = typeof location !== 'undefined' ? location.search : '') {
  const params = new URLSearchParams(search);
  const raw = (params.get('quality') || params.get('q') || '').toLowerCase();
  if (raw === 'low' || raw === 'mobile') return { ...TIERS.low };
  if (raw === 'med' || raw === 'medium' || raw === 'desktop') return { ...TIERS.med };
  if (raw === 'high' || raw === 'ultra') return { ...TIERS.high };

  // Node / headless scripts: no DOM — stay on the laptop default.
  if (typeof window === 'undefined') return { ...TIERS.med };

  const width = window.innerWidth || 1200;
  const { cores, mem } = hardwareHint();
  if (width < 800 || coarsePointer() || saveData() || cores <= 4 || mem <= 2) {
    return { ...TIERS.low };
  }
  if (cores >= 8 && mem >= 8 && width >= 1400) return { ...TIERS.high };
  return { ...TIERS.med };
}

export function applyAnisotropy(textures, value) {
  const visit = (tex) => {
    if (!tex || typeof tex !== 'object') return;
    if (tex.isTexture) {
      tex.anisotropy = value;
      tex.needsUpdate = true;
      return;
    }
    for (const child of Object.values(tex)) visit(child);
  };
  visit(textures);
}
