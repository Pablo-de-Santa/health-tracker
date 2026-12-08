import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
await mkdir('artifacts', { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-unsafe-swiftshader', '--disable-gpu-sandbox'] });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.route('**/assets/anatomy/body.glb', async route => { await new Promise(resolve => setTimeout(resolve, 1400)); await route.continue(); });
  await page.goto(process.env.ATLAS_URL ?? 'http://127.0.0.1:4301');
  await page.locator('.scene-loading:not(.handed-off)').waitFor();
  assert.equal(await page.locator('.body-placeholder .app-skeleton-shimmer').count(), 1);
  await page.screenshot({ path: 'artifacts/loading-anatomy.png' });
  await page.locator('[data-ready="true"]').waitFor({ timeout: 30000 });
  await page.waitForTimeout(500);
  assert.equal(await page.locator('.scene-loading').evaluate(element => getComputedStyle(element).opacity), '0');
  assert.equal(await page.locator('app-anatomy-viewer canvas').evaluate(element => getComputedStyle(element).opacity), '1');
  await page.route('**/chunk-*.js', async route => { await new Promise(resolve => setTimeout(resolve, 1000)); await route.continue(); });
  await page.locator('.language-button').click();
  await page.locator('.picker-loading').waitFor({ timeout: 800 });
  await page.screenshot({ path: 'artifacts/loading-language.png' });
  await page.locator('uni-country-globe canvas').waitFor({ timeout: 30000 });
  assert.equal(await page.locator('.picker-loading').count(), 0);
  console.log('PASS Anatomy skeleton fades into the scene; lazy language dialog opens immediately with skeleton placeholders.');
} finally { await browser.close(); }
