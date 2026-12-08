import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const origin = process.env.ATLAS_URL ?? 'http://127.0.0.1:4300';
const out = new URL('../../artifacts/', import.meta.url);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--disable-gpu-sandbox'],
});
const checks = [];
const pageErrors = [];
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
page.on('pageerror', error => pageErrors.push(error.message));
page.on('console', message => { if (message.type() === 'error') pageErrors.push(message.text()); });
const check = (condition, text) => { if (!condition) throw new Error(text); checks.push(text); console.log('PASS', text); };
const screenshot = name => page.screenshot({ path: new URL(name + '.png', out).pathname.replace(/^\/(\w:)/, '$1') });
try {
  await page.goto(origin);
  await page.locator('[data-ready="true"]').waitFor({ timeout: 30000 });
  await page.waitForTimeout(900);
  check(await page.locator('.organ-label:visible').count() === 6, 'Six model-anchored result labels load');
  check(await page.locator('body').evaluate(body => body.scrollWidth <= innerWidth), 'Desktop fits the viewport');
  const reader = page.getByRole('link', { name: 'Buy Reader (opens in a new tab)' });
  check(await reader.innerText() === 'Buy Reader', 'The header link is labeled Buy Reader');
  check(await reader.evaluate(link => getComputedStyle(link).animationName.includes('reader-pulse')), 'The reader link pulses');
  const readerUrl = 'https://tech.dev.bio-stream.ca/';
  await page.context().route(readerUrl, route => route.fulfill({ status: 200, body: 'Reader POC' }));
  const [readerTab] = await Promise.all([page.waitForEvent('popup'), reader.click()]);
  await readerTab.waitForURL(readerUrl);
  check(readerTab.url() === readerUrl, 'The reader link opens the Reader POC in a new tab');
  await readerTab.close();
  await page.context().unroute(readerUrl);
  await screenshot('desktop-overview');
  await page.locator('[data-organ="cardio"]').click();
  await page.locator('[data-focused=cardio]').waitFor();
  check(await page.locator('.organ-inspector').count() === 0, 'The completed overview result opens its chapter directly');
  await page.locator('#cardio [data-chapter-part="left-ventricle"]').click();
  await page.locator('[data-focused-part=left-ventricle]').waitFor();
  await page.waitForTimeout(550);
  check(await page.locator('#cardio [data-chapter-part="left-ventricle"]').getAttribute('aria-pressed') === 'true', 'Heart substructure can be selected in the chapter');
  await screenshot('heart-closeup');
  await page.locator('#cardio .chapter-parts button').first().click();
  await page.locator('.anatomy-button').click();
  await page.locator('[data-system-choice=cardio]').click();
  await page.locator('.organ-inspector').waitFor();
  await page.locator('.mat-mdc-dialog-container').waitFor({state:'detached'});
  await page.keyboard.press('Escape');
  await page.locator('.organ-inspector').waitFor({ state: 'detached' });
  check(await page.locator('.organ-inspector').count() === 0, 'Escape closes the anatomy inspector');
  await page.locator('[data-focused=cardio]').waitFor();
  await page.waitForTimeout(650);
  await screenshot('cardiovascular-chapter');
  await page.locator('#hydration').evaluate(element => element.scrollIntoView({ behavior: 'instant' }));
  await page.waitForTimeout(1800);
  check(await page.locator('.anatomy-viewport').getAttribute('data-focused') === 'hydration', 'The electrolyte chapter highlights the kidneys');
  await screenshot('electrolytes-chapter');
  await page.locator('.brand').click();
  await page.waitForTimeout(1700);
  await page.locator('.history-button').click();
  await page.locator('.history-list button').nth(1).click();
  await page.locator('.mat-mdc-dialog-container').waitFor({ state: 'detached' });
  await page.waitForFunction(() => document.querySelector('[data-organ="cardio"] .label-value')?.textContent?.includes('5.2'));
  check((await page.locator('[data-organ="cardio"] .label-value').innerText()).includes('5.2'), 'Test history changes displayed measurements');
  await page.locator('.history-button').click();
  await page.locator('.history-list button').nth(0).click();
  await page.locator('.mat-mdc-dialog-container').waitFor({ state: 'detached' });
  await page.locator('[data-organ="neural"]').click();
  await page.locator('[data-focused=neural]').waitFor();
  check((await page.locator('#neural .result-name').innerText()).includes('Vitamin B12'), 'Nervous system shows Alex’s linked B12 result');
  await page.locator('#neural .chapter-plan button').click();
  check(await page.locator('.plan-count').innerText() === '1', 'A follow-up test can be added from its chapter');
  await page.locator('.plan-button').click();
  check((await page.locator('.plan-list').innerText()).includes('Vitamin B12'), 'Test plan contains the selected test');
  await page.locator('.plan-list button').click();
  await page.locator('.dialog-close').click();
  await page.locator('.mat-mdc-dialog-container').waitFor({ state: 'detached' });
  await page.locator('.brand').click();
  await page.waitForTimeout(1500);
  await page.locator('.language-button').click();
  await page.locator('uni-country-globe canvas').waitFor({ timeout: 30000 });
  await page.waitForTimeout(3000);
  check(await page.locator('uni-country-globe canvas').count() === 1, 'UniFlow globe loads from self-hosted assets');
  await screenshot('language-globe');
  check(await page.locator('app-language-picker').evaluate(element => { const box = element.getBoundingClientRect(); return Math.abs(box.width - innerWidth) < 2 && Math.abs(box.height - innerHeight) < 2; }), 'Language picker fills the entire viewport');
  const languageSearch = page.locator('.global-language-search input');
  const placeholder = await languageSearch.getAttribute('placeholder');
  await page.waitForFunction(previous => document.querySelector('.global-language-search input')?.getAttribute('placeholder') !== previous, placeholder);
  check(true, 'UniFlow search placeholder types its localized examples');
  await languageSearch.click();
  await languageSearch.fill('French');
  await page.locator('.mat-mdc-option').filter({ hasText: 'French' }).first().click();
  await page.waitForFunction(() => document.documentElement.lang === 'fr');
  check(true, 'Search selection changes the atlas language to French');
  await page.locator('uni-immersive-picker .menu-trigger').click();
  await page.locator('uni-immersive-picker .menu.ready').waitFor();
  check(await page.locator('uni-immersive-picker .regional-controls app-searchable-select').count() === 3, 'UniFlow side menu includes region, timezone and clock-format controls');
  await screenshot('language-menu');
  await page.locator('.language-grid uni-flag-choice').filter({ hasText: 'English · Canada' }).getByRole('button').click();
  await page.waitForFunction(() => document.documentElement.lang === 'en');
  await page.locator('uni-immersive-picker button[uniButton="primary"]').click();
  await page.locator('app-language-picker').waitFor({ state: 'detached' });
  check(true, 'Shared flag choices and Done button return to the atlas');
  check(await page.locator('button:not(.brand):not(.chapter-dot):not(.rotation-dot)').evaluateAll(buttons => buttons.every(button => button.hasAttribute('uniButton') !== button.hasAttribute('appPositionAwareHover'))), 'Dashboard actions use one shared effect while navigation dots stay clean');
  await page.locator('.history-button').hover();
  check(await page.locator('.history-button .app-ripple-circle').count() === 1, 'Dashboard buttons have the real UniFlow ripple layer');
  check(await page.locator('button[uniButton]').evaluateAll(buttons => buttons.every(button => { const s = getComputedStyle(button); return parseFloat(s.borderTopWidth) > 0 && s.borderTopColor !== 'rgba(0, 0, 0, 0)' && !button.hasAttribute('appPositionAwareHover'); })), 'Ripple buttons have visible borders and no underline effect');
  await page.locator('.explore-link').hover();
  check(await page.locator('.explore-link').evaluate(button => button.className.includes('hover-from-') && !button.hasAttribute('appRipple')), 'Text actions use UniFlow underline without a ripple');
  await page.locator('.avatar').click();
  await page.getByLabel('Preferred name', { exact: true }).fill('Morgan');
  await page.getByLabel('Age', { exact: true }).fill('42');
  await page.locator('.profile-form button[type="submit"]').click();
  await page.locator('.mat-mdc-dialog-container').waitFor({ state: 'detached' });
  await page.locator('.caption-name').filter({ hasText: 'Morgan, 42' }).waitFor();
  check((await page.locator('.caption-name').textContent()).includes('Morgan, 42'), 'Profile changes appear in the overview');
  await page.reload();
  await page.locator('[data-ready="true"]').waitFor();
  check((await page.locator('.caption-name').textContent()).includes('Morgan, 42'), 'Profile preferences persist across reloads');
  await page.locator('.avatar').click();
  await page.getByLabel('Preferred name', { exact: true }).fill('Alex');
  await page.getByLabel('Age', { exact: true }).fill('34');
  await page.locator('.profile-form button[type="submit"]').click();
  await page.waitForTimeout(3300);
  await page.locator('[data-organ="hydration"]').click();
  await page.locator('[data-focused=hydration]').waitFor();
  const medulla = page.locator('#hydration [data-chapter-part=left-kidney-medulla]');
  await medulla.click();
  await page.waitForTimeout(900);
  check(await medulla.getAttribute('aria-pressed') === 'true', 'Detailed HRA kidney internals can be selected');
  await screenshot('kidney-medulla');
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await page.locator('.brand').click();
    await page.waitForTimeout(1700);
    check(await page.locator('body').evaluate(body => body.scrollWidth <= innerWidth), `${width}px mobile fits without horizontal overflow`);
    check(await page.locator('.reader-link').evaluate(link => {
      const reader = link.getBoundingClientRect();
      const actions = document.querySelector('.header-actions').getBoundingClientRect();
      const label = link.querySelector('.reader-label').getBoundingClientRect();
      return label.width > 0 && reader.right <= actions.left && actions.right <= innerWidth;
    }), `Reader link fits the ${width}px header`);
    await screenshot(`mobile-${width}-overview`);
    await page.locator('.chapter-navigation button').nth(1).click();
    await page.waitForTimeout(1800);
    await screenshot(`mobile-${width}-chapter`);
  }
  check(pageErrors.length === 0, 'No runtime or console errors: ' + JSON.stringify(pageErrors));
  const compact = await browser.newPage({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });
  await compact.addInitScript(() => localStorage.setItem('atlas-language', 'fr'));
  await compact.goto(origin);
  await compact.locator('[data-ready="true"]').waitFor();
  const resultPages = compact.locator('.rotation-dot');
  for (let index = 0; index < await resultPages.count(); index++) {
    if (index) await resultPages.nth(index).click();
    await resultPages.nth(index).waitFor();
    await compact.waitForFunction(index => document.querySelectorAll('.rotation-dot')[index]?.getAttribute('aria-current') === 'page'
      && !document.querySelector('.organ-label.is-swapping'), index);
    check(await compact.locator('.organ-label:not([hidden])').evaluateAll(labels => {
      const boxes = labels.map(label => label.getBoundingClientRect());
      const headline = document.querySelector('.overview-copy h1').getBoundingClientRect();
      const carousel = document.querySelector('.test-rotation').getBoundingClientRect();
      const zoom = document.querySelector('.zoom-controls').getBoundingClientRect();
      return boxes.length === 6 && boxes.every((box, index) => box.top >= headline.bottom
        && box.bottom <= (box.left < innerWidth / 2 ? carousel.top : zoom.top)
        && boxes.slice(index + 1).every(other => box.right <= other.left || other.right <= box.left
          || box.bottom + 7 <= other.top || other.bottom + 7 <= box.top));
    }), `Wrapped labels clear the heading, carousel, and other labels on compact page ${index + 1}`);
  }
  await compact.close();
  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await mobile.goto(origin);
  await mobile.locator('[data-ready="true"]').waitFor();
  const cdp = await mobile.context().newCDPSession(mobile);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 195, y: 700 }] });
  for (let offset = 9; offset <= 33; offset += 4) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 195, y: 700 - offset }] });
  }
  await mobile.waitForFunction(() => scrollY > 3 && scrollY < 28);
  await mobile.waitForTimeout(230);
  check(await mobile.evaluate(() => scrollY > 3 && !document.documentElement.classList.contains('snap-enabled')), 'A pause with a finger down does not trigger section snapping');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await mobile.waitForFunction(() => scrollY === 0);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 195, y: 700 }] });
  for (let step = 1; step <= 10; step++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 195, y: 700 - step * 35 }] });
    await mobile.waitForTimeout(35);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await mobile.waitForTimeout(700);
  check(await mobile.evaluate(() => scrollY > 100), 'Vertical touch gestures scroll over the 3D canvas');
  await mobile.close();
  const reduced = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  await reduced.goto(origin);
  await reduced.locator('[data-ready="true"]').waitFor();
  check(await reduced.locator('.reader-link').evaluate(link => getComputedStyle(link).animationName === 'none'), 'Reduced motion disables the reader pulse');
  await reduced.locator('.chapter-navigation button').nth(2).click();
  await reduced.waitForTimeout(200);
  check(await reduced.locator('.anatomy-viewport').getAttribute('data-focused') === 'metabolic', 'Reduced-motion users can navigate the result chapters');
  await reduced.close();
  const fallback = await browser.newPage();
  await fallback.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, ...args) {
      return type.startsWith('webgl') ? null : getContext.call(this, type, ...args);
    };
  });
  await fallback.goto(origin);
  await fallback.locator('.scene-error').waitFor();
  check(await fallback.locator('#cardio .primary-result').isVisible(), 'Results remain accessible when WebGL is unavailable');
  await fallback.close();
  await writeFile(new URL('browser-checks.json', out), JSON.stringify({ checks, pageErrors }, null, 2));
} catch (error) { await screenshot('browser-failure'); console.log((await page.locator('body').innerText()).slice(-2500)); throw error; }
finally { await browser.close(); }
