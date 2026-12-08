import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'meshoptimizer';
import { spawnSync } from 'node:child_process';
await mkdir('.anatomy/build', { recursive: true });
const b=await readFile('public/assets/anatomy/body.glb');const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
const manifestPath = 'public/assets/anatomy/manifest.json';
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
for (const sex of ['male', 'female']) {
  const name = 'body-' + sex;
  const geometry = scene.getObjectByName(name).geometry;
  await writeFile(`.anatomy/build/outline-${sex}.json`, JSON.stringify({
    positions: Array.from(geometry.getAttribute('position').array), indices: Array.from(geometry.index.array),
  }));
  for (const id of [name, name + '-lod']) {
    const skin = scene.getObjectByName(id)?.geometry;
    if (!skin) continue;
    skin.computeBoundingBox();
    const { min, max } = skin.boundingBox;
    Object.assign(manifest.parts[id], {
      min: min.toArray(), max: max.toArray(), center: min.clone().lerp(max, .5).toArray(), triangles: skin.index.count / 3,
    });
  }
}
await writeFile(manifestPath, JSON.stringify(manifest, null, 2));
const localPython = process.platform === 'win32' ? '.anatomy/venv/Scripts/python.exe' : '.anatomy/venv/bin/python';
const python = process.env.ANATOMY_PYTHON ?? (existsSync(localPython) ? localPython : 'python');
const result=spawnSync(python,['scripts/anatomy/export-body-outlines.py'],{stdio:'inherit'});if(result.status!==0)process.exit(result.status??1);
