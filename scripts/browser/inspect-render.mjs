import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
await mkdir('artifacts/isolation', { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 1000 } });
  await page.goto('http://127.0.0.1:4300'); await page.locator('[data-ready="true"]').waitFor();
  await page.evaluate(() => {
    const component = ng.getComponent(document.querySelector('app-anatomy-viewer'));
    component.storyActive = false;
    component.rig.rotation.y = -.5; component.rig.updateMatrixWorld(true); component.dirty = true;
  });
  for (const name of ['skeleton', 'skeleton-joints', 'aorta', 'spinal-cord']) {
    await page.evaluate(name => {
      const component = ng.getComponent(document.querySelector('app-anatomy-viewer'));
      for (const [id, pair] of component.levels) {
        pair.high.visible = id === name;
        if (pair.low) pair.low.visible = false;
      }
      component.dirty = true;
    }, name);
    await page.waitForTimeout(200);
    await page.screenshot({ path: `artifacts/isolation/${name}.png` });
    if (name === 'skeleton') {
      const hits = await page.evaluate(() => {
        const c=ng.getComponent(document.querySelector('app-anatomy-viewer'));
        const found=[];
        for(const [x,y] of [[660,650],[662,600],[670,550],[676,500]]) {
          c.pointer.set(x/1000*2-1,-y/1000*2+1); c.raycaster.setFromCamera(c.pointer,c.camera);
          const hit=c.raycaster.intersectObjects([...c.levels.values()].map(p=>p.high).filter(p=>p.visible))[0];
          if(hit) { const positions=hit.object.geometry.getAttribute('position'); found.push({pixel:[x,y],point:hit.point.toArray(),triangle:[hit.face.a,hit.face.b,hit.face.c].map(i=>[positions.getX(i),positions.getY(i),positions.getZ(i)])}); }
        }
        return found;
      });
      console.log(JSON.stringify(hits));
      await page.addStyleTag({content:'.anatomy-labels{display:none!important}'});
      await page.screenshot({path:'artifacts/isolation/skeleton-clean.png'});
    }
  }
} finally { await browser.close(); }
