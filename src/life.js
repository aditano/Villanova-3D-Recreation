import * as THREE from 'three';
import { hash01, pointInPoly } from './geo.js';
import { SURFACE, pointLift, roadProfile } from './road-profile.js';

function densify(pts, step) {
  const out = [];
  if (!pts?.length) return out;
  out.push(pts[0]);
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.ceil(len / step));
    for (let s = 1; s <= n; s++) {
      const t = s / n;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

/** De-index, then concatenate. Box and cylinder primitives are indexed; copying only `position` drops triangles. */
export function mergeBufferGeometries(geos) {
  const parts = [];
  let count = 0;
  for (const g of geos) {
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const index = g.getIndex();
    const pos = g.getAttribute('position');
    const nrm = g.getAttribute('normal');
    const n = index ? index.count : pos.count;
    const positions = new Float32Array(n * 3);
    const normals = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const vi = index ? index.getX(i) : i;
      positions[i * 3] = pos.getX(vi);
      positions[i * 3 + 1] = pos.getY(vi);
      positions[i * 3 + 2] = pos.getZ(vi);
      normals[i * 3] = nrm.getX(vi);
      normals[i * 3 + 1] = nrm.getY(vi);
      normals[i * 3 + 2] = nrm.getZ(vi);
    }
    parts.push({ positions, normals, n });
    count += n;
    g.dispose();
  }
  const pos = new Float32Array(count * 3);
  const nrm = new Float32Array(count * 3);
  let offset = 0;
  for (const part of parts) {
    pos.set(part.positions, offset);
    nrm.set(part.normals, offset);
    offset += part.n * 3;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  return geo;
}

export function carBodyGeometry() {
  const body = new THREE.BoxGeometry(4.15, 0.72, 1.72);
  body.translate(0, 0.72, 0);
  const cabin = new THREE.BoxGeometry(2.15, 0.62, 1.52);
  cabin.translate(-0.15, 1.28, 0);
  return mergeBufferGeometries([body, cabin]);
}

export function wheelGeometry() {
  const wheels = [];
  for (const [x, z] of [
    [1.25, 0.78],
    [1.25, -0.78],
    [-1.25, 0.78],
    [-1.25, -0.78],
  ]) {
    const geo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 10);
    // Axle along local Z so the tire rolls on the local +X length axis.
    geo.rotateX(Math.PI / 2);
    geo.translate(x, 0.32, z);
    wheels.push(geo);
  }
  return mergeBufferGeometries(wheels);
}

/** Local +X is the vehicle length axis. `dirX`/`dirZ` are the travel direction in world XZ. */
export function vehicleYaw(dirX, dirZ) {
  return Math.atan2(-dirZ, dirX);
}

const COLORS = [0xf2f2f0, 0xc5c8cc, 0x8d9398, 0x1d3557, 0x6e2430, 0xd8d2c4, 0x2c2f33];

function insideBuildings(x, z, buildings) {
  for (const b of buildings) {
    if (pointInPoly(x, z, b.f)) return true;
  }
  return false;
}

function placeInstances(mesh, items) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3(1, 1, 1);
  const p = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const color = new THREE.Color();
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    p.set(it.x, it.y, it.z);
    q.setFromAxisAngle(up, it.yaw || 0);
    s.set(it.sx || 1, it.sy || 1, it.sz || 1);
    m.compose(p, q, s);
    mesh.setMatrixAt(i, m);
    if (it.color != null) {
      color.setHex(it.color);
      mesh.setColorAt(i, color);
    }
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

