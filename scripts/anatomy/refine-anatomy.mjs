import { readFile, writeFile } from 'node:fs/promises';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Box3, BufferGeometry, Float32BufferAttribute } from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';
import { removeBridgeFaces, repairSmallHoles, splitSurfaceFans, isClosedSurface } from './body-surface.mjs';
import { withTissueColors } from './tissue-colors.mjs';

await MeshoptSimplifier.ready;
const source = await readFile('.anatomy/build/body-uncompressed.glb');
const jsonLength = source.readUInt32LE(12);
const input = JSON.parse(source.subarray(20, 20 + jsonLength).toString());
const binary = source.subarray(28 + jsonLength);
const manifest = JSON.parse(await readFile('public/assets/anatomy/manifest.json', 'utf8'));
manifest.parts = {};
const output = { asset: { ...input.asset, generator: 'BioStream anatomy preparation', copyright: 'Z-Anatomy skeleton, CC BY-SA 4.0; Human Reference Atlas / HuBMAP organs and adapted mannequin surfaces, CC BY 4.0; BodyParts3D aorta © DBCLS, CC BY 4.0. Adapted combined asset: CC BY-SA 4.0. See CREDITS.txt.' }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], accessors: [], bufferViews: [], buffers: [] };
const chunks = [];
let offset = 0;
const budgets = { brain: 30000, heart: 14000, 'left-ventricle': 5000, 'right-ventricle': 5000, aorta: 5000, liver: 14000, pancreas: 4000, 'left-kidney': 1800, 'right-kidney': 1800, 'left-lung': 5000, 'right-lung': 5000 };

function emitAccessor(values, count, type, componentType, target, bounds) {
  const data = Buffer.from(values.buffer, values.byteOffset, values.byteLength);
  const view = output.bufferViews.length;
  output.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: data.length, target });
  chunks.push(data); offset += data.length;
  output.accessors.push({ bufferView: view, count, type, componentType, ...(bounds ? { min: bounds.min, max: bounds.max } : {}) });
  return output.accessors.length - 1;
}

function simplify(positions, indices, target, error = 0.00035) {
  if (indices.length <= target * 3) return indices;
  return MeshoptSimplifier.simplify(indices, positions, 3, target * 3, error, ['ErrorAbsolute', 'LockBorder'])[0];
}

function emit(name, system, positions, indices, metadata = {}, makeLod = true, colors) {
  if (system === 'skeletal') indices = removeBridgeFaces(positions, indices);
  if (system === 'surface') ({ positions, indices } = splitSurfaceFans(positions, indices));
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const index of indices) for(let k=0;k<3;k++){const value=positions[index*3+k];min[k]=Math.min(min[k],value);max[k]=Math.max(max[k],value);}
  const p = emitAccessor(positions, positions.length / 3, 'VEC3', 5126, 34962, { min, max });
  const ix = emitAccessor(indices, indices.length, 'SCALAR', 5125, 34963);
  const mesh = output.meshes.length;
  const attributes = { POSITION: p };
  if (colors) attributes.COLOR_0 = emitAccessor(colors, colors.length / 3, 'VEC3', 5126, 34962);
  output.meshes.push({ name, primitives: [{ attributes, indices: ix }] });
  output.nodes.push({ name, mesh, extras: { system, anatomyId: metadata.displayOf ?? name, ...(metadata.displayOf ? { displayOf: metadata.displayOf } : {}) } }); output.scenes[0].nodes.push(mesh);
  manifest.parts[name] = { system, min, max, center: min.map((v, i) => (v + max[i]) / 2), triangles: indices.length / 3, ...metadata };
  console.log(name, indices.length / 3, 'triangles');
  const targets = { skeleton: 85000, 'skeleton-joints': 7000, brain: 30000, heart: 10000, 'left-lung': 5000, 'right-lung': 5000 };
  const target = targets[name] ?? 4000;
  if (makeLod && indices.length / 3 > target * 1.5) {
    const low = simplify(positions, indices, target, name === 'brain' ? 0.0015 : 0.0009);
    emit(name + '-lod', system, positions, low, { ...metadata, displayOf: name }, false, colors);
  }
}

for (const node of input.nodes) {
  if (node.name !== 'aorta') continue;
  const primitive = input.meshes[node.mesh].primitives[0];
  const pa = input.accessors[primitive.attributes.POSITION], ia = input.accessors[primitive.indices];
  const pv = input.bufferViews[pa.bufferView], iv = input.bufferViews[ia.bufferView];
  const positions = new Float32Array(binary.buffer, binary.byteOffset + pv.byteOffset, pa.count * 3);
  const indices = new Uint32Array(binary.buffer, binary.byteOffset + iv.byteOffset, ia.count);
  emit(node.name, node.extras.system, positions, simplify(positions, indices, budgets[node.name] ?? indices.length / 3), { source: 'BodyParts3D', license: 'CC BY 4.0' });
}

