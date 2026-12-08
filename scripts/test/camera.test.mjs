import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
import { cameraFromOrbit, fitOrbit, sampleCamera, cameraBlend, advanceScroll, holdChapterPoses, blendOrbit } from '../../src/app/anatomy/camera-motion.ts';
import { anatomyYaw } from '../../src/app/anatomy/anatomy-views.ts';

const poses = [0, Math.PI, Math.PI * 2].map(yaw => ({ yaw, radius: 1.45, height: 0.03, tx: 0, ty: 0.3, tz: 0 }));
const stops = poses.map((pose, index) => ({ pose, scroll: index * 1000 }));
test('camera orbits never cross through the body, including halfway to the posterior view', () => {
  for (let scroll = 0; scroll <= 2000; scroll += 5) {
    const view = sampleCamera(stops, scroll);
    const radius = Math.hypot(view.x - view.tx, view.z - view.tz);
    assert.ok(Math.abs(radius - 1.45) < 1e-10);
    assert.ok(Object.values(view).every(Number.isFinite));
  }
});
test('camera position remains continuous when crossing a chapter boundary in either direction', () => {
  const before = sampleCamera(stops, 999.99), after = sampleCamera(stops, 1000.01);
  assert.ok(Math.hypot(before.x - after.x, before.y - after.y, before.z - after.z) < 0.00001);
});
test('a chapter keeps the same structure in view until the next chapter approaches', () => {
  const held = holdChapterPoses(stops, 300);
  assert.deepEqual(sampleCamera(held, 1700), cameraFromOrbit(poses[1]));
  assert.deepEqual(sampleCamera(held, 1300), cameraFromOrbit(poses[1]));
  assert.notDeepEqual(sampleCamera(held, 1840), cameraFromOrbit(poses[1]));
  assert.deepEqual(sampleCamera(held, 2000), cameraFromOrbit(poses[2]));
});
test('paired posterior organs move directly across the rear of the body', () => {
  const left = { ...poses[0], yaw: anatomyYaw('hydration', 'left-kidney') };
  const right = { ...poses[0], yaw: anatomyYaw('hydration', 'right-kidney') };
  assert.ok(cameraFromOrbit(left).x > 0 && cameraFromOrbit(right).x < 0);
  for (let step = 0; step <= 10; step++) assert.ok(cameraFromOrbit(blendOrbit(left, right, step / 10)).z < 0);
  assert.ok(Math.abs(anatomyYaw('neural', 'spinal-cord')) > 2.8);
  assert.ok(anatomyYaw('muscular', 'deltoid', [-.207, .51, -.033]) < -Math.PI / 2);
});
test('smoothing has the same response at 60 Hz and 120 Hz', () => {
  const step = delta => { let value = 0; for (let elapsed = 0; elapsed < 100 - 0.01; elapsed += delta) value += (1 - value) * cameraBlend(delta); return value; };
  assert.ok(Math.abs(step(100 / 6) - step(100 / 12)) < 0.0001);
  assert.equal(cameraBlend(16, true), 1);
});

test('fast jumps and direction reversals stay on the orbit while smoothing', () => {
  let scroll = 0;
  for (const destination of [2000, 0, 1800, 200, 1000]) {
    for (let frame = 0; frame < 40; frame++) {
      scroll = advanceScroll(scroll, destination, 1000 / 120);
      const view = sampleCamera(stops, scroll);
      assert.ok(Math.abs(Math.hypot(view.x - view.tx, view.z - view.tz) - 1.45) < 1e-10);
    }
  }
  assert.equal(advanceScroll(0, 2000, 16, true), 2000);
});

test('camera fit keeps a tilted body inside the space beside or above the inspector', () => {
  const points = [];
  const axis = new Vector3(1, 0, 0);
  for (const x of [-.34, .34]) for (const y of [-.9, .9]) for (const z of [-.16, .16]) {
    points.push(new Vector3(x, y, z).applyAxisAngle(axis, .7).toArray());
  }
  const layouts = [
    { aspect: 2.3, region: { left: -.42, right: .92, top: .96, bottom: -.9 } },
    { aspect: .5, region: { left: -.93, right: .93, top: .95, bottom: .14 } },
  ];
  for (const { aspect, region } of layouts) {
    for (const yaw of [0, .6, Math.PI]) {
      const camera = new PerspectiveCamera(36, aspect, .01, 30);
      const view = cameraFromOrbit(fitOrbit(points, region, yaw, Math.PI / 5, aspect));
      camera.position.set(view.x, view.y, view.z);
      camera.lookAt(view.tx, view.ty, view.tz);
      camera.updateMatrixWorld();
      for (const point of points) {
        const { x, y, z } = new Vector3(...point).project(camera);
        assert.ok(x >= region.left - 1e-8 && x <= region.right + 1e-8);
        assert.ok(y >= region.bottom - 1e-8 && y <= region.top + 1e-8);
        assert.ok(z >= -1 && z <= 1);
      }
    }
  }
});
