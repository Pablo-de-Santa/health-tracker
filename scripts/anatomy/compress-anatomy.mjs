import { readFile, writeFile } from 'node:fs/promises';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import { isClosedSurface, splitSurfaceFans } from './body-surface.mjs';

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const source = await readFile(process.argv[2] ?? new URL('../../.anatomy/build/body-uncompressed.glb', import.meta.url));
const jsonLength = source.readUInt32LE(12);
const document = JSON.parse(source.subarray(20, 20 + jsonLength).toString());
const binary = source.subarray(28 + jsonLength);
const compressed = [];
let encodedOffset = 0, decodedOffset = 0;

function encode(viewIndex, values, count, stride, mode, filter, precision = 16) {
  const bytes = mode === 'ATTRIBUTES'
    ? MeshoptEncoder.encodeFilterExp(values, count, stride, precision, 'SharedComponent')
    : new Uint8Array(values.buffer, values.byteOffset, values.byteLength);
  const encoded = MeshoptEncoder.encodeGltfBuffer(bytes, count, stride, mode);
  // Validate every emitted compressed stream before writing the deliverable.
  const decoded = new Uint8Array(count * stride);
  MeshoptDecoder.decodeGltfBuffer(decoded, count, stride, encoded, mode, filter);
  if (mode === 'TRIANGLES') {
    const result = new Uint32Array(decoded.buffer);
    for (let i = 0; i < values.length; i += 3) {
      const [a, b, c] = values.subarray(i, i + 3);
      const [x, y, z] = result.subarray(i, i + 3);
      if (!((a === x && b === y && c === z) || (a === y && b === z && c === x) || (a === z && b === x && c === y))) throw new Error('Triangle compression changed geometry');
    }
  }
  if (mode === 'ATTRIBUTES') {
    const positions = new Float32Array(decoded.buffer);
    for (let i = 0; i < values.length; i++) if (Math.abs(positions[i] - values[i]) > 0.0001) throw new Error('Position quantization exceeded 0.1 mm');
  }
  const view = document.bufferViews[viewIndex];
  view.buffer = 1;
  view.byteOffset = decodedOffset;
  view.byteLength = count * stride;
  if (mode === 'ATTRIBUTES') view.byteStride = stride;
  view.extensions = { EXT_meshopt_compression: { buffer: 0, byteOffset: encodedOffset, byteLength: encoded.byteLength, byteStride: stride, count, mode, ...(filter ? { filter } : {}) } };
  compressed.push(Buffer.from(encoded));
  encodedOffset += encoded.byteLength;
  decodedOffset += count * stride;
  return decoded;
}

function setBounds(accessor, decoded) {
  const values = new Float32Array(decoded.buffer);
  accessor.min = [Infinity, Infinity, Infinity];
  accessor.max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < values.length; i++) {
    accessor.min[i % 3] = Math.min(accessor.min[i % 3], values[i]);
    accessor.max[i % 3] = Math.max(accessor.max[i % 3], values[i]);
  }
}

