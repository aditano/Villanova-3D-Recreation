import * as THREE from 'three';
import { FAMILIES } from './textures.js';

function std(maps, opts = {}) {
  const mat = new THREE.MeshStandardMaterial({
    color: opts.color ?? 0xffffff,
    map: maps?.map ?? null,
    normalMap: maps?.normalMap ?? null,
    roughnessMap: maps?.roughnessMap ?? null,
    metalnessMap: maps?.roughnessMap ?? null,
    roughness: maps?.roughnessMap ? 1 : (opts.roughness ?? 0.86),
    metalness: maps?.roughnessMap ? 1 : (opts.metalness ?? 0.02),
    emissive: opts.emissive ?? 0x000000,
    emissiveMap: maps?.emissiveMap ?? null,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    envMapIntensity: opts.envMapIntensity ?? 0.45,
    side: opts.side ?? THREE.FrontSide,
    vertexColors: opts.vertexColors ?? false,
    polygonOffset: opts.polygonOffset ?? false,
    polygonOffsetFactor: opts.polygonOffsetFactor ?? 0,
    polygonOffsetUnits: opts.polygonOffsetUnits ?? 0,
  });
  if (mat.normalMap) mat.normalScale = new THREE.Vector2(opts.normalScale ?? 0.65, opts.normalScale ?? 0.65);
  return mat;
}

export function createMaterials(textures) {
  const families = {};
  const facadeList = [];
  for (const name of Object.keys(FAMILIES)) {
    const mat = std(textures.families[name], {
      emissive: 0xffe2b0,
      emissiveIntensity: 0.02,
      vertexColors: true,
      envMapIntensity: name === 'glass' ? 1.15 : name === 'limestone' ? 0.28 : 0.18,
      normalScale: name === 'glass' ? 0.28 : name === 'brick' ? 1.55 : 1.25,
      side: THREE.DoubleSide,
    });
    families[name] = mat;
    facadeList.push(mat);
  }

  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x143642,
    roughness: 0.12,
    metalness: 0.18,
    transmission: 0,
    clearcoat: 0.55,
    clearcoatRoughness: 0.28,
    emissive: 0xffc98a,
    emissiveIntensity: 0.02,
    envMapIntensity: 1.35,
  });
  facadeList.push(glass);

  const water = new THREE.MeshPhysicalMaterial({
    color: 0x1a5560,
    map: textures.water?.map ?? null,
    normalMap: textures.water?.normalMap ?? null,
    roughness: 0.08,
    metalness: 0.04,
    clearcoat: 0.7,
    clearcoatRoughness: 0.18,
    transparent: true,
    opacity: 0.88,
    envMapIntensity: 1.2,
  });
  if (water.normalMap) water.normalScale = new THREE.Vector2(0.55, 0.55);

  const tree = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.foliage?.map ?? null,
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.22,
  });
  const treeDark = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.foliage?.map ?? null,
    roughness: 0.9,
    metalness: 0.0,
    envMapIntensity: 0.18,
  });
  const trunk = new THREE.MeshStandardMaterial({
    color: 0x6a4a34,
    map: textures.bark?.map ?? null,
    normalMap: textures.bark?.normalMap ?? null,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.08,
  });
  if (trunk.normalMap) trunk.normalScale = new THREE.Vector2(1.1, 1.1);

  return {
    families,
    facadeList,
    glass,
    trim: std(textures.trim, { vertexColors: false, roughness: 1, metalness: 1, normalScale: 1.15, envMapIntensity: 0.22 }),
    roof: std(textures.membrane, { side: THREE.DoubleSide, envMapIntensity: 0.28, normalScale: 1.35 }),
    slate: std(textures.slate, { side: THREE.DoubleSide, envMapIntensity: 0.32, normalScale: 1.5 }),
    asphalt: std(textures.asphalt, {
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
      envMapIntensity: 0.12,
      normalScale: 1.55,
    }),
    concrete: std(textures.concrete, {
      polygonOffset: true,
      polygonOffsetFactor: -0.5,
      polygonOffsetUnits: -1,
      envMapIntensity: 0.2,
      normalScale: 1.2,
    }),
    gravel: std(textures.gravel, { envMapIntensity: 0.1, normalScale: 1.4 }),
    curb: new THREE.MeshStandardMaterial({ color: 0xd8d3c8, roughness: 0.72, metalness: 0.04, envMapIntensity: 0.18 }),
    paint: new THREE.MeshStandardMaterial({
      color: 0xf4f4f0,
      roughness: 0.48,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -4,
      envMapIntensity: 0.15,
    }),
    yellow: new THREE.MeshStandardMaterial({
      color: 0xe2c14a,
      roughness: 0.45,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -4,
      envMapIntensity: 0.12,
    }),
    steel: new THREE.MeshStandardMaterial({ color: 0xb7bcc1, roughness: 0.34, metalness: 0.78, envMapIntensity: 0.75 }),
    ballast: std(textures.gravel, { color: 0x8a8176, envMapIntensity: 0.08 }),
    water,
    field: new THREE.MeshStandardMaterial({
      map: textures.field,
      roughness: 0.84,
      metalness: 0.0,
      envMapIntensity: 0.12,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    seat: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.68, vertexColors: true, envMapIntensity: 0.2 }),
    fascia: new THREE.MeshStandardMaterial({ color: 0x10243f, roughness: 0.62, metalness: 0.12, envMapIntensity: 0.25 }),
    tree,
    treeDark,
    trunk,
    skin: new THREE.MeshStandardMaterial({ color: 0xc48b62, roughness: 0.7 }),
    spire: std(textures.trim, { envMapIntensity: 0.35, side: THREE.DoubleSide }),
    pitch: new THREE.MeshStandardMaterial({ color: 0x2c6b38, roughness: 0.88, metalness: 0.0, envMapIntensity: 0.1 }),
  };
}