// HRA models already share a registered, metre-based reference coordinate frame.
// Keep the source transforms and named anatomy rather than reshaping organs.
for (const [file, system, base] of [
  ['VH_M_Heart', 'cardio', 'heart'], ['VH_M_Kidney_L', 'hydration', 'left-kidney'],
  ['VH_M_Kidney_R', 'hydration', 'right-kidney'], ['VH_M_Liver', 'metabolic', 'liver'],
  ['VH_M_Lung', 'respiratory', 'lung'], ['VH_M_Pancreas', 'metabolic', 'pancreas'],
  ['Allen_M_Brain', 'neural', 'brain'], ['VH_M_Spinal_Cord', 'neural', 'spinal-cord'],
]) {
  const data = await readFile(`.anatomy/sources/${file}.glb`);
  const group = (await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '')).scene;
  group.updateMatrixWorld(true);
  const groups = new Map();
  group.traverse(object => {
    if (!object.isMesh) return;
    let key = base;
    const name = object.name.toLowerCase();
    if (base === 'heart') key = name.includes('left_ventricle') ? 'left-ventricle' : name.includes('right_ventricle') ? 'right-ventricle' : /valve|papillary|septum/.test(name) ? 'heart-internals' : 'heart';
    if (base.endsWith('kidney')) key += name.includes('capsule') ? '' : /cortex|column|hilum/.test(name) ? '-cortex' : '-medulla';
    if (base === 'liver' && !name.includes('capsule')) key = 'liver-segments';
    if (base === 'lung') { const box = new Box3().setFromObject(object); key = box.min.x + box.max.x > 0 ? 'left-lung' : 'right-lung'; }
    const geometry = new BufferGeometry(); geometry.setAttribute('position', object.geometry.getAttribute('position').clone());
    if (object.geometry.index) geometry.setIndex(object.geometry.index.clone());
    geometry.applyMatrix4(object.matrixWorld);
    withTissueColors(geometry, object, system, true);
    const welded = mergeVertices(geometry, 0.000001);
    geometry.dispose();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ name: object.name, geometry: welded });
    if (base === 'heart' && name.includes('septum')) {
      groups.set('heart-septum', [{ name: object.name, geometry: welded.clone() }]);
    }
  });
  for (const [key, parts] of groups) {
    const positions = [], indices = [], structures = [], colors = [];
    for (const part of parts) {
      const array = part.geometry.getAttribute('position').array;
      const original = new Uint32Array(part.geometry.index.array);
      const target = Math.max(150, Math.floor(original.length / 3 * 0.6));
      const exterior = ['heart', 'left-kidney', 'right-kidney', 'liver', 'pancreas'].includes(key);
      const repaired = exterior ? repairSmallHoles(array, original, .001) : original;
      const reduced = simplify(array, repaired, target, 0.0002);
      const offset = positions.length / 3;
      for (const value of array) positions.push(value);
      for (const color of part.geometry.getAttribute('color').array) colors.push(color);
      for (const index of reduced) indices.push(index + offset);
      structures.push(part.name);
      part.geometry.dispose();
    }
    emit(key, system, new Float32Array(positions), new Uint32Array(indices), { source: 'Human Reference Atlas / HuBMAP', sourceFile: file + '.glb', license: 'CC BY 4.0', structures: structures.length, structureNames: structures }, true, new Float32Array(colors));
  }
}

