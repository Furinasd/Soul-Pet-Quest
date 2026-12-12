import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { photoFlow } from './photo.mjs';

delete process.env.ARK_TOKEN;
const { default: app } = await import('../server/index.js');
const executablePath = process.env.CHROME_PATH || [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium'
].find(path => existsSync(path));
const browser = await chromium.launch({ executablePath });
const server = app.listen(0, '127.0.0.1');
mkdirSync('output', { recursive: true });
try {
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const page = await browser.newPage({ permissions: [], viewport: { width: 412, height: 900 } });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  await page.route('**/*', route => route.request().url().startsWith(base + '/') ?
    route.continue() : route.abort());
  await page.goto(base);
  await page.screenshot({ path: 'output/home.png' });
  await page.click('#mode-hide');
  await page.locator('#fallback-bg').waitFor();
  async function dialogue() {
    const bubble = page.locator('.speech-bubble:not(.closing)');
    await bubble.waitFor();
    for (let i = 0; i < 60 && await bubble.count(); i++) await bubble.click();
    assert.equal(await bubble.count(), 0);
  }
  await dialogue();
  assert.equal(await page.locator('.hit-zone').count(), 3);
  for (let i = 0; i < 3; i++) {
    await page.locator('.hit-zone:not(.collected)').first().click();
    await dialogue();
  }
  await page.click('#guess-btn');
  assert.equal(await page.locator('.clue-item.got').count(), 3);
  await page.locator('.speech-bubble.closing').last().waitFor({ state: 'detached' });
  await page.locator('#guess-panel').evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
  await page.screenshot({ path: 'output/clues.png' });
  await page.fill('#guess-input', '微笑');
  await page.click('#guess-submit');
  await dialogue();
  await page.locator('#ending').waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem('soul_pet_completed')), 'true');
  console.log('PASS 无相机 → 三位居民 → 三条线索 → 猜谜 → 结局');
  await page.click('#ending-btn');
  await page.click('#mode-emotion');
  await page.waitForURL(base + '/vent.html');
  await photoFlow(page, 'output/polaroid.png');
  assert.deepEqual(errors, []);
} finally {
  server.close();
  await browser.close();
}
