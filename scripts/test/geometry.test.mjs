import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'meshoptimizer';
import { anatomyParts, chapterStructures } from '../../src/app/anatomy/anatomy-catalog.ts';

const data = await readFile(new URL('../../public/assets/anatomy/body.glb', import.meta.url));
const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
const meshes = new Map(); scene.traverse(object => { if (object.isMesh) meshes.set(object.name, object); });
const expanded=JSON.parse(await readFile(new URL('../../public/assets/anatomy/systems-manifest.json',import.meta.url),'utf8'));
const femaleReference = 'reference-female-';
const skeletalMeshes = ['skeleton', 'skeleton-lod', femaleReference + 'skeleton', femaleReference + 'skeleton-lod'];

test('every advertised anatomy component has delivered geometry and a valid focus target',()=>{
  assert.ok(Object.keys(expanded.parts).length>1800);
  const core=JSON.parse(data.subarray(20,20+data.readUInt32LE(12)).toString());
  const ids=new Set([...core.nodes.map(node=>node.name),...Object.keys(expanded.parts)]);
  for(const parts of Object.values(anatomyParts))for(const part of parts)assert.ok(ids.has(part.id),part.id+' geometry is missing');
  for (const system of Object.keys(anatomyParts)) {
    for (const part of chapterStructures(system)) assert.ok(ids.has(part.id), part.id + ' chapter geometry is missing');
  }
  for(const part of Object.values(expanded.parts)){assert.ok(part.center.every(Number.isFinite));assert.ok(part.min.every((value,index)=>value<=part.max[index]));}
});

test('bundled skeleton has no stretched knee-to-torso bridge triangles in either LOD', () => {
  for (const name of skeletalMeshes) {
    const geometry = meshes.get(name).geometry, p = geometry.getAttribute('position'), ix = geometry.index.array;
    let longest = 0;
    const edge = (a, b) => Math.hypot(p.getX(a) - p.getX(b), p.getY(a) - p.getY(b), p.getZ(a) - p.getZ(b));
    for (let i = 0; i < ix.length; i += 3) longest = Math.max(longest, edge(ix[i], ix[i+1]), edge(ix[i], ix[i+2]), edge(ix[i+1], ix[i+2]));
    assert.ok(longest < .18, `${name} contains an invalid ${longest} m edge`);
  }
});

test('lower-leg and thigh shafts do not expose long open seams', () => {
  for (const name of skeletalMeshes) {
    const { index, attributes: { position } } = meshes.get(name).geometry;
    const edges = new Map();
    for (let i = 0; i < index.count; i += 3) {
      for (let k = 0; k < 3; k++) {
        const a = index.array[i + k], b = index.array[i + (k + 1) % 3];
        const key = Math.min(a, b) * position.count + Math.max(a, b);
        if (edges.has(key)) edges.set(key, null);
        else edges.set(key, [a, b]);
      }
    }
    for (const edge of edges.values()) {
      if (!edge) continue;
      const [a, b] = edge, y1 = position.getY(a), y2 = position.getY(b);
      if (Math.min(y1, y2) > -.81 && Math.max(y1, y2) < -.12) {
        assert.ok(Math.abs(y1 - y2) < .04, `${name} has an open seam along a leg bone`);
      }
    }
  }
});

test('both delivered mannequins are closed and have neutral pelvic surfaces', () => {
  for (const sex of ['male', 'female']) {
    const geometry = meshes.get('body-' + sex).geometry, p = geometry.getAttribute('position'), ix = geometry.index.array;
    const edges = new Map();
    const add = (a,b) => { const key = a < b ? a + ',' + b : b + ',' + a; edges.set(key, (edges.get(key) ?? 0) + 1); };
    for (let i = 0; i < ix.length; i += 3) { add(ix[i],ix[i+1]); add(ix[i],ix[i+2]); add(ix[i+1],ix[i+2]); }
    assert.ok([...edges.values()].every(count => count === 2), `${sex} surface has holes or non-manifold edges`);
    let pelvicVertices = 0;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (Math.abs(x) < .045 && y > -.17 && y < -.06) { pelvicVertices++; assert.ok(z < .099, `${sex} pelvic surface protrudes beyond the neutral envelope`); }
      assert.ok(!(Math.abs(x) < .012 && y > -.24 && y < -.18 && z > 0), `${sex} has anterior geometry hanging in the neutral crotch gap`);
    }
    assert.ok(pelvicVertices > 20);
  }
});

test('both mannequin shells have a flat abdominal profile', () => {
  for (const name of ['body-male', 'body-female']) {
    const positions = meshes.get(name).geometry.getAttribute('position');
    let maximum = 0;
    for (let i = 0; i < positions.count; i++) {
      if (Math.abs(positions.getX(i)) < .10 && positions.getY(i) > .125 && positions.getY(i) < .245) {
        maximum = Math.max(maximum, positions.getZ(i));
      }
    }
    assert.ok(maximum > .10 && maximum < .142, `${name} abdomen profile is ${maximum} m`);
  }
});