const loaded = [];
for (const file of ['SkeletalSystem100', 'Joints100']) {
  const data = await readFile(`.anatomy/sources/${file}.fbx`);
  const group = new FBXLoader().parse(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
  group.updateMatrixWorld(true);
  const meshes = [];
  group.traverse(object => {
    if (!object.isMesh) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    const names = materials.map(material => material.name);
    const selected = file === 'SkeletalSystem100'
      ? names.some(name => /^(Bone|Teeth|Dentine|Suture)/i.test(name))
      : names.some(name => /^Cartilage/i.test(name));
    if (!selected || names.some(name => /^(Origin|End-)/i.test(name)) || /labyrinth|cochlea|vestibul|semicircular|inner_ear/i.test(object.name)) return;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', object.geometry.getAttribute('position').clone());
    if (object.geometry.index) geometry.setIndex(object.geometry.index.clone());
    geometry.applyMatrix4(object.matrixWorld);
    const welded = mergeVertices(geometry, 0.00001);
    meshes.push({ name: object.name, geometry: welded });
    geometry.dispose();
  });
  loaded.push({ file, meshes });
}

const bounds = new Box3();
for (const mesh of loaded[0].meshes) { mesh.geometry.computeBoundingBox(); bounds.union(mesh.geometry.boundingBox); }
const scale = 1.785 / (bounds.max.y - bounds.min.y);
const cy = (bounds.min.y + bounds.max.y) / 2;
for (const collection of loaded) {
  const positions = [], indices = [], names = [];
  for (const mesh of collection.meshes) {
    const position = mesh.geometry.getAttribute('position');
    const vertices = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
      vertices[i * 3] = position.getX(i) * scale;
      vertices[i * 3 + 1] = (position.getY(i) - cy) * scale;
      vertices[i * 3 + 2] = position.getZ(i) * scale;
    }
    const original = removeBridgeFaces(vertices, new Uint32Array(mesh.geometry.index.array));
    const removed = mesh.geometry.index.count / 3 - original.length / 3;
    if (removed) console.log('Removed', removed, 'bridge faces from', mesh.name);
    const target = Math.max(80, Math.floor(original.length / 3 * (collection.file === 'SkeletalSystem100' ? 0.35 : 0.3)));
    const repaired = collection.file === 'SkeletalSystem100' ? repairSmallHoles(vertices, original, .018) : original;
    const reduced = simplify(vertices, repaired, target, 0.0003);
    const base = positions.length / 3;
    for (const value of vertices) positions.push(value);
    for (const index of reduced) indices.push(index + base);
    names.push(mesh.name);
    mesh.geometry.dispose();
  }
  emit(collection.file === 'SkeletalSystem100' ? 'skeleton' : 'skeleton-joints', 'skeletal', new Float32Array(positions), new Uint32Array(indices), { source: 'Z-Anatomy', license: 'CC BY-SA 4.0', structures: names.length });
}

for (const sex of ['male', 'female']) {
  const data = JSON.parse(await readFile(`.anatomy/build/mannequin-${sex}.json`, 'utf8'));
  let positions = new Float32Array(data.positions), indices = new Uint32Array(data.indices);
  for(const target of [26000,40000,65000,100000,indices.length/3]){
    const prepared=splitSurfaceFans(positions,simplify(positions,indices,target,0.0015));
    if(isClosedSurface(prepared.indices,prepared.positions.length/3)) {positions=prepared.positions;indices=prepared.indices;break;}
  }
  emit('body-' + sex, 'surface', positions, indices, { source: 'Human Reference Atlas / HuBMAP', sourceFile: sex === 'male' ? 'VH_M_Skin.glb' : 'VH_F_Skin.glb', license: 'CC BY 4.0', neutralPelvis: true, closedSurface: true, transformation: 'Original human skin surface; pose fitting; localized removal of genital surface detail; voxel smoothing and mesh decimation. No constructed replacement body parts.' });
}

manifest.source = 'Z-Anatomy skeleton; Human Reference Atlas organs and adapted mannequin surfaces; BodyParts3D aorta';
manifest.license = 'Combined adapted asset: CC BY-SA 4.0; original per-part attribution retained';
manifest.quality = { simplification: 'Bounded quadric error with locked borders for bones and organs; separate display LODs', organErrorMetres: 0.0002, boneErrorMetres: 0.0003, displayLodErrorMetres: 0.0009, brainDisplayLodErrorMetres: 0.0015, mannequinVoxelPitchMetres: 0.003, compressionPositionErrorMetres: 0.0001 };
output.buffers.push({ byteLength: offset });
let json = Buffer.from(JSON.stringify(output)); json = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 32)]);
const body = Buffer.concat(chunks);
const glb = Buffer.alloc(28 + json.length + body.length);
glb.writeUInt32LE(0x46546c67, 0); glb.writeUInt32LE(2, 4); glb.writeUInt32LE(glb.length, 8);
glb.writeUInt32LE(json.length, 12); glb.writeUInt32LE(0x4e4f534a, 16); json.copy(glb, 20);
glb.writeUInt32LE(body.length, 20 + json.length); glb.writeUInt32LE(0x004e4942, 24 + json.length); body.copy(glb, 28 + json.length);
await writeFile('.anatomy/build/body-uncompressed.glb', glb);
await writeFile('public/assets/anatomy/manifest.json', JSON.stringify(manifest, null, 2));
