import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const localPython = process.platform === 'win32' ? '.cache/anatomy-env/Scripts/python.exe' : '.cache/anatomy-env/bin/python';
const python = process.env.ANATOMY_PYTHON ?? (existsSync(localPython) ? localPython : 'python');
for (const [command, args] of [
  [python, ['scripts/prepare-anatomy.py']],
  [python, ['scripts/remesh-body.py']],
  [process.execPath, ['scripts/refine-anatomy.mjs']],
  [process.execPath, ['scripts/prepare-systems.mjs']],
  [python, ['scripts/fit-body-shells.py']],
  [python, ['scripts/prepare-body-references.py']],
  [process.execPath, ['scripts/compress-anatomy.mjs', '.cache/body-references.glb', 'public/assets/anatomy/body.glb']],
  [process.execPath, ['scripts/export-body-outlines.mjs']],
  [process.execPath, ['scripts/compress-anatomy.mjs', '.cache/systems-references.glb', 'public/assets/anatomy/systems.glb']],
]) {
  const result = spawnSync(command, args, { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