for (const mesh of document.meshes) {
  const primitive = mesh.primitives[0];
  const positionAccessor = document.accessors[primitive.attributes.POSITION];
  const indexAccessor = document.accessors[primitive.indices];
  const positionView = document.bufferViews[positionAccessor.bufferView];
  const indexView = document.bufferViews[indexAccessor.bufferView];
  let oldPositions = new Float32Array(binary.buffer, binary.byteOffset + positionView.byteOffset, positionAccessor.count * 3);
  let indices = new Uint32Array(binary.buffer.slice(binary.byteOffset + indexView.byteOffset, binary.byteOffset + indexView.byteOffset + indexView.byteLength));
  if (/^body-(female|male)$/.test(mesh.name) && indices.length > 95000 * 3) {
    for (const target of [40000, 65000, 95000]) {
      const simplified = MeshoptSimplifier.simplify(indices, oldPositions, 3, target * 3, .0012, ['ErrorAbsolute', 'LockBorder'])[0];
      const split = splitSurfaceFans(oldPositions, simplified);
      if (isClosedSurface(split.indices, split.positions.length / 3)) {
        ({ positions: oldPositions, indices } = split);
        console.log(mesh.name, indices.length / 3, 'triangles after topology-preserving simplification');
        break;
      }
    }
  }
  const [remap, count] = MeshoptEncoder.reorderMesh(indices, true, true);
  const positions = new Float32Array(count * 3);
  // The remap stops at the last referenced vertex, not at the full source buffer.
  // Reading past it gives undefined; TypedArray.set would then overwrite vertex 0.
  for (let i = 0; i < remap.length; i++) if (remap[i] !== 0xffffffff) positions.set(oldPositions.subarray(i * 3, i * 3 + 3), remap[i] * 3);
  positionAccessor.count = count;
  // Keep the fitted skin and bone surfaces registered through quantization.
  const name = mesh.name.replace(/^reference-female-/, '');
  const precision = /^(body-|skeleton)/.test(name) ? 21 : name.startsWith('bone-') ? 20 : 16;
  setBounds(positionAccessor, encode(positionAccessor.bufferView, positions, count, 12, 'ATTRIBUTES', 'EXPONENTIAL', precision));
  indexAccessor.count = indices.length;
  encode(indexAccessor.bufferView, indices, indices.length, 4, 'TRIANGLES');
  for (const target of primitive.targets ?? []) {
    const accessor = document.accessors[target.POSITION];
    const view = document.bufferViews[accessor.bufferView];
    const original = new Float32Array(binary.buffer, binary.byteOffset + view.byteOffset, accessor.count * 3);
    const deltas = new Float32Array(count * 3);
    for (let i = 0; i < remap.length; i++) if (remap[i] !== 0xffffffff) deltas.set(original.subarray(i * 3, i * 3 + 3), remap[i] * 3);
    accessor.count = count;
    setBounds(accessor, encode(accessor.bufferView, deltas, count, 12, 'ATTRIBUTES', 'EXPONENTIAL', precision));
  }
  if (primitive.attributes.COLOR_0 !== undefined) {
    const colorAccessor = document.accessors[primitive.attributes.COLOR_0];
    const colorView = document.bufferViews[colorAccessor.bufferView];
    const sourceColors = new Float32Array(binary.buffer, binary.byteOffset + colorView.byteOffset, colorAccessor.count * 3);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < remap.length; i++) {
      if (remap[i] !== 0xffffffff) colors.set(sourceColors.subarray(i * 3, i * 3 + 3), remap[i] * 3);
    }
    colorAccessor.count = count;
    encode(colorAccessor.bufferView, colors, count, 12, 'ATTRIBUTES', 'EXPONENTIAL');
  }
}
document.extensionsUsed = ['EXT_meshopt_compression'];
document.extensionsRequired = ['EXT_meshopt_compression'];
document.buffers = [{ byteLength: encodedOffset }, { byteLength: decodedOffset, extensions: { EXT_meshopt_compression: { fallback: true } } }];
let json = Buffer.from(JSON.stringify(document));
json = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 32)]);
let data = Buffer.concat(compressed);
data = Buffer.concat([data, Buffer.alloc((4 - data.length % 4) % 4)]);
const result = Buffer.alloc(28 + json.length + data.length);
result.writeUInt32LE(0x46546c67, 0); result.writeUInt32LE(2, 4); result.writeUInt32LE(result.length, 8);
result.writeUInt32LE(json.length, 12); result.writeUInt32LE(0x4e4f534a, 16); json.copy(result, 20);
result.writeUInt32LE(data.length, 20 + json.length); result.writeUInt32LE(0x004e4942, 24 + json.length); data.copy(result, 28 + json.length);
await writeFile(process.argv[3] ?? new URL('../../public/assets/anatomy/body.glb', import.meta.url), result);
console.log(`Anatomy: ${(source.length / 1e6).toFixed(2)} MB → ${(result.length / 1e6).toFixed(2)} MB; all compressed streams verified.`);
