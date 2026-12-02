/**
 * Quality tier detection and canopy variety used by the fidelity pass.
 */
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { canopyGeometry } from '../src/life.js';
import { TIERS, detectQuality } from '../src/quality.js';

assert.equal(detectQuality('?quality=low').id, 'low');
assert.equal(detectQuality('?q=mobile').id, 'low');
assert.equal(detectQuality('?quality=med').id, 'med');
assert.equal(detectQuality('?quality=medium').id, 'med');
assert.equal(detectQuality('?quality=high').id, 'high');
assert.equal(detectQuality('?quality=ultra').id, 'high');

assert.ok(TIERS.low.shadowMapSize <= TIERS.med.shadowMapSize);
assert.ok(TIERS.med.treeCap <= TIERS.high.treeCap);
assert.ok(TIERS.low.tuftCap < TIERS.med.tuftCap);
assert.equal(TIERS.low.fxaa, true);
assert.equal(TIERS.med.fxaa, false);
assert.equal(TIERS.high.fxaa, true);
assert.ok(TIERS.low.maxPixelRatio <= TIERS.med.maxPixelRatio);

const auto = detectQuality('');
assert.ok(TIERS[auto.id], `auto tier ${auto.id}`);

const canopy = canopyGeometry();
assert.ok(canopy.getAttribute('position').count > 20, 'multi-lobe canopy has vertices');
assert.ok(canopy.getAttribute('normal'), 'canopy normals');
const box = new THREE.Box3().setFromBufferAttribute(canopy.getAttribute('position'));
const size = new THREE.Vector3();
box.getSize(size);
assert.ok(size.x > 1.2 && size.y > 1.0 && size.z > 1.2, `canopy span ${size.x.toFixed(2)}`);

console.log('quality + canopy ok');
