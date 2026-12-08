import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';

await mkdir('artifacts', { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-unsafe-swiftshader', '--disable-gpu-sandbox'] });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.on('pageerror', error => console.log('ERROR', error.message));
  await page.goto('http://127.0.0.1:4300');
  await page.locator('[data-ready="true"]').waitFor({ timeout: 30000 });
  await page.waitForTimeout(700);
  await page.screenshot({ path: 'artifacts/body-overview.png' });
  const state = () => page.evaluate(() => {
    const c = ng.getComponent(document.querySelector('app-anatomy-viewer'));
    const point = c.rig.position.clone().project(c.camera);
    return { x: point.x, y: point.y, yaw: c.rig.rotation.y, camera: c.camera.position.toArray() };
  });
  const before = await state();
  await page.mouse.move(940, 730); await page.mouse.down();
  await page.mouse.move(1130, 730, { steps: 20 });
  assert.equal(await page.locator('.anatomy-labels.is-rotating').count(), 1);
  const after = await state();
  assert.ok(Math.abs(after.yaw - before.yaw) > 1);
  assert.ok(Math.abs(after.x - before.x) + Math.abs(after.y - before.y) < 0.00001, 'Standing center must stay fixed');
  assert.deepEqual(after.camera, before.camera, 'Dragging rotates the anatomy, keeping the camera fixed');
  await page.mouse.up();
  await page.waitForTimeout(1500);
  assert.ok(Math.abs((await state()).yaw) < .001, 'The body returns to its starting pose');
  assert.equal(await page.locator('.anatomy-labels.is-rotating').count(), 0);
  assert.ok(Math.abs(parseFloat(await page.locator('[data-connector-slot="0"]').evaluate(path => getComputedStyle(path).strokeDashoffset))) < 0.001);
  await page.screenshot({ path: 'artifacts/body-rotated.png' });
  for (const body of ['male', 'female']) {
    await page.evaluate(body => {
      const app = ng.getComponent(document.querySelector('app-root')); app.setBody(body);
      const c = ng.getComponent(document.querySelector('app-anatomy-viewer'));
      c.rig.rotation.y = 0; c.rig.updateMatrixWorld(true); c.dirty = true;
    }, body);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `artifacts/body-${body}.png` });
    // Opaque surface previews expose alignment and neutrality problems hidden by transparency.
    await page.evaluate(body => {
      const c = ng.getComponent(document.querySelector('app-anatomy-viewer'));
      for (const [name, pair] of c.levels) { pair.high.visible = name === 'body-' + body; if (pair.low) pair.low.visible = false; }
      const material = c.meshes.get('body-' + body).material;
      material.opacity = 1; material.transparent = false; material.needsUpdate = true; c.dirty = true;
    }, body);
    await page.screenshot({ path: `artifacts/surface-${body}-front.png` });
    await page.evaluate(() => { const c = ng.getComponent(document.querySelector('app-anatomy-viewer')); c.rig.rotation.y = 1.57; c.rig.updateMatrixWorld(true); c.dirty = true; });
    await page.waitForTimeout(100);
    await page.screenshot({ path: `artifacts/surface-${body}-side.png` });
    await page.evaluate(() => {
      const c = ng.getComponent(document.querySelector('app-anatomy-viewer'));
      c.rig.rotation.y = 0; c.rig.updateMatrixWorld(true);
      c.camera.position.set(.25,-.5,.7); c.camera.lookAt(0,-.08,0); c.camera.updateMatrixWorld(); c.dirty = true;
    });
    await page.waitForTimeout(100);
    await page.screenshot({ path: `artifacts/surface-${body}-underside.png` });
    await page.evaluate(body => { const c = ng.getComponent(document.querySelector('app-anatomy-viewer')); const m = c.meshes.get('body-' + body).material; m.transparent = true; m.needsUpdate = true; c.applyView(); }, body);
    await page.evaluate(() => { const c = ng.getComponent(document.querySelector('app-anatomy-viewer')); c.rig.rotation.y = 0; c.setEmphasis('overview'); c.dirty = true; });
  }
  const result = { before, after, rotationFixed: true, pipeRedraw: true };
  console.log(JSON.stringify(result));
  await writeFile('artifacts/motion-review.json', JSON.stringify(result, null, 2));
} finally { await browser.close(); }