export function buildLife(data, yAt, materials) {
  const group = new THREE.Group();
  group.name = 'life';
  const buildings = data.buildings || [];
  const cars = [];
  const movers = [];
  let trunk = null;
  let trunkLen = 0;
  let lancasterTrunk = null;
  let lancasterScore = -Infinity;
  const coreLm =
    (data.landmarks || []).find((lm) => lm.id === 'quad') ||
    (data.landmarks || []).find((lm) => lm.id === 'church') ||
    { x: 80, z: 90 };

  for (const road of data.roads || []) {
    const profile = roadProfile(road);
    const pts = densify(road.pts, 4);
    if (pts.length < 2) continue;
    const half = profile.asphalt / 2;
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const onLancaster = /lancaster/i.test(road.n || '');
    // Lancaster is split across OSM ways — pick a long piece near the campus core, not a distant fragment.
    if (onLancaster && len > 40) {
      const mid = pts[Math.floor(pts.length / 2)];
      const dist = Math.hypot(mid[0] - coreLm.x, mid[1] - coreLm.z);
      const score = len / (1 + dist * 0.035);
      if (score > lancasterScore) {
        lancasterTrunk = { pts, half, len, source: road.pts, lifts: road.lift };
        lancasterScore = score;
      }
    }
    if ((road.cls === 'trunk' || road.cls === 'primary') && len > trunkLen) {
      trunk = { pts, half, len, source: road.pts, lifts: road.lift };
      trunkLen = len;
    }
    const arterial = profile.kind === 'arterial' || profile.kind === 'highway' || profile.kind === 'collector';
    const nearCore = Math.hypot(pts[0][0] - coreLm.x, pts[0][1] - coreLm.z) < 220;
    const spacing = onLancaster ? (nearCore ? 14 : 22) : arterial ? 46 : 16;
    let acc = arterial || onLancaster ? 8 : 3;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
      acc += seg;
      if (acc < spacing) continue;
      acc = 0;
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const sl = seg || 1;
      const dirx = dx / sl;
      const dirz = dz / sl;
      const side = i % 2 === 0 ? 1 : -1;
      const lat = arterial ? half * 0.46 * side : (half - 1.15) * side;
      const x = b[0] - dirz * lat;
      const z = b[1] + dirx * lat;
      if (insideBuildings(x, z, buildings)) continue;
      if (!arterial && !onLancaster && hash01(x, z) < 0.42) continue;
      const yaw = vehicleYaw(dirx * side, dirz * side);
      const y = yAt(x, z) + SURFACE.asphalt + pointLift(road.pts, road.lift, x, z);
      const color = COLORS[Math.floor(hash01(x + 3, z) * COLORS.length) % COLORS.length];
      if (cars.length < 640) cars.push({ x, y, z, yaw, color, sx: 0.92 + hash01(z, x) * 0.16 });
    }
  }

  trunk = lancasterTrunk || trunk;
  if (trunk) {
    const fleet = lancasterTrunk ? 12 : 7;
    for (let k = 0; k < fleet; k++) {
      const d0 = ((k + 0.5) / fleet) * trunk.len;
      movers.push({ d: d0, speed: 7 + (k % 3) * 1.6, side: k % 2 === 0 ? 1 : -1, color: COLORS[k % COLORS.length] });
    }
  }

  const reserved = cars.length;
  const total = reserved + movers.length;
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, metalness: 0.35, envMapIntensity: 0.45 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1a1c1e, roughness: 0.7, metalness: 0.15 });
  const bodyMesh = new THREE.InstancedMesh(carBodyGeometry(), bodyMat, Math.max(1, total));
  const wheelMesh = new THREE.InstancedMesh(wheelGeometry(), wheelMat, Math.max(1, total));
  bodyMesh.count = total;
  wheelMesh.count = total;
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  wheelMesh.castShadow = false;
  if (total > 0) {
    placeInstances(bodyMesh, cars.concat(movers.map(() => ({ x: 0, y: -50, z: 0, color: 0xffffff }))));
    placeInstances(wheelMesh, cars.concat(movers.map(() => ({ x: 0, y: -50, z: 0 }))));
  }
  group.add(bodyMesh);
  group.add(wheelMesh);

  const quadLm = coreLm;
  const personAt = (x, z, lift = 0) => ({
    x,
    y: yAt(x, z) + 0.9 + lift,
    z,
    yaw: hash01(z, x) * 6.2,
    sx: 0.42,
    sy: 0.9 + hash01(x, z) * 0.15,
    sz: 0.28,
  });
  const nearQuad = [];
  const elsewhere = [];
  for (const path of data.paths || []) {
    const pts = densify(path.pts, 14);
    for (let i = 1; i < pts.length; i += 2) {
      const x = pts[i][0];
      const z = pts[i][1];
      const onQuad = Math.hypot(x - quadLm.x, z - quadLm.z) < 95;
      // Keep more walkers near the lawn; thin the rest.
      if (hash01(x, z) < (onQuad ? 0.22 : 0.55)) continue;
      if (insideBuildings(x, z, buildings)) continue;
      const person = personAt(x, z, pointLift(path.pts, path.lift, x, z));
      if (onQuad) nearQuad.push(person);
      else elsewhere.push(person);
    }
  }
  // Seed the open lawn so the quad is not only path edges.
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const r = 10 + hash01(i, 11) * 32;
    const x = quadLm.x + Math.cos(a) * r;
    const z = quadLm.z + Math.sin(a) * r;
    if (insideBuildings(x, z, buildings)) continue;
    nearQuad.push(personAt(x, z));
  }
  const people = nearQuad.concat(elsewhere).slice(0, 72);
  const personGeo = new THREE.CapsuleGeometry(0.5, 1, 3, 6);
  const personMesh = new THREE.InstancedMesh(personGeo, materials.skin, Math.max(1, people.length));
  personMesh.count = people.length;
  if (people.length) placeInstances(personMesh, people);
  personMesh.castShadow = true;
  group.add(personMesh);

  const lamps = [];
  for (const road of data.roads || []) {
    const profile = roadProfile(road);
    if (profile.kind !== 'arterial' && profile.kind !== 'collector') continue;
    const pts = densify(road.pts, 8);
    let acc = 12;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
      acc += seg;
      if (acc < 36) continue;
      acc = 0;
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const sl = seg || 1;
      const side = lamps.length % 2 === 0 ? 1 : -1;
      const lat = profile.asphalt / 2 + profile.curb + 0.45;
      const x = b[0] - (dz / sl) * lat * side;
      const z = b[1] + (dx / sl) * lat * side;
      if (insideBuildings(x, z, buildings)) continue;
      if (lamps.length < 220) lamps.push({ x, y: yAt(x, z) + 4.1, z });
    }
  }
  const pole = new THREE.CylinderGeometry(0.08, 0.11, 8.2, 6);
  const lampMesh = new THREE.InstancedMesh(pole, materials.steel, Math.max(1, lamps.length));
  lampMesh.count = lamps.length;
  if (lamps.length) placeInstances(lampMesh, lamps);
  const headGeo = new THREE.BoxGeometry(0.7, 0.16, 0.28);
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xf4efe4,
    emissive: 0xffe2b4,
    emissiveIntensity: 0.08,
    roughness: 0.4,
  });
  const heads = new THREE.InstancedMesh(headGeo, headMat, Math.max(1, lamps.length));
  heads.count = lamps.length;
  if (lamps.length) {
    placeInstances(
      heads,
      lamps.map((l) => ({ x: l.x, y: l.y + 4.05, z: l.z })),
    );
  }
  group.add(lampMesh);
  group.add(heads);

  const trees = [];
  const shrubs = [];
  const pitches = data.pitches || [];
  const treeCap = 860;
  const shrubCap = 520;
  const openGround = (x, z) => {
    if (Math.abs(x) < 16 && z > -8 && z < 76) return false;
    if (insideBuildings(x, z, buildings)) return false;
    if (data.stadium?.outer && pointInPoly(x, z, data.stadium.outer)) return false;
    if (pitches.some((p) => p.f && pointInPoly(x, z, p.f))) return false;
    return true;
  };
  const pushTree = (x, z, height) => {
    if (trees.length >= treeCap || !openGround(x, z)) return;
    const groundY = yAt(x, z);
    const trunk = height * 0.4;
    const radius = height * 0.34;
    const tone = hash01(x + 1.3, z);
    trees.push({
      x,
      z,
      canopyY: groundY + trunk + radius * 0.34,
      trunkY: groundY + trunk * 0.5,
      sx: radius * (0.78 + hash01(x, z) * 0.4),
      sy: radius * (0.72 + hash01(z + 2, x) * 0.28),
      sz: radius * (0.76 + hash01(z, x) * 0.38),
      trunkH: trunk,
      trunkR: 0.85 + hash01(x + 9, z) * 0.45,
      tone: tone < 0.34 ? 0 : tone < 0.68 ? 1 : 2,
      form: Math.floor(hash01(z + 5, x) * 3),
      yaw: hash01(z, x + 4) * Math.PI,
    });
  };
  const pushShrub = (x, z) => {
    if (shrubs.length >= shrubCap || !openGround(x, z)) return;
    const s = 1.15 + hash01(x, z) * 0.95;
    shrubs.push({
      x,
      y: yAt(x, z) + s * 0.45,
      z,
      sx: s,
      sy: s * 0.62,
      sz: s * (0.85 + hash01(z, x) * 0.3),
      yaw: hash01(x + 2, z) * Math.PI,
    });
  };
  const walkSides = (pts, spacing, offset, fn) => {
    if (!pts || pts.length < 2) return;
    let cursor = spacing * 0.37;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.25) continue;
      const dx = (b[0] - a[0]) / len;
      const dz = (b[1] - a[1]) / len;
      while (cursor <= len) {
        const px = a[0] + dx * cursor;
        const pz = a[1] + dz * cursor;
        const j = (hash01(px, pz) - 0.5) * 1.4;
        const ox = -dz * (offset + j);
        const oz = dx * (offset + j);
        fn(px + ox, pz + oz, px - ox, pz - oz);
        cursor += spacing;
      }
      cursor -= len;
    }
  };
  for (const road of data.roads || []) {
    const profile = roadProfile(road);
    let spacing = 0;
    let height = 8;
    if (profile.kind === 'arterial') {
      spacing = 16;
      height = 11.5;
    } else if (profile.kind === 'collector') {
      spacing = 20;
      height = 9.5;
    } else if (profile.kind === 'street') {
      spacing = 26;
      height = 8.2;
    } else if (profile.kind === 'drive') {
      spacing = 32;
      height = 7.2;
    } else continue;
    const off = profile.asphalt / 2 + profile.curb + profile.walk + 2.6;
    walkSides(road.pts, spacing, off, (x1, z1, x2, z2) => {
      for (const [x, z] of [
        [x1, z1],
        [x2, z2],
      ]) {
        if (profile.kind === 'drive' && Math.hypot(x, z) > 420) continue;
        if (profile.kind !== 'arterial' && hash01(x + 8, z) < 0.22) continue;
        pushTree(x, z, height * (0.86 + hash01(z, x) * 0.28));
      }
    });
  }
  for (const path of data.paths || []) {
    if (shrubs.length >= shrubCap) break;
    const off = Math.max(2.4, (path.w || 1.6) * 0.5 + 1.5);
    walkSides(path.pts, 13, off, (x1, z1, x2, z2) => {
      for (const [x, z] of [
        [x1, z1],
        [x2, z2],
      ]) {
        if (Math.hypot(x, z) > 340) continue;
        if (hash01(x, z + 3) < 0.38) continue;
        if (hash01(z, x) > 0.72) pushTree(x, z, 6.5 + hash01(x, z) * 2.2);
        else pushShrub(x, z);
      }
    });
  }
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const r = 50 + hash01(i, 5) * 10;
    pushTree(quadLm.x + Math.cos(a) * r, quadLm.z + Math.sin(a) * r, 10 + hash01(i, quadLm.x) * 2.4);
  }
  const canopyForms = [
    mergeBufferGeometries([
      (() => {
        const g = new THREE.SphereGeometry(0.72, 6, 4);
        g.translate(0, 0.15, 0);
        return g;
      })(),
      (() => {
        const g = new THREE.SphereGeometry(0.48, 5, 4);
        g.translate(0.38, -0.05, 0.12);
        return g;
      })(),
      (() => {
        const g = new THREE.SphereGeometry(0.42, 5, 4);
        g.translate(-0.32, 0.02, -0.18);
        return g;
      })(),
    ]),
    mergeBufferGeometries([
      (() => {
        const g = new THREE.SphereGeometry(0.55, 6, 5);
        g.scale(1, 1.35, 1);
        return g;
      })(),
      (() => {
        const g = new THREE.SphereGeometry(0.4, 5, 4);
        g.translate(0.22, -0.28, 0.1);
        return g;
      })(),
    ]),
    mergeBufferGeometries([
      (() => {
        const g = new THREE.SphereGeometry(0.7, 6, 4);
        g.scale(1.15, 0.72, 1.1);
        return g;
      })(),
      (() => {
        const g = new THREE.SphereGeometry(0.36, 5, 4);
        g.translate(0.45, 0.08, -0.2);
        return g;
      })(),
      (() => {
        const g = new THREE.SphereGeometry(0.34, 5, 4);
        g.translate(-0.4, 0.05, 0.22);
        return g;
      })(),
    ]),
  ];
  const canopyMats = [
    materials.tree,
    materials.treeMid || materials.treeOlive || materials.tree,
    materials.treeDark,
  ];
  for (let form = 0; form < canopyForms.length; form++) {
    for (let tone = 0; tone < canopyMats.length; tone++) {
      const list = trees.filter((t) => t.form === form && t.tone === tone);
      if (!list.length) continue;
      const mesh = new THREE.InstancedMesh(canopyForms[form], canopyMats[tone], list.length);
      placeInstances(
        mesh,
        list.map((t) => ({ x: t.x, y: t.canopyY, z: t.z, yaw: t.yaw, sx: t.sx, sy: t.sy, sz: t.sz })),
      );
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  }
  const trunkGeo = new THREE.CylinderGeometry(0.2, 0.32, 1, 6);
  const trunks = new THREE.InstancedMesh(trunkGeo, materials.trunk, Math.max(1, trees.length));
  trunks.count = trees.length;
  if (trees.length) {
    placeInstances(
      trunks,
      trees.map((t) => ({ x: t.x, y: t.trunkY, z: t.z, sx: t.trunkR, sy: t.trunkH, sz: t.trunkR })),
    );
  }
  trunks.castShadow = true;
  trunks.receiveShadow = true;
  group.add(trunks);
  const shrubGeo = mergeBufferGeometries([
    (() => {
      const g = new THREE.SphereGeometry(0.7, 5, 4);
      g.scale(1.1, 0.7, 1);
      return g;
    })(),
    (() => {
      const g = new THREE.SphereGeometry(0.42, 5, 3);
      g.translate(0.35, -0.05, 0.1);
      return g;
    })(),
  ]);
  const shrubMesh = new THREE.InstancedMesh(shrubGeo, materials.treeDark, Math.max(1, shrubs.length));
  shrubMesh.count = shrubs.length;
  if (shrubs.length) placeInstances(shrubMesh, shrubs);
  shrubMesh.castShadow = true;
  shrubMesh.receiveShadow = true;
  group.add(shrubMesh);

  const dummy = new THREE.Object3D();
  function pointAlong(pts, dist) {
    let left = dist;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const seg = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-4;
      if (left <= seg) {
        const t = left / seg;
        return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, dx: (b[0] - a[0]) / seg, dz: (b[1] - a[1]) / seg };
      }
      left -= seg;
    }
    const b = pts[pts.length - 1];
    const a = pts[pts.length - 2];
    const seg = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return { x: b[0], z: b[1], dx: (b[0] - a[0]) / seg, dz: (b[1] - a[1]) / seg };
  }

  function syncCar(index, item) {
    dummy.position.set(item.x, item.y, item.z);
    dummy.rotation.set(0, item.yaw, 0);
    dummy.scale.set(item.sx || 1, 1, 1);
    dummy.updateMatrix();
    bodyMesh.setMatrixAt(index, dummy.matrix);
    wheelMesh.setMatrixAt(index, dummy.matrix);
    if (item.color != null) {
      bodyMesh.setColorAt(index, new THREE.Color(item.color));
    }
  }

  cars.forEach((car, i) => syncCar(i, car));
  bodyMesh.instanceMatrix.needsUpdate = true;
  wheelMesh.instanceMatrix.needsUpdate = true;
  if (bodyMesh.instanceColor) bodyMesh.instanceColor.needsUpdate = true;

  return {
    group,
    update(dt, night) {
      headMat.emissiveIntensity = 0.05 + night * 1.35;
      if (!trunk || !movers.length) return;
      movers.forEach((mv, k) => {
        mv.d = (mv.d + dt * mv.speed) % trunk.len;
        const p = pointAlong(trunk.pts, mv.d);
        const lat = trunk.half * 0.42 * mv.side;
        const x = p.x - p.dz * lat;
        const z = p.z + p.dx * lat;
        const yaw = vehicleYaw(p.dx * mv.side, p.dz * mv.side);
        syncCar(reserved + k, {
          x,
          y: yAt(x, z) + SURFACE.asphalt + pointLift(trunk.source, trunk.lifts, x, z),
          z,
          yaw,
          color: mv.color,
          sx: 1,
        });
      });
      bodyMesh.instanceMatrix.needsUpdate = true;
      wheelMesh.instanceMatrix.needsUpdate = true;
      if (bodyMesh.instanceColor) bodyMesh.instanceColor.needsUpdate = true;
    },
  };
}