test('the mannequin proportions and skeletal frames are distinct at equal displayed height', () => {
  const anteriorDepth = (name, minY, maxY, minX) => {
    const p = meshes.get('body-' + name).geometry.getAttribute('position');
    let depth = 0;
    for (let i = 0; i < p.count; i++) {
      const x = Math.abs(p.getX(i)), y = p.getY(i);
      if (x >= minX && x < .125 && y > minY && y < maxY) {
        depth = Math.max(depth, p.getZ(i));
      }
    }
    return depth;
  };
  const shoulderWidth = name => {
    const p = meshes.get('body-' + name).geometry.getAttribute('position');
    let left = Infinity, right = -Infinity;
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) > .528 && p.getY(i) < .583) {
        left = Math.min(left, p.getX(i));
        right = Math.max(right, p.getX(i));
      }
    }
    return right - left;
  };
  const maleChest = anteriorDepth('male', .375, .470, .035);
  const maleAbdomen = anteriorDepth('male', .145, .338, 0);
  const femaleChest = anteriorDepth('female', .365, .440, .035);
  assert.ok(maleChest - maleAbdomen > .018, 'the male chest should sit ahead of the abdomen in profile');
  assert.ok(femaleChest - maleChest > .025);
  assert.ok(shoulderWidth('female') < .90 * shoulderWidth('male'));
  assert.notEqual(meshes.get('skeleton').geometry.attributes.position.count,
    meshes.get(femaleReference + 'skeleton').geometry.attributes.position.count);
  const pelvis = expanded.parts['bone-hip-bonel'];
  const femalePelvis = expanded.parts[femaleReference + 'bone-hip-bonel'];
  assert.equal(femalePelvis.referenceOf, 'bone-hip-bonel');
  assert.ok(femalePelvis.max[0] - pelvis.max[0] > .012);
  for (const side of ['l', 'r']) {
    const { max: clavicle } = expanded.parts[femaleReference + 'bone-clavicle' + side];
    const { max: humerus } = expanded.parts[femaleReference + 'bone-humerus' + side];
    assert.ok(Math.abs(clavicle[1] - humerus[1]) < .04, 'the fitted clavicle should sit at the shoulder');
  }
});

test('each skeletal pose stays inside its corresponding skin', () => {
  for (const sex of ['male', 'female']) {
    const shell = meshes.get('body-' + sex).geometry;
    const surface = shell.getAttribute('position');
    const triangles = shell.index.array;
    const columns = new Map();
    const cell = value => Math.floor(value / .025);
    for (let i = 0; i < triangles.length; i += 3) {
      const [a, b, c] = [triangles[i], triangles[i + 1], triangles[i + 2]];
      const x = [surface.getX(a), surface.getX(b), surface.getX(c)];
      const y = [surface.getY(a), surface.getY(b), surface.getY(c)];
      const z = [surface.getZ(a), surface.getZ(b), surface.getZ(c)];
      const area = (x[1] - x[0]) * (y[2] - y[0]) - (y[1] - y[0]) * (x[2] - x[0]);
      if (Math.abs(area) < 1e-12) continue;
      const face = { x, y, z, area };
      for (let u = cell(Math.min(...x)); u <= cell(Math.max(...x)); u++) {
        for (let v = cell(Math.min(...y)); v <= cell(Math.max(...y)); v++) {
          const key = u + ',' + v;
          if (!columns.has(key)) columns.set(key, []);
          columns.get(key).push(face);
        }
      }
    }
    const prefix = sex === 'female' ? femaleReference : '';
    for (const name of ['skeleton', 'skeleton-lod', 'skeleton-joints']) {
      const id = prefix + name;
      const skeleton = meshes.get(id).geometry;
      const base = skeleton.getAttribute('position').array;
      assert.equal(skeleton.morphAttributes.position, undefined, 'switching bodies must preserve the assembled bones');
      let outside = 0, inspected = 0;
      for (let i = 0; i < base.length; i += 3) {
        const p = base.subarray(i, i + 3);
        const x = p[0] + 1e-7;
        const y = p[1] + 2e-7;
        const z = p[2];
        let crossings = 0;
        for (const face of columns.get(cell(x) + ',' + cell(y)) ?? []) {
          const dx = x - face.x[0], dy = y - face.y[0];
          const u = (dx * (face.y[2] - face.y[0]) - dy * (face.x[2] - face.x[0])) / face.area;
          const v = (dy * (face.x[1] - face.x[0]) - dx * (face.y[1] - face.y[0])) / face.area;
          if (u >= 0 && v >= 0 && u + v <= 1 && z < face.z[0] + u * (face.z[1] - face.z[0]) + v * (face.z[2] - face.z[0])) crossings++;
        }
        if (crossings % 2 === 0) outside++;
        inspected++;
      }
      assert.equal(outside, 0, `${sex} ${id}: ${outside} of ${inspected} vertices outside the skin`);
    }
  }
});
