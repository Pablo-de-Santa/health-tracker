import { existsSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const localPython = process.platform === 'win32' ? '.anatomy/venv/Scripts/python.exe' : '.anatomy/venv/bin/python';
const python = process.env.ANATOMY_PYTHON ?? (existsSync(localPython) ? localPython : 'python');
mkdirSync('.anatomy/build', { recursive: true });
for (const [command, args] of [
  [python, ['scripts/anatomy/prepare-anatomy.py']],
  [python, ['scripts/anatomy/remesh-body.py']],
  [process.execPath, ['scripts/anatomy/refine-anatomy.mjs']],
  [process.execPath, ['scripts/anatomy/prepare-systems.mjs']],
  [python, ['scripts/anatomy/fit-body-shells.py']],
  [python, ['scripts/anatomy/prepare-body-references.py']],
  [process.execPath, ['scripts/anatomy/compress-anatomy.mjs', '.anatomy/build/body-references.glb', 'public/assets/anatomy/body.glb']],
  [process.execPath, ['scripts/anatomy/export-body-outlines.mjs']],
  [process.execPath, ['scripts/anatomy/compress-anatomy.mjs', '.anatomy/build/systems-references.glb', 'public/assets/anatomy/systems.glb']],
]) {
  const result = spawnSync(command, args, { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
