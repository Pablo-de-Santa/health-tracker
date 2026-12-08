import { chromium } from 'playwright';
import { writeFile, mkdir } from 'node:fs/promises';
const origin = process.env.ATLAS_URL ?? 'http://127.0.0.1:4301';
const label = process.env.ATLAS_BENCHMARK ?? 'current';
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-unsafe-swiftshader', '--disable-gpu-sandbox'] });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.addInitScript(() => {
    window.atlasProbe = { frames: [], active: false };
    const original = WebGL2RenderingContext.prototype.clear;
    WebGL2RenderingContext.prototype.clear = function(...args) {
      if (window.atlasProbe.active && this.canvas.closest('app-anatomy-viewer')) window.atlasProbe.frames.push(performance.now());
      return original.apply(this, args);
    };
  });
  await page.goto(origin);
  await page.locator('[data-ready="true"]').waitFor({ timeout: 30000 });
  if(process.env.ATLAS_FULL_ATLAS==='1'){
    await page.locator('.anatomy-button').click();await page.locator('[data-system-choice="muscular"]').click();
    await page.locator('.structure-search').waitFor({timeout:45000});
    await page.keyboard.press('Escape');await page.locator('.organ-inspector').waitFor({state:'detached'});
  }
  await page.waitForTimeout(1000);
  const metrics = await page.evaluate(async () => {
    const raf = [];
    window.atlasProbe.active = true;
    const start = performance.now();
    await new Promise(resolve => {
      function step(now) {
        raf.push(now);
        const fraction = Math.min(1, (now - start) / 4500);
        window.scrollTo({ top: fraction * (document.documentElement.scrollHeight - innerHeight), behavior: 'instant' });
        if (fraction < 1) requestAnimationFrame(step); else resolve();
      }
      requestAnimationFrame(step);
    });
    window.atlasProbe.active = false;
    const frames = window.atlasProbe.frames;
    const intervals = frames.slice(1).map((time, index) => time - frames[index]).sort((a, b) => a - b);
    const p = fraction => Math.round((intervals[Math.floor((intervals.length - 1) * fraction)] ?? 0) * 10) / 10;
    return { renderedFrames: frames.length, rafFrames: raf.length, renderRate: Math.round(frames.length / 4.5 * 10) / 10, rafRate: Math.round(raf.length / 4.5 * 10) / 10, medianFrameMs: p(0.5), p95FrameMs: p(0.95), frameCoverage: Math.round(frames.length / raf.length * 100), webgl: document.querySelector('app-anatomy-viewer canvas').getContext('webgl2').getParameter(7937) };
  });
  await page.waitForTimeout(700);
  const idleFrames = await page.evaluate(async () => { window.atlasProbe.frames = []; window.atlasProbe.active = true; await new Promise(resolve => setTimeout(resolve, 600)); window.atlasProbe.active = false; return window.atlasProbe.frames.length; });
  metrics.idleFramesIn600ms = idleFrames;
  await mkdir('artifacts', { recursive: true });
  await writeFile(`artifacts/performance-${label}.json`, JSON.stringify(metrics, null, 2));
  console.log(JSON.stringify({ label, ...metrics }));
} finally { await browser.close(); }
